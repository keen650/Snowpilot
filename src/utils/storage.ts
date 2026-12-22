import type {
  AppSettings,
  ChatThread,
  CreditWallet,
  DailyUsage,
  McpServerConfig,
  McpServerId,
  ProjectFolder,
  ProviderId,
  ProviderKeyConfig,
} from "../types.ts";
import { STARTER_CREDITS, type PromoCodeDef } from "../data/promoCodes.ts";

const KEYS = {
  projects: "snowpilot.projects.v2",
  chats: "snowpilot.chats.v2",
  settings: "snowpilot.settings.v2",
  usage: "snowpilot.usage.v2",
  providerKeys: "snowpilot.providerKeys.v2",
  activeSelection: "snowpilot.selection.v2",
  mcpConfigs: "snowpilot.mcp.v1",
  wallet: "snowpilot.wallet.v1",
  customPromoCodes: "snowpilot.customPromoCodes.v1",
} as const;

export const DEFAULT_MCP_CONFIGS: Record<McpServerId, McpServerConfig> = {
  forgegui: {
    enabled: true,
    endpointUrl: "",
    apiKey: "",
    rememberKey: false,
  },
  roblox: {
    enabled: true,
    endpointUrl: "",
    apiKey: "",
    rememberKey: false,
  },
  blender: {
    enabled: true,
    endpointUrl: "",
    apiKey: "",
    rememberKey: false,
  },
};

export const DEFAULT_SETTINGS: AppSettings = {
  beginnerFriendly: true,
  includeUndoNotes: true,
  defaultTarget: "auto",
  defaultReasoning: "balanced",
  customSystemPrompt: "",
};

export const DEFAULT_PROJECTS: ProjectFolder[] = [
  { id: "proj-default", name: "Default", expanded: true, createdAt: Date.now() - 86400000 * 3 },
  { id: "proj-blender", name: "Blender Props", expanded: true, createdAt: Date.now() - 86400000 * 2 },
];

export function todayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota failures
  }
}

export function loadProjects(): ProjectFolder[] {
  const list = loadJson<ProjectFolder[]>(KEYS.projects, DEFAULT_PROJECTS);
  return Array.isArray(list) && list.length > 0 ? list : DEFAULT_PROJECTS;
}

export function saveProjects(projects: ProjectFolder[]): void {
  saveJson(KEYS.projects, projects);
}

export function loadChats(): ChatThread[] {
  const list = loadJson<ChatThread[]>(KEYS.chats, []);
  return Array.isArray(list) ? list : [];
}

export function saveChats(chats: ChatThread[]): void {
  const MAX_PERSISTED_DATA_URL_LEN = 450_000;
  const sanitized = chats.map((chat) => ({
    ...chat,
    messages: chat.messages.map((msg) => {
      if (!msg.attachments || msg.attachments.length === 0) return msg;
      return {
        ...msg,
        attachments: msg.attachments.map((att) => {
          const isBlobUrl = att.previewUrl.startsWith("blob:");
          const tooLarge =
            att.kind === "video" ||
            isBlobUrl ||
            att.previewUrl.length > MAX_PERSISTED_DATA_URL_LEN;
          if (!tooLarge) return att;
          return {
            id: att.id,
            kind: att.kind,
            name: att.name,
            mime: att.mime,
            size: att.size,
            previewUrl: "",
            ephemeral: true,
          };
        }),
      };
    }),
  }));
  saveJson(KEYS.chats, sanitized);
}

export function loadSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...loadJson<Partial<AppSettings>>(KEYS.settings, {}) };
}

export function saveSettings(settings: AppSettings): void {
  saveJson(KEYS.settings, settings);
}

export function loadUsage(): Record<string, DailyUsage> {
  return loadJson<Record<string, DailyUsage>>(KEYS.usage, {});
}

export function saveUsage(usage: Record<string, DailyUsage>): void {
  saveJson(KEYS.usage, usage);
}

export function loadRememberedKeys(): Partial<Record<ProviderId, ProviderKeyConfig>> {
  return loadJson<Partial<Record<ProviderId, ProviderKeyConfig>>>(KEYS.providerKeys, {});
}

export function saveRememberedKeys(configs: Partial<Record<ProviderId, ProviderKeyConfig>>): void {
  const filtered: Partial<Record<ProviderId, ProviderKeyConfig>> = {};
  (Object.keys(configs) as ProviderId[]).forEach((pid) => {
    const cfg = configs[pid];
    if (!cfg) return;
    if (cfg.rememberLocal) {
      filtered[pid] = cfg;
    } else {
      filtered[pid] = {
        ...cfg,
        apiKey: "",
      };
    }
  });
  saveJson(KEYS.providerKeys, filtered);
}

export function loadSelection(): { provider: ProviderId; model: string } {
  return loadJson(KEYS.activeSelection, { provider: "google", model: "gemini-helium" });
}

export function saveSelection(selection: { provider: ProviderId; model: string }): void {
  saveJson(KEYS.activeSelection, selection);
}

export function loadMcpConfigs(): Record<McpServerId, McpServerConfig> {
  const saved = loadJson<Partial<Record<McpServerId, Partial<McpServerConfig>>>>(KEYS.mcpConfigs, {});
  return {
    forgegui: { ...DEFAULT_MCP_CONFIGS.forgegui, ...(saved.forgegui || {}) },
    roblox: { ...DEFAULT_MCP_CONFIGS.roblox, ...(saved.roblox || {}) },
    blender: { ...DEFAULT_MCP_CONFIGS.blender, ...(saved.blender || {}) },
  };
}

