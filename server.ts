import "dotenv/config";
import crypto from "node:crypto";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

// Allowlisted upstream provider hosts (SSRF protection)
const ALLOWED_OPENAI_COMPAT = {
  openai: "https://api.openai.com/v1/chat/completions",
  xai: "https://api.x.ai/v1/chat/completions",
  deepseek: "https://api.deepseek.com/v1/chat/completions",
  mistral: "https://api.mistral.ai/v1/chat/completions",
  groq: "https://api.groq.com/openai/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
} as const;

type OpenAICompatProvider = keyof typeof ALLOWED_OPENAI_COMPAT;
type ValidProvider = "google" | "anthropic" | OpenAICompatProvider;

const VALID_PROVIDERS = new Set<string>([
  "google",
  "openai",
  "anthropic",
  "xai",
  "deepseek",
  "mistral",
  "groq",
  "openrouter",
]);

function sanitizeErrorMessage(raw: unknown, ...secrets: Array<string | undefined>): string {
  let msg = String(raw || "Request failed.");
  for (const s of secrets) {
    if (s && s.trim().length >= 8) {
      msg = msg.split(s.trim()).join("[REDACTED]");
    }
  }
  return msg;
}

// Server-side shared Gemini client using environment variable when configured
function createGeminiClient(overrideKey?: string) {
  const apiKey = (overrideKey && overrideKey.trim()) || process.env.GEMINI_API_KEY || "";
  if (!apiKey) {
    throw new Error(
      "No Google Gemini API key is configured. Add your key in AI Accounts or configure GEMINI_API_KEY on the server."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

// ---------------------------------------------------------------------------
// Real HTTP Long-Poll Bridges for Roblox Studio & Blender 3D
// ---------------------------------------------------------------------------
interface BridgeLogEntry {
  id: number;
  bridge: "roblox" | "blender";
  tool: string;
  label: string;
  status: "queued" | "ok" | "error";
  output?: string;
  createdAt: number;
}

interface QueuedCommand {
  id: number;
  tool: string;
  path?: string;
  class?: string;
  source?: string;
  label?: string;
  filename?: string;
}

function createBridge(name: "roblox" | "blender") {
  const queue: QueuedCommand[] = [];
  const waits = new Map<number, (res: { ok?: boolean; data?: unknown; error?: string }) => void>();
  let waiter: (() => void) | null = null;
  let lastPoll = 0;
  let nextId = 1;

  return {
    connected: () => lastPoll > 0 && Date.now() - lastPoll < 15000,
    lastPollAgoMs: () => (lastPoll > 0 ? Date.now() - lastPoll : null),
    queuedCount: () => queue.length,
    markPoll: () => {
      lastPoll = Date.now();
    },
    poll: (
      onClose: (cb: () => void) => void,
      waitMs = 4000
    ): Promise<QueuedCommand | Record<string, never>> => {
      lastPoll = Date.now();
      if (queue.length > 0) {
        return Promise.resolve(queue.shift()!);
      }
      const clampedWait = Math.min(Math.max(waitMs, 500), 15000);
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          if (waiter === give) waiter = null;
          resolve({});
        }, clampedWait);
        const give = () => {
          clearTimeout(timer);
          waiter = null;
          resolve(queue.shift() || {});
        };
        waiter = give;
        onClose(() => {
          clearTimeout(timer);
          if (waiter === give) waiter = null;
        });
      });
    },
    enqueue: (cmd: Omit<QueuedCommand, "id">, logFn: (entry: BridgeLogEntry) => void) => {
      const id = nextId++;
      const full: QueuedCommand = { id, ...cmd };
      queue.push(full);
      logFn({
        id,
        bridge: name,
        tool: cmd.tool,
        label: cmd.label || cmd.path || cmd.tool,
        status: "queued",
        createdAt: Date.now(),
      });
      if (waiter) waiter();
      return full;
    },
    resolveResult: (
      id: number,
      ok: boolean,
      data: unknown,
      updateLogFn: (bridge: "roblox" | "blender", id: number, ok: boolean, output: string) => void
    ) => {
      const output = typeof data === "string" ? data : JSON.stringify(data ?? "");
      updateLogFn(name, id, ok, output);
      const done = waits.get(id);
      if (done) {
        waits.delete(id);
        done(ok ? { ok: true, data } : { error: output });
      }
    },
  };
}

const robloxBridge = createBridge("roblox");
const blenderBridge = createBridge("blender");
const bridgeHistory: BridgeLogEntry[] = [];

function pushBridgeLog(entry: BridgeLogEntry) {
  bridgeHistory.unshift(entry);
  if (bridgeHistory.length > 40) bridgeHistory.pop();
}

function updateBridgeLog(bridge: "roblox" | "blender", id: number, ok: boolean, output: string) {
  const item = bridgeHistory.find((h) => h.bridge === bridge && h.id === id);
  if (item) {
    item.status = ok ? "ok" : "error";
    item.output = output.slice(0, 600);
  }
}

// ---------------------------------------------------------------------------
// Upstream AI Provider Callers
// ---------------------------------------------------------------------------
interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

interface MediaInput {
  kind: "image" | "video";
  mime: string;
  data: string;
  name?: string;
}

const ALLOWED_IMAGE_MIME = /^image\/(png|jpeg|jpg|webp|gif)$/i;
const ALLOWED_VIDEO_MIME = /^video\/(mp4|webm|quicktime|mpeg|ogg)$/i;
const MAX_MEDIA_ATTACHMENTS = 6;
const MAX_MEDIA_TOTAL_BASE64_BYTES = 28 * 1024 * 1024; // ~21MB raw media across all attachments

function normalizeMime(mime: string): string {
  const clean = mime.trim().toLowerCase().split(";")[0];
  if (clean === "image/jpg") return "image/jpeg";
  return clean;
}

async function callGemini(
  apiKey: string | undefined,
  model: string,
  system: string,
  messages: ChatTurn[],
  reasoning: string,
  attachments: MediaInput[] = []
): Promise<string> {
  const ai = createGeminiClient(apiKey);
  const targetModel = model || "gemini-helium";

  const thinkingLevel =
    reasoning === "fast"
      ? targetModel === "gemini-helium"
        ? "minimal"
        : "low"
      : reasoning === "balanced"
        ? "medium"
        : undefined;

  const mediaBlocks: Array<
    | { type: "image"; mime_type: string; data: string }
    | { type: "video"; mime_type: string; data: string }
  > = attachments
    .filter((a) => a?.data && a?.mime)
    .map((a) =>
      a.kind === "video"
        ? { type: "video" as const, mime_type: a.mime, data: a.data }
        : { type: "image" as const, mime_type: a.mime, data: a.data }
    );

  const isMultiTurn = messages.length > 1;
  const inputPayload = isMultiTurn
    ? messages.map((m, idx) => {
        const isLastUser = idx === messages.length - 1 && m.role === "user";
        const contentBlocks: Array<
          | { type: "text"; text: string }
          | { type: "image"; mime_type: string; data: string }
          | { type: "video"; mime_type: string; data: string }
        > = [{ type: "text", text: m.content }];
        if (isLastUser && mediaBlocks.length > 0) {
          contentBlocks.unshift(...mediaBlocks);
        }
        return {
          type: m.role === "assistant" ? ("model_output" as const) : ("user_input" as const),
          content: contentBlocks,
        };
      })
    : mediaBlocks.length > 0
      ? [...mediaBlocks, { type: "text" as const, text: messages[0]?.content || "" }]
      : messages[0]?.content || "";

  const interaction = await ai.interactions.create({
    model: targetModel,
    input: inputPayload,
    system_instruction: system,
    ...(thinkingLevel ? { generation_config: { thinking_level: thinkingLevel } } : {}),
    store: false,
  });

  return interaction.output_text || "(Empty response returned by Gemini.)";
}

async function fetchJsonChecked(
  url: string,
  headers: Record<string, string>,
  body: Record<string, unknown>
) {
  const resp = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90000),
  });
  const text = await resp.text();
  let json: Record<string, any> | null = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  if (!resp.ok) {
    const errMsg =
      json?.error?.message ||
      (typeof json?.error === "string" ? json.error : null) ||
      json?.message ||
      text.slice(0, 260) ||
      `Provider returned HTTP ${resp.status}`;
    const error = new Error(String(errMsg)) as Error & { status?: number };
    error.status = resp.status;
    throw error;
  }
  return json || {};
}

async function callOpenAICompat(
  provider: OpenAICompatProvider,
  apiKey: string,
  model: string,
  system: string,
  messages: ChatTurn[],
  attachments: MediaInput[] = []
): Promise<string> {
  const url = ALLOWED_OPENAI_COMPAT[provider];
  const lastIdx = messages.length - 1;
  const images = attachments.filter((a) => a.kind === "image" && a.data && a.mime);
  const videos = attachments.filter((a) => a.kind === "video");
  const formatted = [
    { role: "system", content: system },
    ...messages.map((m, i) => {
      if ((images.length > 0 || videos.length > 0) && i === lastIdx && m.role === "user") {
        const videoNote =
          videos.length > 0
            ? `\n\n[Note: User also attached ${videos.length} video file(s): ${videos
                .map((v) => v.name || v.mime)
                .join(", ")}. This provider does not accept inline video; switch to Google Gemini for direct video analysis.]`
            : "";
        return {
          role: "user",
          content: [
            { type: "text", text: m.content + videoNote },
            ...images.map((img) => ({
              type: "image_url",
              image_url: { url: `data:${img.mime};base64,${img.data}` },
            })),
          ],
        };
      }
      return { role: m.role, content: m.content };
    }),
  ];

  const headers: Record<string, string> = {
    authorization: `Bearer ${apiKey}`,
  };
  if (provider === "openrouter") {
    headers["HTTP-Referer"] = process.env.APP_URL || "http://localhost:3000";
    headers["X-Title"] = "SnowPilot";
  }

  const json = await fetchJsonChecked(url, headers, {
    model,
    messages: formatted,
  });

  const text = json?.choices?.[0]?.message?.content;
  if (Array.isArray(text)) {
    return text.map((part: { text?: string }) => part?.text || "").join("");
  }
  return typeof text === "string" && text.trim() ? text : "(Empty response returned.)";
}

async function callAnthropic(
  apiKey: string,
  model: string,
  system: string,
  messages: ChatTurn[],
  attachments: MediaInput[] = []
): Promise<string> {
  const lastIdx = messages.length - 1;
  const images = attachments.filter((a) => a.kind === "image" && a.data && a.mime);
  const videos = attachments.filter((a) => a.kind === "video");
  const formatted = messages.map((m, i) => {
    if ((images.length > 0 || videos.length > 0) && i === lastIdx && m.role === "user") {
      const videoNote =
        videos.length > 0
          ? `\n\n[Note: User also attached ${videos.length} video file(s): ${videos
              .map((v) => v.name || v.mime)
              .join(", ")}. This provider does not accept inline video; switch to Google Gemini for direct video analysis.]`
          : "";
      return {
        role: "user",
        content: [
          ...images.map((img) => ({
            type: "image",
            source: { type: "base64", media_type: img.mime, data: img.data },
          })),
          { type: "text", text: m.content + videoNote },
        ],
      };
    }
    return { role: m.role, content: m.content };
  });

  const json = await fetchJsonChecked(
    "https://api.anthropic.com/v1/messages",
    {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    {
      model,
      max_tokens: 4096,
      system,
      messages: formatted,
    }
  );

  const blocks = Array.isArray(json?.content) ? json.content : [];
  return (
    blocks
      .filter((b: { type?: string }) => b?.type === "text")
      .map((b: { text?: string }) => b?.text || "")
      .join("") || "(Empty response returned by Claude.)"
  );
}

// ---------------------------------------------------------------------------
// Express App Setup
// ---------------------------------------------------------------------------
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "38mb" }));

// Check server-configured AI availability without exposing any secret values
app.get("/api/config", (_req, res) => {
  res.json({
    serverGeminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
    appName: "SnowPilot",
    robloxPluginPath: "/plugins/SnowPilotPlugin.lua",
    blenderAddonPath: "/plugins/snowpilot_blender_addon.py",
    bridgeScriptPath: "/plugins/snowpilot-bridge.js",
  });
});

// Unified multi-provider AI chat route
app.post("/api/chat", async (req, res) => {
  try {
    const body = req.body || {};
    const provider = String(body.provider || "google") as ValidProvider;
    const model = String(body.model || "").trim();
    const system = String(body.system || "You are SnowPilot, an expert Roblox Luau & Blender 3D assistant.").slice(
      0,
      8000
    );
    const reasoning = String(body.reasoning || "balanced");
    const headerKey = String(req.headers["x-provider-key"] || "").trim();
    const bodyKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    const userApiKey = headerKey || bodyKey;

    if (!VALID_PROVIDERS.has(provider)) {
      res.status(400).json({ error: "Unsupported AI provider selected." });
      return;
    }

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const messages: ChatTurn[] = rawMessages
      .filter(
        (m: any) =>
          m &&
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.trim().length > 0
      )
      .slice(-24)
      .map((m: any) => ({ role: m.role, content: m.content.slice(0, 40000) }));

    if (messages.length === 0) {
      res.status(400).json({ error: "Please enter a message before sending." });
      return;
    }

    const attachments: MediaInput[] = [];
    let totalBase64Len = 0;

    if (Array.isArray(body.attachments)) {
      if (body.attachments.length > MAX_MEDIA_ATTACHMENTS) {
        res.status(400).json({ error: `Attach up to ${MAX_MEDIA_ATTACHMENTS} photos or videos per message.` });
        return;
      }
      for (const rawAtt of body.attachments) {
        if (!rawAtt || typeof rawAtt.data !== "string" || typeof rawAtt.mime !== "string") continue;
        const mime = normalizeMime(rawAtt.mime);
        const isImg = ALLOWED_IMAGE_MIME.test(mime);
        const isVid = ALLOWED_VIDEO_MIME.test(mime);
        if (!isImg && !isVid) {
          res.status(400).json({
            error: `Unsupported file type "${rawAtt.mime}". Upload PNG, JPG, WebP, GIF, MP4, WebM, or MOV.`,
          });
          return;
        }
        const cleanData = rawAtt.data.trim();
        totalBase64Len += cleanData.length;
        if (totalBase64Len > MAX_MEDIA_TOTAL_BASE64_BYTES) {
          res.status(413).json({
            error: "Attached photos/videos are too large together. Keep total uploads under ~20 MB per message.",
          });
          return;
        }
        attachments.push({
          kind: isVid ? "video" : "image",
          mime,
          data: cleanData,
          name: typeof rawAtt.name === "string" ? rawAtt.name.slice(0, 100) : undefined,
        });
      }
    } else if (body.image && typeof body.image.data === "string" && typeof body.image.mime === "string") {
      const mime = normalizeMime(body.image.mime);
      if (ALLOWED_IMAGE_MIME.test(mime)) {
        attachments.push({
          kind: "image",
          mime,
          data: body.image.data.trim(),
        });
      }
    }

    // Enforce shared hashed hardware/device allowance before calling AI provider
    const ownerAuth = req.headers.authorization?.startsWith("Bearer ")
      ? await verifyOwnerToken(req)
      : { ok: false };
    const isVerifiedOwner = ownerAuth.ok;
    const { deviceKey, record: allowance } = getOrCreateAllowance(req);
    const creditCost = getReasoningCreditCost(reasoning);

    if (!isVerifiedOwner && !allowance.unlimitedUnlocked && allowance.credits < creditCost) {
      res.status(402).json({
        error: `Out of shared device allowance (${allowance.credits} left, need ${creditCost}). Redeem a code or claim a Discord crate drop to continue.`,
        outOfCredits: true,
        wallet: serializeAllowance(allowance, isVerifiedOwner),
      });
      return;
    }

    let text = "";
    if (provider === "google") {
      text = await callGemini(userApiKey || undefined, model || "gemini-helium", system, messages, reasoning, attachments);
    } else if (provider === "anthropic") {
      if (!userApiKey) {
        res.status(400).json({ error: "Paste your Anthropic (Claude) API key in AI Accounts to connect." });
        return;
      }
      text = await callAnthropic(
        userApiKey,
        model || "claude-sonnet-5-5",
        system,
        messages,
        attachments
      );
    } else {
      if (!userApiKey) {
        res.status(400).json({ error: `Paste your ${provider.toUpperCase()} API key in AI Accounts to connect.` });
        return;
      }
      text = await callOpenAICompat(provider, userApiKey, model, system, messages, attachments);
    }

    // Deduct credits only after AI response succeeds
    if (!isVerifiedOwner && !allowance.unlimitedUnlocked) {
      const current = allowanceStore.devices[deviceKey] || allowance;
      current.credits = Math.max(0, current.credits - creditCost);
      current.totalSpent += creditCost;
      current.updatedAt = Date.now();
      allowanceStore.devices[deviceKey] = current;
      saveAllowanceStore();
    }

    res.json({
      text,
      provider,
      model,
      wallet: serializeAllowance(allowanceStore.devices[deviceKey] || allowance, isVerifiedOwner),
    });
  } catch (err: any) {
    const status = Number(err?.status) || 500;
    const headerKey = String(req.headers["x-provider-key"] || "").trim();
    const message = sanitizeErrorMessage(
      err?.message || "Failed to reach the AI provider.",
      headerKey,
      typeof req.body?.apiKey === "string" ? req.body.apiKey : undefined,
      process.env.GEMINI_API_KEY
    );
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: message,
    });
  }
});