export function saveMcpConfigs(configs: Record<McpServerId, McpServerConfig>): void {
  const sanitized: Record<McpServerId, McpServerConfig> = {
    forgegui: {
      ...configs.forgegui,
      apiKey: configs.forgegui.rememberKey ? configs.forgegui.apiKey : "",
    },
    roblox: {
      ...configs.roblox,
      apiKey: configs.roblox.rememberKey ? configs.roblox.apiKey : "",
    },
    blender: {
      ...configs.blender,
      apiKey: configs.blender.rememberKey ? configs.blender.apiKey : "",
    },
  };
  saveJson(KEYS.mcpConfigs, sanitized);
}

export function loadWallet(): CreditWallet {
  const saved = loadJson<Partial<CreditWallet> | null>(KEYS.wallet, null);
  if (!saved || typeof saved.credits !== "number") {
    return { credits: STARTER_CREDITS, redeemedCodes: [], unlimitedUnlocked: false };
  }
  return {
    credits: Math.max(0, Math.floor(saved.credits)),
    redeemedCodes: Array.isArray(saved.redeemedCodes)
      ? saved.redeemedCodes.filter((c): c is string => typeof c === "string")
      : [],
    unlimitedUnlocked: Boolean(saved.unlimitedUnlocked),
  };
}

export function saveWallet(wallet: CreditWallet): void {
  saveJson(KEYS.wallet, wallet);
}

export function loadCustomPromoCodes(): PromoCodeDef[] {
  const list = loadJson<PromoCodeDef[]>(KEYS.customPromoCodes, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter(
      (p) =>
        p &&
        typeof p.code === "string" &&
        typeof p.credits === "number" &&
        typeof p.label === "string"
    )
    .map((p) =>
      p.unlimited
        ? p
        : {
            ...p,
            credits: Math.max(10, Math.min(15, Math.floor(p.credits))),
          }
    );
}

export function saveCustomPromoCodes(codes: PromoCodeDef[]): void {
  saveJson(KEYS.customPromoCodes, codes.slice(0, 50));
}

export function getOrCreateClaimerId(): string {
  const key = "snowpilot.claimerId.v1";
  try {
    const existing = localStorage.getItem(key);
    if (existing && /^[a-zA-Z0-9-]{12,80}$/.test(existing)) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `sp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(key, generated);
    return generated;
  } catch {
    return `sp-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function buildSystemPrompt(
  settings: AppSettings,
  target: string,
  mcpConfigs?: Record<McpServerId, McpServerConfig>
): string {
  const parts: string[] = [
    "You are SnowPilot, a friendly, sharp AI studio assistant specializing in Roblox Studio (Luau) and Blender 3D (Python bpy).",
  ];

  if (target === "roblox") {
    parts.push("Focus on Roblox Studio and modern Luau (task.wait, GetService, Instance.new, proper Anchoring and Material usage).");
  } else if (target === "blender") {
    parts.push("Focus on Blender 3.6+/4.x Python (bpy) scripts that run cleanly from the N-panel add-on and export cleanly to Roblox Studio (apply scale, low-to-mid poly, clean object naming).");
  } else if (target === "both") {
    parts.push("When building 3D assets, provide a Blender Python (bpy) script for the mesh AND a Roblox Luau script to wire its gameplay or import behavior.");
  }

  if (mcpConfigs) {
    const activeMcp: string[] = [];
    if (mcpConfigs.forgegui?.enabled) {
      activeMcp.push(
        "ForgeGUI MCP (UI/HUD layouts, icons, thumbnails, ImageLabel wiring, clean ScreenGui hierarchies with UICorner/UIStroke/UIListLayout)"
      );
    }
    if (mcpConfigs.roblox?.enabled) {
      activeMcp.push(
        "Roblox Studio MCP (native Studio MCP server + SnowPilotPlugin.lua v4.1 tools: tree, selection, read, write, delete, create_ui, playtest_check, run_luau)"
      );
    }
    if (mcpConfigs.blender?.enabled) {
      activeMcp.push(
        "Blender MCP (mcp-for-blender tools: get_scene_info, execute_blender_code, look, search_assets, import_asset, generate_3d, Roblox FBX export)"
      );
    }
    if (activeMcp.length > 0) {
      parts.push(`Enabled MCP integrations in this workspace: ${activeMcp.join("; ")}. Tailor scripts and workflows so they work seamlessly with these MCP servers.`);
    }
  }

  if (settings.beginnerFriendly) {
    parts.push("Keep explanations clear, practical, and easy to follow without fluff. End with one quick test step the user can try.");
  }

  if (settings.includeUndoNotes) {
    parts.push("Write scripts safely so they can be undone cleanly in Studio or Blender.");
  }

  if (settings.customSystemPrompt.trim()) {
    parts.push(settings.customSystemPrompt.trim());
  }

  parts.push(
    "Always wrap code in fenced markdown code blocks using ```lua for Roblox Luau and ```python for Blender Python so SnowPilot can offer one-click Send to Studio and Send to Blender buttons."
  );

  return parts.join("\n\n");
}