// Test & verify a user's API key against the chosen provider
app.post("/api/providers/test", async (req, res) => {
  try {
    const body = req.body || {};
    const provider = String(body.provider || "google") as ValidProvider;
    const model = String(body.model || "").trim();
    const apiKey = String(req.headers["x-provider-key"] || body.apiKey || "").trim();

    if (!VALID_PROVIDERS.has(provider)) {
      res.status(400).json({ ok: false, error: "Unsupported AI provider." });
      return;
    }

    if (provider === "google") {
      const testModel = model || "gemini-helium";
      await callGemini(apiKey || undefined, testModel, "Reply with the single word OK.", [
        { role: "user", content: "Ping" },
      ], "fast");
      res.json({ ok: true, message: "Google Gemini key verified and ready." });
      return;
    }

    if (!apiKey) {
      res.status(400).json({ ok: false, error: "Please paste an API key first." });
      return;
    }

    if (provider === "anthropic") {
      await callAnthropic(apiKey, model || "claude-haiku-5-5", "Reply with OK.", [
        { role: "user", content: "Ping" },
      ]);
      res.json({ ok: true, message: "Anthropic (Claude) account connected." });
      return;
    }

    await callOpenAICompat(provider, apiKey, model, "Reply with OK.", [
      { role: "user", content: "Ping" },
    ]);
    res.json({ ok: true, message: `${provider.toUpperCase()} account connected.` });
  } catch (err: any) {
    const headerKey = String(req.headers["x-provider-key"] || "").trim();
    res.status(400).json({
      ok: false,
      error: sanitizeErrorMessage(
        err?.message || "Could not verify that API key. Double-check the key and model name.",
        headerKey,
        typeof req.body?.apiKey === "string" ? req.body.apiKey : undefined,
        process.env.GEMINI_API_KEY
      ),
    });
  }
});

// ---------------------------------------------------------------------------
// Bridge Status & Roblox / Blender Endpoints
// ---------------------------------------------------------------------------
let latestRobloxContext: {
  placeName: string;
  scriptCount: number;
  workspaceCount: number;
  errorCount: number;
  selection: string[];
  recentErrors: string[];
  tree: string;
  syncedAt: number;
} | null = null;

let connectedRobloxVersion: string | null = null;
let connectedRobloxHash: string | null = null;

function getPluginMeta(target: keyof typeof PLUGIN_FILES) {
  const entry = PLUGIN_FILES[target];
  const baseDir = path.resolve(__dirname, "public", "plugins");
  const fullPath = path.resolve(baseDir, entry.file);
  if (!fullPath.startsWith(baseDir + path.sep) || !fs.existsSync(fullPath)) {
    return null;
  }
  const raw = fs.readFileSync(fullPath, "utf8");
  const hash = crypto.createHash("sha256").update(raw).digest("hex").slice(0, 12);
  const verMatch = raw.match(/PLUGIN_VERSION\s*=\s*"([^"]+)"/) || raw.match(/"version":\s*\(([^)]+)\)/);
  const version = target === "roblox" ? (verMatch?.[1] || "4.1.0") : "1.0.0";
  const stat = fs.statSync(fullPath);
  return { version, hash, size: Buffer.byteLength(raw, "utf8"), updatedAt: Math.round(stat.mtimeMs) };
}

app.get("/api/bridge/status", (_req, res) => {
  const robloxMeta = getPluginMeta("roblox");
  const updateAvailable = Boolean(
    robloxBridge.connected() &&
      robloxMeta &&
      connectedRobloxHash &&
      connectedRobloxHash !== robloxMeta.hash
  );
  res.json({
    roblox: {
      connected: robloxBridge.connected(),
      lastPollAgoMs: robloxBridge.lastPollAgoMs(),
      queuedCount: robloxBridge.queuedCount(),
      pluginVersion: connectedRobloxVersion,
      pluginHash: connectedRobloxHash,
      latestVersion: robloxMeta?.version || null,
      latestHash: robloxMeta?.hash || null,
      updateAvailable,
    },
    blender: {
      connected: blenderBridge.connected(),
      lastPollAgoMs: blenderBridge.lastPollAgoMs(),
      queuedCount: blenderBridge.queuedCount(),
    },
    robloxContext: latestRobloxContext,
    history: bridgeHistory,
  });
});

// Roblox Studio plugin live context sync
app.post("/api/bridge/roblox/context", (req, res) => {
  if (req.headers["x-snowpilot"] !== "1") {
    res.status(403).json({ error: "Missing x-snowpilot header" });
    return;
  }
  const b = req.body || {};
  latestRobloxContext = {
    placeName: typeof b.placeName === "string" ? b.placeName.slice(0, 100) : "Roblox Place",
    scriptCount: Number(b.scriptCount) || 0,
    workspaceCount: Number(b.workspaceCount) || 0,
    errorCount: Number(b.errorCount) || 0,
    selection: Array.isArray(b.selection) ? b.selection.slice(0, 15).map((s: unknown) => String(s).slice(0, 160)) : [],
    recentErrors: Array.isArray(b.recentErrors) ? b.recentErrors.slice(0, 8).map((s: unknown) => String(s).slice(0, 200)) : [],
    tree: typeof b.tree === "string" ? b.tree.slice(0, 16000) : "",
    syncedAt: Date.now(),
  };
  res.json({ ok: true });
});

// Roblox Studio plugin live version & self-update endpoints
app.get("/api/bridge/roblox/version", (req, res) => {
  if (req.headers["x-snowpilot"] !== "1") {
    res.status(403).json({ error: "Missing x-snowpilot header" });
    return;
  }
  const meta = getPluginMeta("roblox");
  if (!meta) {
    res.status(404).json({ error: "Plugin unavailable" });
    return;
  }
  res.json(meta);
});

app.get("/api/bridge/roblox/agent", (req, res) => {
  if (req.headers["x-snowpilot"] !== "1") {
    res.status(403).json({ error: "Missing x-snowpilot header" });
    return;
  }
  const meta = getPluginMeta("roblox");
  const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  const originUrl = host ? `${proto}://${host}/api/bridge/roblox` : "";
  const content = readPluginFile("roblox", originUrl);
  if (!meta || content === null) {
    res.status(404).json({ error: "Plugin unavailable" });
    return;
  }
  res.setHeader("X-SnowPilot-Latest-Hash", meta.hash);
  res.setHeader("X-SnowPilot-Latest-Version", meta.version);
  res.type("text/plain").send(content);
});

app.get("/api/plugins/version", (_req, res) => {
  res.json({
    roblox: getPluginMeta("roblox"),
    blender: getPluginMeta("blender"),
    bridge: getPluginMeta("bridge"),
  });
});

// ---------------------------------------------------------------------------
// MCP Server Manifest & Safe Endpoint Probe
// ---------------------------------------------------------------------------
function isSafePublicHttpsUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host === "0.0.0.0" ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("169.254.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host === "::1" ||
      host.startsWith("[::1]") ||
      host.startsWith("[fc") ||
      host.startsWith("[fd") ||
      host.startsWith("[fe80")
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

app.get("/api/mcp/manifest", (_req, res) => {
  res.json({
    name: "SnowPilot",
    version: "4.1.0",
    servers: {
      forgegui: {
        label: "ForgeGUI MCP",
        transport: "http-or-plugin",
        tools: ["generate_ui", "generate_icon", "import_imagelabel", "build_shop_gui", "build_hud"],
      },
      roblox: {
        label: "Roblox Studio MCP",
        transport: "stdio-and-bridge",
        windowsCommand: "cmd.exe /c %LOCALAPPDATA%\\Roblox\\mcp.bat",
        macCommand: "/Applications/RobloxStudio.app/Contents/MacOS/StudioMCP",
        tools: ["tree", "selection", "read", "write", "delete", "create_ui", "playtest_check", "run_luau", "check_update"],
      },
      blender: {
        label: "Blender MCP",
        transport: "stdio-and-bridge",
        command: "uvx blender-mcp",
        package: "mcp-for-blender",
        tools: ["get_scene_info", "execute_blender_code", "look", "search_assets", "import_asset", "generate_3d"],
      },
    },
  });
});

app.post("/api/mcp/test", async (req, res) => {
  const endpointUrl = typeof req.body?.endpointUrl === "string" ? req.body.endpointUrl.trim() : "";
  const apiKey = String(req.headers["x-mcp-key"] || req.body?.apiKey || "").trim();

  const parsed = isSafePublicHttpsUrl(endpointUrl);
  if (!parsed) {
    res.status(400).json({
      ok: false,
      error: "Enter a valid public https:// MCP endpoint URL (private/local network URLs cannot be probed from the cloud server).",
    });
    return;
  }

  try {
    const headers: Record<string, string> = {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    };
    if (apiKey) headers.authorization = `Bearer ${apiKey}`;

    const initResp = await fetch(parsed.toString(), {
      method: "POST",
      headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "SnowPilot", version: "4.1.0" },
        },
      }),
      signal: AbortSignal.timeout(7000),
    });

    const text = await initResp.text();
    if (!initResp.ok) {
      throw new Error(`Endpoint returned HTTP ${initResp.status}.`);
    }

    let serverName = "MCP Server";
    let toolsCount: number | undefined;
    try {
      const dataLine = text.split("\n").find((l) => l.startsWith("data:"))?.slice(5).trim() || text;
      const parsedJson = JSON.parse(dataLine);
      if (parsedJson?.result?.serverInfo?.name) {
        serverName = String(parsedJson.result.serverInfo.name);
      }
      if (parsedJson?.error?.message) {
        throw new Error(String(parsedJson.error.message));
      }
    } catch (e: any) {
      if (e?.message && !String(e.message).includes("JSON")) throw e;
    }

    // Attempt tools/list probe
    try {
      const toolsResp = await fetch(parsed.toString(), {
        method: "POST",
        headers,
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
        signal: AbortSignal.timeout(5000),
      });
      if (toolsResp.ok) {
        const rawTools = await toolsResp.text();
        const line = rawTools.split("\n").find((l) => l.startsWith("data:"))?.slice(5).trim() || rawTools;
        const json = JSON.parse(line);
        if (Array.isArray(json?.result?.tools)) {
          toolsCount = json.result.tools.length;
        }
      }
    } catch {
      // optional
    }

    res.json({
      ok: true,
      serverName,
      toolsCount,
      message: toolsCount !== undefined
        ? `Connected to ${serverName} (${toolsCount} tools detected).`
        : `Connected to ${serverName}.`,
    });
  } catch (err: any) {
    res.status(400).json({
      ok: false,
      error: sanitizeErrorMessage(err?.message || "Could not reach that MCP endpoint.", apiKey),
    });
  }
});

// Roblox Studio bridge health check (no custom header required)
app.get("/api/bridge/roblox/ping", (_req, res) => {
  const meta = getPluginMeta("roblox");
  res.json({
    ok: true,
    service: "SnowPilot Roblox Studio Bridge",
    connected: robloxBridge.connected(),
    latestVersion: meta?.version || "4.2.0",
    latestHash: meta?.hash || null,
  });
});

// Roblox Studio plugin long-poll
app.get("/api/bridge/roblox/poll", async (req, res) => {
  if (req.headers["x-snowpilot"] !== "1") {
    res.status(403).json({ error: "Missing x-snowpilot header" });
    return;
  }
  const v = req.headers["x-snowpilot-version"];
  const h = req.headers["x-snowpilot-hash"];
  if (typeof v === "string" && v.trim()) connectedRobloxVersion = v.trim().slice(0, 24);
  if (typeof h === "string" && h.trim()) connectedRobloxHash = h.trim().slice(0, 32);

  const meta = getPluginMeta("roblox");
  if (meta) {
    res.setHeader("X-SnowPilot-Latest-Hash", meta.hash);
    res.setHeader("X-SnowPilot-Latest-Version", meta.version);
  }
  const waitSec = Number(req.query.wait);
  const waitMs = Number.isFinite(waitSec) && waitSec > 0 ? Math.round(waitSec * 1000) : 4000;
  const cmd = await robloxBridge.poll((cb) => req.on("close", cb), waitMs);
  if (!res.writableEnded) res.json(cmd);
});

app.post("/api/bridge/roblox/result", (req, res) => {
  if (req.headers["x-snowpilot"] !== "1") {
    res.status(403).json({ error: "Missing x-snowpilot header" });
    return;
  }
  const { id, ok, data } = req.body || {};
  if (typeof id === "number") {
    robloxBridge.resolveResult(id, Boolean(ok), data, updateBridgeLog);
  }
  res.json({ ok: true });
});

app.post("/api/bridge/roblox/command", (req, res) => {
  const { tool, path: objPath, class: className, source, label } = req.body || {};
  const allowed = new Set([
    "tree",
    "selection",
    "read",
    "write",
    "delete",
    "run_luau",
    "create_ui",
    "playtest_check",
    "check_update",
  ]);
  if (!allowed.has(String(tool))) {
    res.status(400).json({ error: "Unsupported Roblox Studio tool." });
    return;
  }
  const queued = robloxBridge.enqueue(
    {
      tool: String(tool),
      path: typeof objPath === "string" ? objPath : undefined,
      class: typeof className === "string" ? className : undefined,
      source: typeof source === "string" ? source.slice(0, 200000) : undefined,
      label: typeof label === "string" ? label.slice(0, 80) : undefined,
    },
    pushBridgeLog
  );
  res.json({
    ok: true,
    connected: robloxBridge.connected(),
    commandId: queued.id,
    message: robloxBridge.connected()
      ? "Sent directly to Roblox Studio."
      : "Queued on the bridge. Open Roblox Studio with SnowPilotPlugin.lua enabled (or run snowpilot-bridge.js) to execute.",
  });
});

// Blender add-on long-poll
app.get("/api/bridge/blender/poll", async (req, res) => {
  if (req.headers["x-snowpilot"] !== "1") {
    res.status(403).json({ error: "Missing x-snowpilot header" });
    return;
  }
  const cmd = await blenderBridge.poll((cb) => req.on("close", cb));
  if (!res.writableEnded) res.json(cmd);
});

app.post("/api/bridge/blender/result", (req, res) => {
  if (req.headers["x-snowpilot"] !== "1") {
    res.status(403).json({ error: "Missing x-snowpilot header" });
    return;
  }
  const { id, ok, data } = req.body || {};
  if (typeof id === "number") {
    blenderBridge.resolveResult(id, Boolean(ok), data, updateBridgeLog);
  }
  res.json({ ok: true });
});

app.post("/api/bridge/blender/command", (req, res) => {
  const { tool, source, filename, label } = req.body || {};
  const allowed = new Set(["scene_tree", "run_python", "create_tree", "export_roblox_fbx", "export_glb"]);
  if (!allowed.has(String(tool))) {
    res.status(400).json({ error: "Unsupported Blender tool." });
    return;
  }
  const queued = blenderBridge.enqueue(
    {
      tool: String(tool),
      source: typeof source === "string" ? source.slice(0, 200000) : undefined,
      filename: typeof filename === "string" ? filename.slice(0, 80) : undefined,
      label: typeof label === "string" ? label.slice(0, 80) : undefined,
    },
    pushBridgeLog
  );
  res.json({
    ok: true,
    connected: blenderBridge.connected(),
    commandId: queued.id,
    message: blenderBridge.connected()
      ? "Sent directly to Blender."
      : "Queued on the bridge. Open Blender with the SnowPilot add-on connected to execute.",
  });
});

// Downloadable plugins served cleanly with attachment headers
const PLUGIN_FILES = {
  roblox: { file: "SnowPilotPlugin.lua", downloadName: "SnowPilotPlugin.lua" },
  blender: { file: "snowpilot_blender_addon.py", downloadName: "snowpilot_blender_addon.py" },
  bridge: { file: "snowpilot-bridge.js", downloadName: "snowpilot-bridge.js" },
} as const;

function readPluginFile(target: keyof typeof PLUGIN_FILES, rawBridgeUrl?: unknown): string | null {
  const entry = PLUGIN_FILES[target];
  if (!entry) return null;
  const baseDir = path.resolve(__dirname, "public", "plugins");
  const fullPath = path.resolve(baseDir, entry.file);
  if (!fullPath.startsWith(baseDir + path.sep) || !fs.existsSync(fullPath)) {
    return null;
  }
  let content = fs.readFileSync(fullPath, "utf8");
  if (target === "roblox") {
    const hash = crypto.createHash("sha256").update(content).digest("hex").slice(0, 12);
    const rawCandidate = typeof rawBridgeUrl === "string" ? rawBridgeUrl.trim().replace(/\/+$/, "") : "";
    let safeBridge = "http://127.0.0.1:34872";
    if (/^https?:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/api\/bridge\/roblox)?$/.test(rawCandidate)) {
      safeBridge =
        /:34872$/.test(rawCandidate) || rawCandidate.endsWith("/api/bridge/roblox")
          ? rawCandidate
          : `${rawCandidate}/api/bridge/roblox`;
    }
    content = content
      .replace("__SNOWPILOT_DEFAULT_BRIDGE_URL__", safeBridge)
      .replace("__SNOWPILOT_PLUGIN_HASH__", hash);
  }
  return content;
}

// Ultra-tiny bootstrap plugin that always loads the live latest SnowPilotPlugin.lua
app.get("/api/plugins/roblox/bootstrap", (req, res) => {
  const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https").split(",")[0].trim();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  const fallbackBase = host ? `${proto}://${host}/api/bridge/roblox` : "";
  const rawCandidate = typeof req.query.bridgeUrl === "string" ? req.query.bridgeUrl.trim().replace(/\/+$/, "") : fallbackBase;
  const safeBase = /^https?:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/api\/bridge\/roblox)?$/.test(rawCandidate)
    ? rawCandidate.endsWith("/api/bridge/roblox")
      ? rawCandidate
      : `${rawCandidate}/api/bridge/roblox`
    : fallbackBase;

  const lua = `-- SnowPilot Live Loader (Save as Local Plugin once — auto-updates forever!)
local HttpService = game:GetService("HttpService")
local BRIDGE = "${safeBase}"
if not plugin then
	warn("[SnowPilot] Select this Script -> right-click -> 'Save as Local Plugin' to run it as a plugin!")
	return
end
if BRIDGE ~= "" and (not plugin:GetSetting("serverUrl") or plugin:GetSetting("serverUrl") == "http://127.0.0.1:34872") then
	plugin:SetSetting("serverUrl", BRIDGE)
end
local ok, resp = pcall(function()
	return HttpService:RequestAsync({
		Url = BRIDGE .. "/agent",
		Method = "GET",
		Headers = { ["x-snowpilot"] = "1" },
	})
end)
if not ok or not resp or not resp.Success then
	warn("[SnowPilot] Could not load plugin from " .. BRIDGE .. " — check Allow HTTP Requests and use your Published ais-pre link.")
	return
end
local fn, err = loadstring(resp.Body)
if not fn then
	warn("[SnowPilot] Syntax error loading plugin:", err)
	return
end
setfenv(fn, setmetatable({ plugin = plugin }, { __index = getfenv(0) }))
fn()
`;
  res.setHeader("Content-Type", "text/x-lua; charset=UTF-8");
  res.send(lua);
});

app.get("/api/plugins/:target/download", (req, res) => {
  const target = req.params.target as keyof typeof PLUGIN_FILES;
  const entry = PLUGIN_FILES[target];
  const content = readPluginFile(target, req.query.bridgeUrl);
  if (!entry || content === null) {
    res.status(404).json({ error: "Plugin file unavailable." });
    return;
  }
  res.setHeader("Content-Disposition", `attachment; filename="${entry.downloadName}"`);
  res.setHeader("Content-Type", target === "roblox" ? "text/x-lua; charset=UTF-8" : "text/plain; charset=UTF-8");
  res.send(content);
});

app.get("/api/plugins/:target/source", (req, res) => {
  const target = req.params.target as keyof typeof PLUGIN_FILES;
  const content = readPluginFile(target, req.query.bridgeUrl);
  if (content === null) {
    res.status(404).json({ error: "Plugin file unavailable." });
    return;
  }
  res.type("text/plain").send(content);
});

// ---------------------------------------------------------------------------
// Discord Credit Crates & Single-Use SP- Code Redemption
// ---------------------------------------------------------------------------
const OWNER_EMAIL = "emmanuelkibe77@gmail.com";
const CRATE_MIN_CREDITS = 10;
const CRATE_MAX_CREDITS = 15;
const SP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

interface CrateRecord {
  id: string;
  title: string;
  minCredits: number;
  maxCredits: number;
  maxClaims: number;
  claimedCount: number;
  closed: boolean;
  createdAt: number;
  claimsByClaimer: Record<string, string>; // claimerId -> normalizedCode
  claimsByDevice?: Record<string, string>; // hashed hardware deviceKey -> normalizedCode
}

interface IssuedCrateCode {
  code: string; // SP-XXXXXXXX
  normalized: string;
  crateId: string;
  credits: number;
  createdAt: number;
  redeemed: boolean;
  redeemedAt?: number;
}

interface CrateStore {
  crates: Record<string, CrateRecord>;
  issuedCodes: Record<string, IssuedCrateCode>; // keyed by normalized code
}

const DATA_DIR = path.resolve(__dirname, ".data");
const CRATES_FILE = path.resolve(DATA_DIR, "crates.json");

function loadCrateStore(): CrateStore {
  try {
    if (!fs.existsSync(CRATES_FILE)) {
      return { crates: {}, issuedCodes: {} };
    }
    const raw = fs.readFileSync(CRATES_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<CrateStore>;
    return {
      crates: parsed?.crates && typeof parsed.crates === "object" ? parsed.crates : {},
      issuedCodes:
        parsed?.issuedCodes && typeof parsed.issuedCodes === "object" ? parsed.issuedCodes : {},
    };
  } catch {
    return { crates: {}, issuedCodes: {} };
  }
}

const crateStore: CrateStore = loadCrateStore();

function saveCrateStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${CRATES_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(crateStore, null, 2), "utf8");
    fs.renameSync(tmp, CRATES_FILE);
  } catch (err) {
    console.error("Failed to save crates store:", (err as Error)?.message);
  }
}

// ---------------------------------------------------------------------------
// Hashed Hardware ID & Shared Device Allowance Store
// ---------------------------------------------------------------------------
const STARTER_ALLOWANCE_CREDITS = 10;
const ALLOWANCES_FILE = path.resolve(DATA_DIR, "allowances.json");
const DEVICE_HMAC_SECRET =
  (process.env.DEVICE_HASH_SECRET && process.env.DEVICE_HASH_SECRET.trim()) ||
  crypto.randomBytes(32).toString("hex");

interface AllowanceRecord {
  deviceTag: string;
  credits: number;
  redeemedCodes: string[];
  unlimitedUnlocked: boolean;
  totalSpent: number;
  createdAt: number;
  updatedAt: number;
}

interface AllowanceStore {
  devices: Record<string, AllowanceRecord>;
}

const HIDDEN_SERVER_PROMO_CODES: Array<{
  code: string;
  credits: number;
  unlimited?: boolean;
}> = [
  { code: "SP-7K4N9M2Q", credits: 15 },
  { code: "SP-H3R8X5WT", credits: 10 },
  { code: "SP-C6P2V9JB", credits: 12 },
  { code: "SP-M4Z7D3NF", credits: 10 },
  { code: "SP-W8Y5L6KA", credits: 15 },
  { code: "RELEASE", credits: 15 },
  { code: "UPDATE1", credits: 10 },
  { code: "UPDATE2", credits: 12 },
  { code: "UPDATE3", credits: 10 },
  { code: "UPDATE4", credits: 15 },
  { code: "SNOWUNLIMITED", credits: 0, unlimited: true },
];

function loadAllowanceStore(): AllowanceStore {
  try {
    if (!fs.existsSync(ALLOWANCES_FILE)) return { devices: {} };
    const raw = fs.readFileSync(ALLOWANCES_FILE, "utf8");
    const parsed = JSON.parse(raw) as Partial<AllowanceStore>;
    return {
      devices: parsed?.devices && typeof parsed.devices === "object" ? parsed.devices : {},
    };
  } catch {
    return { devices: {} };
  }
}

const allowanceStore: AllowanceStore = loadAllowanceStore();

function saveAllowanceStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${ALLOWANCES_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(allowanceStore, null, 2), "utf8");
    fs.renameSync(tmp, ALLOWANCES_FILE);
  } catch (err) {
    console.error("Failed to save allowances store:", (err as Error)?.message);
  }
}

function getReasoningCreditCost(reasoning: string): number {
  if (reasoning === "fast") return 1;
  if (reasoning === "deep") return 4;
  return 2;
}

function computeDeviceKey(req: express.Request): string {
  const clientHash = String(req.headers["x-device-hash"] || "").trim().toLowerCase();
  const material = /^[a-f0-9]{64}$/.test(clientHash)
    ? `client:${clientHash}`
    : `fallback:${String(req.headers["x-forwarded-for"] || req.ip || "local").split(",")[0].trim()}|${String(req.headers["user-agent"] || "").slice(0, 180)}`;
  return crypto.createHmac("sha256", DEVICE_HMAC_SECRET).update(material).digest("hex").slice(0, 32);
}

function getOrCreateAllowance(req: express.Request): { deviceKey: string; record: AllowanceRecord } {
  const deviceKey = computeDeviceKey(req);
  let record = allowanceStore.devices[deviceKey];
  if (!record) {
    const now = Date.now();
    record = {
      deviceTag: `HW-${deviceKey.slice(0, 6).toUpperCase()}`,
      credits: STARTER_ALLOWANCE_CREDITS,
      redeemedCodes: [],
      unlimitedUnlocked: false,
      totalSpent: 0,
      createdAt: now,
      updatedAt: now,
    };
    allowanceStore.devices[deviceKey] = record;
    saveAllowanceStore();
  }
  return { deviceKey, record };
}

function serializeAllowance(record: AllowanceRecord, isOwner: boolean) {
  return {
    deviceTag: record.deviceTag,
    credits: record.credits,
    redeemedCodes: record.redeemedCodes,
    unlimitedUnlocked: Boolean(record.unlimitedUnlocked || isOwner),
    totalSpent: record.totalSpent,
    isOwner,
  };
}

app.get("/api/wallet", async (req, res) => {
  const ownerAuth = req.headers.authorization?.startsWith("Bearer ")
    ? await verifyOwnerToken(req)
    : { ok: false };
  const { record } = getOrCreateAllowance(req);
  res.json({ wallet: serializeAllowance(record, ownerAuth.ok) });
});

function generateAlphaNum(len: number): string {
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) {
    out += SP_ALPHABET[bytes[i] % SP_ALPHABET.length];
  }
  return out;
}

function generateUniqueCrateId(): string {
  let id = `CR-${generateAlphaNum(6)}`;
  while (crateStore.crates[id]) {
    id = `CR-${generateAlphaNum(6)}`;
  }
  return id;
}

function normalizePromoInput(raw: string): string {
  return raw.toUpperCase().replace(/[\s-]+/g, "").trim();
}

function generateUniqueSpCode(): string {
  let code = `SP-${generateAlphaNum(8)}`;
  while (crateStore.issuedCodes[normalizePromoInput(code)]) {
    code = `SP-${generateAlphaNum(8)}`;
  }
  return code;
}

let cachedFirebaseApiKey: string | null = null;
function getFirebaseWebApiKey(): string {
  if (cachedFirebaseApiKey) return cachedFirebaseApiKey;
  try {
    const cfgPath = path.resolve(__dirname, "firebase-applet-config.json");
    const raw = fs.readFileSync(cfgPath, "utf8");
    const parsed = JSON.parse(raw) as { apiKey?: string };
    cachedFirebaseApiKey = typeof parsed.apiKey === "string" ? parsed.apiKey.trim() : "";
  } catch {
    cachedFirebaseApiKey = "";
  }
  return cachedFirebaseApiKey;
}

async function verifyOwnerToken(req: express.Request): Promise<{ ok: boolean; error?: string }> {
  const authHeader = String(req.headers.authorization || "");
  if (!authHeader.startsWith("Bearer ")) {
    return { ok: false, error: "Sign in with the owner Google account first." };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) {
    return { ok: false, error: "Invalid sign-in session." };
  }
  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) {
    return { ok: false, error: "Owner verification is unavailable on this server." };
  }
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(7000),
      }
    );
    if (!resp.ok) {
      return { ok: false, error: "Sign-in expired. Please sign in again." };
    }
    const json = (await resp.json()) as {
      users?: Array<{ email?: string; emailVerified?: boolean }>;
    };
    const user = json?.users?.[0];
    const email = String(user?.email || "").trim().toLowerCase();
    if (!email || !user?.emailVerified || email !== OWNER_EMAIL) {
      return { ok: false, error: "Only the app owner can create or manage Discord crates." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Could not verify owner session right now." };
  }
}

const claimRateMap = new Map<string, number[]>();
function isClaimRateLimited(ip: string): boolean {
  const now = Date.now();
  const windowMs = 60_000;
  const list = (claimRateMap.get(ip) || []).filter((ts) => now - ts < windowMs);
  if (list.length >= 12) return true;
  list.push(now);
  claimRateMap.set(ip, list);
  if (claimRateMap.size > 500) {
    for (const [k, v] of claimRateMap) {
      if (v.every((ts) => now - ts >= windowMs)) claimRateMap.delete(k);
    }
  }
  return false;
}

function serializeCratePublic(crate: CrateRecord, claimerId?: string, deviceKey?: string) {
  const safeClaimer =
    claimerId && /^[a-zA-Z0-9-]{12,80}$/.test(claimerId) ? claimerId : undefined;
  const existingNorm =
    (deviceKey && crate.claimsByDevice?.[deviceKey]) ||
    (safeClaimer ? crate.claimsByClaimer[safeClaimer] : undefined);
  const existingIssued = existingNorm ? crateStore.issuedCodes[existingNorm] : undefined;
  return {
    id: crate.id,
    title: crate.title,
    minCredits: crate.minCredits,
    maxCredits: crate.maxCredits,
    maxClaims: crate.maxClaims,
    claimedCount: crate.claimedCount,
    remaining: Math.max(0, crate.maxClaims - crate.claimedCount),
    closed: crate.closed,
    createdAt: crate.createdAt,
    alreadyClaimed: Boolean(existingIssued),
    yourCode: existingIssued ? existingIssued.code : null,
    yourCredits: existingIssued ? existingIssued.credits : null,
    yourRedeemed: existingIssued ? existingIssued.redeemed : false,
  };
}

// Owner: list all crates
app.get("/api/crates", async (req, res) => {
  const auth = await verifyOwnerToken(req);
  if (!auth.ok) {
    res.status(403).json({ error: auth.error || "Unauthorized" });
    return;
  }
  const list = Object.values(crateStore.crates)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 30)
    .map((c) => serializeCratePublic(c));
  res.json({ crates: list });
});

// Owner: create a Discord crate drop (credits strictly clamped to 10-15)
app.post("/api/crates", async (req, res) => {
  const auth = await verifyOwnerToken(req);
  if (!auth.ok) {
    res.status(403).json({ error: auth.error || "Unauthorized" });
    return;
  }
  const body = req.body || {};
  const rawTitle = typeof body.title === "string" ? body.title.trim() : "";
  const title = rawTitle ? rawTitle.slice(0, 60) : "SnowPilot Credit Crate";
  const maxClaims = Math.max(1, Math.min(100, Math.floor(Number(body.maxClaims) || 5)));
  const minCredits = Math.max(
    CRATE_MIN_CREDITS,
    Math.min(CRATE_MAX_CREDITS, Math.floor(Number(body.minCredits) || CRATE_MIN_CREDITS))
  );
  const maxCredits = Math.max(
    minCredits,
    Math.min(CRATE_MAX_CREDITS, Math.floor(Number(body.maxCredits) || CRATE_MAX_CREDITS))
  );

  const id = generateUniqueCrateId();
  const crate: CrateRecord = {
    id,
    title,
    minCredits,
    maxCredits,
    maxClaims,
    claimedCount: 0,
    closed: false,
    createdAt: Date.now(),
    claimsByClaimer: {},
    claimsByDevice: {},
  };
  crateStore.crates[id] = crate;
  saveCrateStore();
  res.status(201).json({ crate: serializeCratePublic(crate) });
});

// Owner: close/remove a crate
app.delete("/api/crates/:id", async (req, res) => {
  const auth = await verifyOwnerToken(req);
  if (!auth.ok) {
    res.status(403).json({ error: auth.error || "Unauthorized" });
    return;
  }
  const id = String(req.params.id || "").toUpperCase();
  const crate = crateStore.crates[id];
  if (!crate) {
    res.status(404).json({ error: "Crate not found." });
    return;
  }
  crate.closed = true;
  saveCrateStore();
  res.json({ ok: true, crate: serializeCratePublic(crate) });
});

// Public: preview crate details (never exposes other users' codes)
app.get("/api/crates/:id", (req, res) => {
  const id = String(req.params.id || "").toUpperCase();
  if (!/^CR-[A-Z0-9]{6,10}$/.test(id)) {
    res.status(404).json({ error: "Crate not found." });
    return;
  }
  const crate = crateStore.crates[id];
  if (!crate) {
    res.status(404).json({ error: "This credit crate does not exist or has expired." });
    return;
  }
  const claimerId = typeof req.query.claimer === "string" ? req.query.claimer : undefined;
  const deviceKey = computeDeviceKey(req);
  res.json({ crate: serializeCratePublic(crate, claimerId, deviceKey) });
});

// Public: claim one randomized SP- code worth 10-15 credits from a crate (1 per hashed hardware ID)
app.post("/api/crates/:id/claim", (req, res) => {
  const id = String(req.params.id || "").toUpperCase();
  if (!/^CR-[A-Z0-9]{6,10}$/.test(id)) {
    res.status(404).json({ error: "Crate not found." });
    return;
  }
  const ip = String(req.headers["x-forwarded-for"] || req.ip || "local").split(",")[0].trim();
  if (isClaimRateLimited(ip)) {
    res.status(429).json({ error: "Too many claim attempts. Please wait a minute and try again." });
    return;
  }

  const crate = crateStore.crates[id];
  if (!crate) {
    res.status(404).json({ error: "This credit crate does not exist or has expired." });
    return;
  }

  const rawClaimer = typeof req.body?.claimerId === "string" ? req.body.claimerId.trim() : "";
  if (!/^[a-zA-Z0-9-]{12,80}$/.test(rawClaimer)) {
    res.status(400).json({ error: "Invalid claim session. Please refresh and try again." });
    return;
  }

  const deviceKey = computeDeviceKey(req);
  if (!crate.claimsByDevice) crate.claimsByDevice = {};

  // Prevent the same hashed device or browser from claiming twice (even in Incognito)
  const prevNorm = crate.claimsByDevice[deviceKey] || crate.claimsByClaimer[rawClaimer];
  if (prevNorm && crateStore.issuedCodes[prevNorm]) {
    const existing = crateStore.issuedCodes[prevNorm];
    res.json({
      ok: true,
      alreadyClaimed: true,
      code: existing.code,
      credits: existing.credits,
      remaining: Math.max(0, crate.maxClaims - crate.claimedCount),
      maxClaims: crate.maxClaims,
      crateTitle: crate.title,
      redeemed: existing.redeemed,
    });
    return;
  }

  if (crate.closed) {
    res.status(409).json({ error: "This crate has been closed by the owner." });
    return;
  }

  if (crate.claimedCount >= crate.maxClaims) {
    res.status(409).json({ error: "All codes from this crate have already been claimed." });
    return;
  }

  const credits = crypto.randomInt(crate.minCredits, crate.maxCredits + 1);
  const code = generateUniqueSpCode();
  const normalized = normalizePromoInput(code);

  const issued: IssuedCrateCode = {
    code,
    normalized,
    crateId: crate.id,
    credits,
    createdAt: Date.now(),
    redeemed: false,
  };

  crateStore.issuedCodes[normalized] = issued;
  crate.claimsByClaimer[rawClaimer] = normalized;
  crate.claimsByDevice[deviceKey] = normalized;
  crate.claimedCount += 1;
  saveCrateStore();

  res.json({
    ok: true,
    code: issued.code,
    credits: issued.credits,
    remaining: Math.max(0, crate.maxClaims - crate.claimedCount),
    maxClaims: crate.maxClaims,
    crateTitle: crate.title,
    redeemed: false,
  });
});

// Public: redeem a crate-issued single-use SP- code or hidden bonus code into the shared device allowance
app.post("/api/promo/redeem", async (req, res) => {
  const rawCode = typeof req.body?.code === "string" ? req.body.code : "";
  const normalized = normalizePromoInput(rawCode);
  if (!normalized) {
    res.status(400).json({ ok: false, found: false, error: "Enter a code first." });
    return;
  }

  const ownerAuth = req.headers.authorization?.startsWith("Bearer ")
    ? await verifyOwnerToken(req)
    : { ok: false };
  const { record: allowance } = getOrCreateAllowance(req);

  const issued = crateStore.issuedCodes[normalized];
  if (issued) {
    if (issued.redeemed) {
      res.status(409).json({
        ok: false,
        found: true,
        error: `${issued.code} has already been redeemed.`,
        wallet: serializeAllowance(allowance, ownerAuth.ok),
      });
      return;
    }
    issued.redeemed = true;
    issued.redeemedAt = Date.now();
    saveCrateStore();

    allowance.credits += issued.credits;
    if (!allowance.redeemedCodes.includes(issued.code)) {
      allowance.redeemedCodes.push(issued.code);
    }
    allowance.updatedAt = Date.now();
    saveAllowanceStore();

    res.json({
      ok: true,
      found: true,
      code: issued.code,
      credits: issued.credits,
      unlimited: false,
      wallet: serializeAllowance(allowance, ownerAuth.ok),
    });
    return;
  }

  // Check hidden built-in codes server-side (10-15 credits, once per hashed hardware ID)
  const hidden = HIDDEN_SERVER_PROMO_CODES.find((p) => normalizePromoInput(p.code) === normalized);
  if (hidden) {
    if (allowance.redeemedCodes.includes(hidden.code)) {
      res.status(409).json({
        ok: false,
        found: true,
        error: `${hidden.code} was already redeemed on this device.`,
        wallet: serializeAllowance(allowance, ownerAuth.ok),
      });
      return;
    }
    allowance.credits += hidden.credits;
    if (hidden.unlimited) allowance.unlimitedUnlocked = true;
    allowance.redeemedCodes.push(hidden.code);
    allowance.updatedAt = Date.now();
    saveAllowanceStore();

    res.json({
      ok: true,
      found: true,
      code: hidden.code,
      credits: hidden.credits,
      unlimited: Boolean(hidden.unlimited),
      wallet: serializeAllowance(allowance, ownerAuth.ok),
    });
    return;
  }

  res.json({ ok: false, found: false });
});

// Owner: generate a single shareable one-time SP- code worth 10-15 credits
app.post("/api/promo/create", async (req, res) => {
  const auth = await verifyOwnerToken(req);
  if (!auth.ok) {
    res.status(403).json({ error: auth.error || "Unauthorized" });
    return;
  }
  const rawCredits = req.body?.credits;
  const credits =
    typeof rawCredits === "number" && Number.isFinite(rawCredits)
      ? Math.max(CRATE_MIN_CREDITS, Math.min(CRATE_MAX_CREDITS, Math.floor(rawCredits)))
      : crypto.randomInt(CRATE_MIN_CREDITS, CRATE_MAX_CREDITS + 1);
  const code = generateUniqueSpCode();
  const normalized = normalizePromoInput(code);
  const issued: IssuedCrateCode = {
    code,
    normalized,
    crateId: "DIRECT",
    credits,
    createdAt: Date.now(),
    redeemed: false,
  };
  crateStore.issuedCodes[normalized] = issued;
  saveCrateStore();
  res.status(201).json({
    ok: true,
    code: issued.code,
    credits: issued.credits,
  });
});

// ---------------------------------------------------------------------------
// Owner Live Update Broadcasts (web banner + optional Roblox plugin update check)
// ---------------------------------------------------------------------------
interface AppUpdateRecord {
  id: string;
  version: string;
  title: string;
  notes: string;
  forceRefresh: boolean;
  robloxPluginPushed: boolean;
  createdAt: number;
}

const UPDATES_FILE = path.resolve(DATA_DIR, "updates.json");

function loadUpdatesList(): AppUpdateRecord[] {
  try {
    if (!fs.existsSync(UPDATES_FILE)) return [];
    const raw = fs.readFileSync(UPDATES_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

let pushedUpdates: AppUpdateRecord[] = loadUpdatesList();

function saveUpdatesList(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${UPDATES_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(pushedUpdates.slice(0, 20), null, 2), "utf8");
    fs.renameSync(tmp, UPDATES_FILE);
  } catch (err) {
    console.error("Failed to save updates store:", (err as Error)?.message);
  }
}

app.get("/api/updates", (_req, res) => {
  res.json({
    latest: pushedUpdates[0] || null,
    history: pushedUpdates.slice(0, 15),
  });
});

app.post("/api/updates", async (req, res) => {
  const auth = await verifyOwnerToken(req);
  if (!auth.ok) {
    res.status(403).json({ error: auth.error || "Unauthorized" });
    return;
  }
  const body = req.body || {};
  const version =
    typeof body.version === "string" && body.version.trim()
      ? body.version.trim().slice(0, 24)
      : "v4.3.0";
  const title =
    typeof body.title === "string" && body.title.trim()
      ? body.title.trim().slice(0, 80)
      : "New Update Available";
  const notes =
    typeof body.notes === "string" ? body.notes.trim().slice(0, 400) : "";
  const forceRefresh = Boolean(body.forceRefresh);
  const pushRobloxPlugin = Boolean(body.pushRobloxPlugin);

  if (pushRobloxPlugin) {
    robloxBridge.enqueue(
      {
        tool: "check_update",
        label: `Owner pushed update ${version}`,
      },
      pushBridgeLog
    );
  }

  const update: AppUpdateRecord = {
    id: `UPD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    version,
    title,
    notes,
    forceRefresh,
    robloxPluginPushed: pushRobloxPlugin,
    createdAt: Date.now(),
  };

  pushedUpdates = [update, ...pushedUpdates].slice(0, 20);
  saveUpdatesList();

  res.status(201).json({
    ok: true,
    update,
    robloxConnected: robloxBridge.connected(),
  });
});

app.delete("/api/updates/:id", async (req, res) => {
  const auth = await verifyOwnerToken(req);
  if (!auth.ok) {
    res.status(403).json({ error: auth.error || "Unauthorized" });
    return;
  }
  const id = String(req.params.id || "").trim();
  const prevLen = pushedUpdates.length;
  pushedUpdates = pushedUpdates.filter((u) => u.id !== id);
  if (pushedUpdates.length === prevLen) {
    res.status(404).json({ error: "Update not found." });
    return;
  }
  saveUpdatesList();
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Static & Vite Dev Middleware
// ---------------------------------------------------------------------------
async function start() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SnowPilot server running at http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error("Failed to start SnowPilot server:", err);
  process.exit(1);
});
