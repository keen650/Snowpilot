import React, { useMemo, useState } from "react";
import {
  Box,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FolderTree,
  Gamepad2,
  Loader2,
  Palette,
  Play,
  RefreshCw,
  Sparkles,
  Terminal,
  Workflow,
} from "lucide-react";
import type { BridgeStatus, McpServerConfig, McpServerId, TargetTool } from "../types.ts";
import { ROBLOX_PRESET_SCRIPT } from "../data/providers.ts";

interface MCPViewProps {
  configs: Record<McpServerId, McpServerConfig>;
  bridgeStatus: BridgeStatus;
  onUpdateConfig: (id: McpServerId, next: Partial<McpServerConfig>) => void;
  onSendToRoblox: (tool: string, payload: Record<string, unknown>, label: string) => void;
  onSendToBlender: (tool: string, payload: Record<string, unknown>, label: string) => void;
  onOpenPlugins: () => void;
  onPromptInChat: (prompt: string, target: TargetTool) => void;
  onNotify: (message: string, type?: "info" | "success" | "error") => void;
}

type OsPreset = "windows" | "unix";
type ClientPreset = "claude" | "cursor" | "vscode";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const MCPView: React.FC<MCPViewProps> = ({
  configs,
  bridgeStatus,
  onUpdateConfig,
  onSendToRoblox,
  onSendToBlender,
  onOpenPlugins,
  onPromptInChat,
  onNotify,
}) => {
  const [osPreset, setOsPreset] = useState<OsPreset>("windows");
  const [clientPreset, setClientPreset] = useState<ClientPreset>("claude");
  const [robloxMode, setRobloxMode] = useState<"official" | "npx">("official");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [testingForge, setTestingForge] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);

  const appOrigin =
    typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:3000";
  const robloxBridgeUrl = `${appOrigin}/api/bridge/roblox`;

  const copyText = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(label);
      onNotify(`Copied ${label}.`, "success");
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify("Could not copy automatically.", "error");
    }
  };

  const handleDownloadPlugin = async (
    target: "roblox" | "blender" | "bridge",
    filename: string
  ) => {
    setDownloading(target);
    try {
      const query =
        target === "roblox" ? `?bridgeUrl=${encodeURIComponent(robloxBridgeUrl)}` : "";
      const resp = await fetch(`/api/plugins/${target}/download${query}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      triggerDownload(blob, filename);
      onNotify(`Download started: ${filename}`, "success");
    } catch {
      onNotify(`Could not download ${filename}.`, "error");
    } finally {
      setDownloading(null);
    }
  };

  const handleTestForge = async () => {
    const url = configs.forgegui.endpointUrl.trim();
    if (!url) {
      onNotify("Enter your ForgeGUI MCP https:// endpoint URL first.", "info");
      return;
    }
    setTestingForge(true);
    try {
      const resp = await fetch("/api/mcp/test", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(configs.forgegui.apiKey.trim()
            ? { "x-mcp-key": configs.forgegui.apiKey.trim() }
            : {}),
        },
        body: JSON.stringify({ endpointUrl: url }),
      });
      const json = await resp.json();
      if (!resp.ok || !json.ok) {
        throw new Error(json.error || "Could not connect to MCP endpoint.");
      }
      onUpdateConfig("forgegui", {
        lastStatus: "ok",
        lastMessage: json.message,
        lastCheckedAt: Date.now(),
        toolsCount: json.toolsCount,
      });
      onNotify(json.message, "success");
    } catch (err: any) {
      const message = String(err?.message || "MCP connection failed.");
      onUpdateConfig("forgegui", {
        lastStatus: "error",
        lastMessage: message,
        lastCheckedAt: Date.now(),
      });
      onNotify(message, "error");
    } finally {
      setTestingForge(false);
    }
  };

  const generatedConfigJson = useMemo(() => {
    const servers: Record<string, unknown> = {};

    if (configs.forgegui.enabled) {
      const url = configs.forgegui.endpointUrl.trim() || "https://mcp.forgemcp.ai/YOUR_WORKSPACE";
      const entry: Record<string, unknown> = {
        url,
      };
      if (clientPreset === "vscode") {
        entry.type = "http";
      }
      if (configs.forgegui.apiKey.trim()) {
        entry.headers = { Authorization: "Bearer YOUR_FORGEGUI_API_KEY" };
      }
      servers.ForgeGUI = entry;
    }

    if (configs.roblox.enabled) {
      servers.Roblox_Studio =
        robloxMode === "npx"
          ? {
              command: "npx",
              args: ["-y", "robloxstudio-mcp@latest"],
            }
          : osPreset === "windows"
            ? {
                command: "cmd.exe",
                args: ["/c", "%LOCALAPPDATA%\\Roblox\\mcp.bat"],
              }
            : {
                command: "/Applications/RobloxStudio.app/Contents/MacOS/StudioMCP",
              };
    }

    if (configs.blender.enabled) {
      servers.blender =
        osPreset === "windows"
          ? {
              command: "cmd",
              args: ["/c", "uvx", "blender-mcp"],
              env: {
                BLENDER_HOST: "localhost",
                BLENDER_PORT: "9876",
              },
            }
          : {
              command: "uvx",
              args: ["blender-mcp"],
            };
    }

    const rootKey = clientPreset === "vscode" ? "servers" : "mcpServers";
    return JSON.stringify({ [rootKey]: servers }, null, 2);
  }, [clientPreset, configs, osPreset, robloxMode]);

  const handleDownloadMcpJson = () => {
    const blob = new Blob([generatedConfigJson], { type: "application/json" });
    const filename =
      clientPreset === "claude"
        ? "claude_desktop_config.json"
        : clientPreset === "cursor"
          ? "mcp.json"
          : "vscode-mcp.json";
    triggerDownload(blob, filename);
    onNotify(`Downloaded ${filename}.`, "success");
  };

  const enabledCount = (["forgegui", "roblox", "blender"] as McpServerId[]).filter(
    (id) => configs[id].enabled
  ).length;

  return (
    <div className="h-full overflow-y-auto bg-[#060D1A] px-6 py-8 sm:px-10">
      <div className="mx-auto max-w-5xl sp-fade-up">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 border-b border-[#162848] pb-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight text-white">
              MCP Servers
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14px] text-slate-400">
              Enable and configure <span className="text-slate-200">ForgeGUI MCP</span>,{" "}
              <span className="text-slate-200">Roblox Studio MCP</span>, and{" "}
              <span className="text-slate-200">Blender MCP</span> for SnowPilot and external AI clients (Claude Desktop, Cursor, VS Code).
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-3 text-[12px] text-slate-400 tabular-nums">
              <span className="text-sky-300">{enabledCount} of 3 enabled in chat</span>
              <span aria-hidden="true">·</span>
              <span>
                Roblox bridge:{" "}
                <span className={bridgeStatus.roblox.connected ? "text-emerald-400" : "text-slate-300"}>
                  {bridgeStatus.roblox.connected ? "Online" : "Offline"}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Blender bridge:{" "}
                <span className={bridgeStatus.blender.connected ? "text-emerald-400" : "text-slate-300"}>
                  {bridgeStatus.blender.connected ? "Online" : "Offline"}
                </span>
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenPlugins}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] bg-[#0B162B] px-3.5 py-2 text-[12.5px] font-medium text-slate-200 hover:bg-[#132544] whitespace-nowrap cursor-pointer"
            >
              <Workflow className="h-3.5 w-3.5 text-sky-400" />
              Bridge &amp; Activity Log
            </button>
            <button
              type="button"
              onClick={handleDownloadMcpJson}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-[12.5px] font-medium text-white hover:bg-blue-500 whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Download mcp.json
            </button>
          </div>
        </div>

        {/* Ropilot-style Unified Pairing Strip */}
        <div className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
          {[
            {
              id: "roblox" as McpServerId,
              title: "Roblox Studio MCP",
              meta: `Studio MCP · v${bridgeStatus.roblox.pluginVersion || "4.1"}`,
              status: bridgeStatus.roblox.connected
                ? "Online"
                : configs.roblox.enabled
                  ? "Ready"
                  : "Off",
              active: bridgeStatus.roblox.connected,
              icon: <Gamepad2 className="h-4 w-4 text-blue-400" />,
            },
            {
              id: "blender" as McpServerId,
              title: "Blender MCP",
              meta: "uvx blender-mcp · localhost:9876",
              status: bridgeStatus.blender.connected
                ? "Online"
                : configs.blender.enabled
                  ? "Ready"
                  : "Off",
              active: bridgeStatus.blender.connected,
              icon: <Box className="h-4 w-4 text-sky-300" />,
            },
            {
              id: "forgegui" as McpServerId,
              title: "ForgeGUI MCP",
              meta: "ScreenGui · Icons · ImageLabel",
              status:
                configs.forgegui.lastStatus === "ok"
                  ? "Verified"
                  : configs.forgegui.enabled
                    ? "Ready"
                    : "Off",
              active: configs.forgegui.lastStatus === "ok",
              icon: <Palette className="h-4 w-4 text-sky-400" />,
            },
          ].map((tile) => (
            <div
              key={tile.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-[#192C4E] bg-[#0B162B] px-4 py-3.5"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#081121] border border-[#1B3159]">
                  {tile.icon}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-[13.5px] font-semibold text-white">
                    {tile.title}
                  </div>
                  <div className="truncate font-mono text-[11px] text-slate-400">
                    {tile.meta}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2.5">
                <span
                  className={`text-[11.5px] font-medium ${
                    tile.active
                      ? "text-emerald-400"
                      : configs[tile.id].enabled
                        ? "text-sky-300"
                        : "text-slate-500"
                  }`}
                >
                  {tile.status}
                </span>
                <input
                  type="checkbox"
                  checked={configs[tile.id].enabled}
                  aria-label={`Toggle ${tile.title}`}
                  onChange={(e) => onUpdateConfig(tile.id, { enabled: e.target.checked })}
                  className="h-4 w-4 accent-blue-500 cursor-pointer"
                />
              </div>
            </div>
          ))}
        </div>

        {/* Ropilot-style 4-Step Build → Read → Verify → Sync Pipeline */}
        <div className="mt-4 rounded-xl border border-[#192C4E] bg-[#081121] p-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => {
                onSendToRoblox("tree", {}, "Read Studio Explorer Tree");
                onSendToBlender("scene_tree", {}, "Read Blender Scene Tree");
              }}
              className="flex flex-col items-start rounded-lg border border-[#1A315A] bg-[#0B162B] px-3.5 py-2.5 text-left transition-colors hover:border-blue-500/50 hover:bg-[#10203D] cursor-pointer"
            >
              <span className="font-mono text-[10.5px] text-sky-400">01 · READ</span>
              <span className="mt-0.5 text-[13px] font-semibold text-white">
                Read Place &amp; Scene
              </span>
              <span className="mt-0.5 text-[11.5px] text-slate-400">
                Inspect Explorer &amp; Blender objects
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onPromptInChat(
                  "Inspect my Roblox Studio place and Blender scene, then design a matching low-poly stylized asset and Luau UI HUD ready to import.",
                  "both"
                )
              }
              className="flex flex-col items-start rounded-lg border border-[#1A315A] bg-[#0B162B] px-3.5 py-2.5 text-left transition-colors hover:border-blue-500/50 hover:bg-[#10203D] cursor-pointer"
            >
              <span className="font-mono text-[10.5px] text-sky-400">02 · BUILD</span>
              <span className="mt-0.5 text-[13px] font-semibold text-white">
                Build UI &amp; 3D Assets
              </span>
              <span className="mt-0.5 text-[11.5px] text-slate-400">
                Luau, bpy &amp; ForgeGUI prompts
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSendToRoblox("playtest_check", {}, "Verify Script Syntax")}
              className="flex flex-col items-start rounded-lg border border-[#1A315A] bg-[#0B162B] px-3.5 py-2.5 text-left transition-colors hover:border-blue-500/50 hover:bg-[#10203D] cursor-pointer"
            >
              <span className="font-mono text-[10.5px] text-sky-400">03 · VERIFY</span>
              <span className="mt-0.5 text-[13px] font-semibold text-white">
                Playtest &amp; Check Scripts
              </span>
              <span className="mt-0.5 text-[11.5px] text-slate-400">
                Catch Luau syntax &amp; runtime errors
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onSendToRoblox("check_update", {}, "Sync Live Plugin Update");
                onSendToBlender(
                  "export_roblox_fbx",
                  { filename: "SnowPilot_Asset.fbx" },
                  "Export FBX for Roblox"
                );
              }}
              className="flex flex-col items-start rounded-lg border border-[#1A315A] bg-[#0B162B] px-3.5 py-2.5 text-left transition-colors hover:border-blue-500/50 hover:bg-[#10203D] cursor-pointer"
            >
              <span className="font-mono text-[10.5px] text-sky-400">04 · SYNC</span>
              <span className="mt-0.5 text-[13px] font-semibold text-white">
                Sync &amp; Export FBX
              </span>
              <span className="mt-0.5 text-[11.5px] text-slate-400">
                Push plugin update &amp; export mesh
              </span>
            </button>
          </div>
        </div>

        {/* Claude & Ropilot Quick Connect Panel */}
        <section className="mt-4 rounded-xl border border-[#1E355E] bg-[#0B162B] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[14.5px] font-semibold text-white">
                Quick Connect: Claude &amp; Ropilot-style Roblox MCP
              </h2>
              <p className="mt-0.5 text-[12px] text-slate-400">
                In Roblox Studio: <span className="text-slate-200">Assistant → … → Settings → MCP Servers → Enable Studio as MCP server</span>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg border border-[#1E355E] bg-[#081121] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setRobloxMode("official")}
                  className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                    robloxMode === "official" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  Built-in StudioMCP
                </button>
                <button
                  type="button"
                  onClick={() => setRobloxMode("npx")}
                  className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                    robloxMode === "npx" ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  npx Community MCP
                </button>
              </div>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    "verify prompt",
                    "List the open Roblox Studio windows and check the connection using the Roblox Studio tools."
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1.5 text-[11.5px] font-medium text-sky-300 hover:bg-sky-500/20 cursor-pointer"
              >
                {copiedKey === "verify prompt" ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                Copy Test Prompt
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2.5 md:grid-cols-3">
            <div className="rounded-lg border border-[#192C4E] bg-[#081121] p-3">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-white">Claude Desktop</span>
                <button
                  type="button"
                  onClick={() => copyText("Claude Desktop config", generatedConfigJson)}
                  className="text-sky-300 hover:text-white cursor-pointer"
                >
                  Copy JSON
                </button>
              </div>
              <p className="mt-1 truncate font-mono text-[10.5px] text-slate-400">
                {osPreset === "windows"
                  ? "%APPDATA%\\Claude\\claude_desktop_config.json"
                  : "~/Library/Application Support/Claude/claude_desktop_config.json"}
              </p>
            </div>

            <div className="rounded-lg border border-[#192C4E] bg-[#081121] p-3">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-white">Claude Code CLI</span>
                <button
                  type="button"
                  onClick={() =>
                    copyText(
                      "Claude Code Studio command",
                      robloxMode === "npx"
                        ? "claude mcp add roblox-studio -- npx -y robloxstudio-mcp@latest"
                        : osPreset === "windows"
                          ? "claude mcp add Roblox_Studio -- cmd.exe /c %LOCALAPPDATA%\\Roblox\\mcp.bat"
                          : "claude mcp add Roblox_Studio -- /Applications/RobloxStudio.app/Contents/MacOS/StudioMCP"
                    )
                  }
                  className="text-sky-300 hover:text-white cursor-pointer"
                >
                  Copy CLI
                </button>
              </div>
              <p className="mt-1 truncate font-mono text-[10.5px] text-slate-400">
                {robloxMode === "npx"
                  ? "claude mcp add roblox-studio -- npx -y robloxstudio-mcp@latest"
                  : "claude mcp add Roblox_Studio -- StudioMCP"}
              </p>
            </div>

            <div className="rounded-lg border border-[#192C4E] bg-[#081121] p-3">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-semibold text-white">Cursor / VS Code</span>
                <button
                  type="button"
                  onClick={() => handleDownloadMcpJson()}
                  className="text-sky-300 hover:text-white cursor-pointer"
                >
                  Download
                </button>
              </div>
              <p className="mt-1 truncate font-mono text-[10.5px] text-slate-400">
                {clientPreset === "vscode" ? ".vscode/mcp.json" : ".cursor/mcp.json"}
              </p>
            </div>
          </div>
        </section>

        {/* 3 MCP Server Cards */}
        <div className="mt-5 space-y-5">
          {/* 1. ForgeGUI MCP */}
          <section className="rounded-2xl border border-[#192C4E] bg-[#0B162B] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
                  <Palette className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-[17px] font-semibold text-white">ForgeGUI MCP</h2>
                    <span
                      className={`text-[12px] font-medium ${
                        configs.forgegui.enabled ? "text-emerald-400" : "text-slate-500"
                      }`}
                    >
                      {configs.forgegui.enabled ? "Enabled" : "Disabled"}
                    </span>
                  </div>
                  <p className="mt-1 max-w-2xl text-[13px] text-slate-400">
                    Generates Roblox UI layouts, HUDs, shop menus, icons, and thumbnails and imports them directly as <code className="font-mono text-[12px] text-sky-300">ImageLabel</code> assets through the ForgeGUI Roblox plugin and MCP server.
                  </p>
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-slate-200 select-none">
                <input
                  type="checkbox"
                  checked={configs.forgegui.enabled}
                  onChange={(e) => onUpdateConfig("forgegui", { enabled: e.target.checked })}
                  className="h-4 w-4 accent-blue-500"
                />
                Use in SnowPilot
              </label>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-slate-400">
                  ForgeGUI / ForgeMCP Endpoint URL (optional, https://)
                </label>
                <input
                  type="url"
                  value={configs.forgegui.endpointUrl}
                  onChange={(e) => onUpdateConfig("forgegui", { endpointUrl: e.target.value })}
                  placeholder="https://mcp.forgemcp.ai/your-workspace"
                  className="w-full rounded-lg border border-[#1E355E] bg-[#081121] px-3 py-2 font-mono text-[12px] text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-medium text-slate-400">
                  API Key / Bearer Token (optional)
                </label>
                <input
                  type="password"
                  value={configs.forgegui.apiKey}
                  onChange={(e) => onUpdateConfig("forgegui", { apiKey: e.target.value })}
                  placeholder="Session-only unless remembered"
                  className="w-full rounded-lg border border-[#1E355E] bg-[#081121] px-3 py-2 font-mono text-[12px] text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-slate-400">
                <input
                  type="checkbox"
                  checked={configs.forgegui.rememberKey}
                  onChange={(e) => onUpdateConfig("forgegui", { rememberKey: e.target.checked })}
                  className="h-3.5 w-3.5 accent-blue-500"
                />
                Remember API key in this browser
              </label>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={testingForge}
                  onClick={handleTestForge}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] bg-[#0D1A33] px-3 py-1.5 text-[12px] font-medium text-sky-300 hover:bg-[#132544] disabled:opacity-60 cursor-pointer"
                >
                  {testingForge ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  Test Endpoint
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onPromptInChat(
                      "Design a modern Roblox ScreenGui shop menu using clean UICorner, UIStroke, UIListLayout, and ImageLabel slots ready for ForgeGUI artwork.",
                      "roblox"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-blue-500 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Build GUI in Chat
                </button>
                <a
                  href="https://forgegui.com"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[12px] text-slate-400 hover:text-sky-300 px-2"
                >
                  forgegui.com
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            {configs.forgegui.lastMessage && (
              <p
                className={`mt-2.5 text-[12px] ${
                  configs.forgegui.lastStatus === "ok" ? "text-emerald-400" : "text-red-300"
                }`}
              >
                {configs.forgegui.lastMessage}
              </p>
            )}

            <div className="mt-4 border-t border-[#162848] pt-3.5 text-[12px] text-slate-400">
              <span className="font-medium text-slate-300">Tools:</span>{" "}
              <span className="font-mono text-sky-300/90">
                generate_ui · generate_icon · import_imagelabel · build_shop_gui · build_hud
              </span>
            </div>
          </section>

          {/* 2. Roblox Studio MCP + SnowPilot Plugin v4.1 */}
          <section className="rounded-2xl border border-[#192C4E] bg-[#0B162B] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400">
                  <Gamepad2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-[17px] font-semibold text-white">Roblox Studio MCP</h2>
                    <span
                      className={`text-[12px] font-medium ${
                        configs.roblox.enabled ? "text-emerald-400" : "text-slate-500"
                      }`}
                    >
                      {configs.roblox.enabled ? "Enabled" : "Disabled"}
                    </span>
                    {bridgeStatus.roblox.connected && (
                      <span className="inline-flex items-center gap-1 text-[12px] text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Studio v{bridgeStatus.roblox.pluginVersion || "4.1"} Live
                      </span>
                    )}
                  </div>
                  <p className="mt-1 max-w-2xl text-[13px] text-slate-400">
                    Connect via Roblox&apos;s official built-in Studio MCP server (<span className="text-slate-200">Assistant → … → Manage MCP Servers → Enable Studio as MCP server</span>) and SnowPilot&apos;s auto-updating <code className="font-mono text-[12px] text-sky-300">SnowPilotPlugin.lua v4.1</code>.
                  </p>
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-slate-200 select-none">
                <input
                  type="checkbox"
                  checked={configs.roblox.enabled}
                  onChange={(e) => onUpdateConfig("roblox", { enabled: e.target.checked })}
                  className="h-4 w-4 accent-blue-500"
                />
                Use in SnowPilot
              </label>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl bg-[#081121] p-3.5">
                <div className="flex items-center justify-between text-[11.5px] text-slate-400">
                  <span>Windows Studio MCP Command</span>
                  <button
                    type="button"
                    onClick={() => copyText("Windows command", "cmd.exe /c %LOCALAPPDATA%\\Roblox\\mcp.bat")}
                    className="inline-flex items-center gap-1 text-sky-300 hover:text-white cursor-pointer"
                  >
                    {copiedKey === "Windows command" ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    Copy
                  </button>
                </div>
                <code className="mt-1.5 block truncate font-mono text-[11.5px] text-sky-300">
                  cmd.exe /c %LOCALAPPDATA%\Roblox\mcp.bat
                </code>
              </div>

              <div className="rounded-xl bg-[#081121] p-3.5">
                <div className="flex items-center justify-between text-[11.5px] text-slate-400">
                  <span>SnowPilot Live Bridge URL</span>
                  <button
                    type="button"
                    onClick={() => copyText("Roblox Bridge URL", robloxBridgeUrl)}
                    className="inline-flex items-center gap-1 text-sky-300 hover:text-white cursor-pointer"
                  >
                    {copiedKey === "Roblox Bridge URL" ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    Copy
                  </button>
                </div>
                <code className="mt-1.5 block truncate font-mono text-[11.5px] text-sky-300">
                  {robloxBridgeUrl}
                </code>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={downloading === "roblox"}
                onClick={() => handleDownloadPlugin("roblox", "SnowPilotPlugin.lua")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                {downloading === "roblox" ? "Downloading..." : "Download Plugin (v4.1)"}
              </button>
              <button
                type="button"
                onClick={() => onSendToRoblox("check_update", {}, "Push Live Plugin Update")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-[12px] font-medium text-sky-300 hover:bg-sky-500/20 cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Push Update
              </button>
              <button
                type="button"
                onClick={() => onSendToRoblox("tree", {}, "List Studio Explorer")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3 py-1.5 text-[12px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
              >
                <FolderTree className="h-3.5 w-3.5 text-sky-400" />
                Read Explorer
              </button>
              <button
                type="button"
                onClick={() => onSendToRoblox("playtest_check", {}, "Check Script Syntax")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3 py-1.5 text-[12px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                Check Scripts
              </button>
              <button
                type="button"
                onClick={() =>
                  onSendToRoblox(
                    "run_luau",
                    { source: ROBLOX_PRESET_SCRIPT, label: "Spawn Pine Tree" },
                    "Spawn Stylized Pine Tree"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3 py-1.5 text-[12px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
              >
                <Play className="h-3.5 w-3.5 text-sky-400" />
                Spawn Test Tree
              </button>
            </div>

            <div className="mt-4 border-t border-[#162848] pt-3.5 text-[12px] text-slate-400">
              <span className="font-medium text-slate-300">Tools:</span>{" "}
              <span className="font-mono text-sky-300/90">
                tree · selection · read · write · delete · create_ui · playtest_check · run_luau · check_update
              </span>
            </div>
          </section>

          {/* 3. Blender MCP */}
          <section className="rounded-2xl border border-[#192C4E] bg-[#0B162B] p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/15 text-sky-300">
                  <Box className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-[17px] font-semibold text-white">Blender MCP</h2>
                    <span
                      className={`text-[12px] font-medium ${
                        configs.blender.enabled ? "text-emerald-400" : "text-slate-500"
                      }`}
                    >
                      {configs.blender.enabled ? "Enabled" : "Disabled"}
                    </span>
                  </div>
                  <p className="mt-1 max-w-2xl text-[13px] text-slate-400">
                    Connect Blender 3.6+/4.x using <code className="font-mono text-[12px] text-sky-300">mcp-for-blender</code> (<code className="font-mono text-[12px] text-slate-300">uvx blender-mcp</code> on <code className="font-mono text-[12px] text-slate-300">localhost:9876</code>) or SnowPilot&apos;s N-panel add-on for direct Python modeling and Roblox FBX export.
                  </p>
                </div>
              </div>

              <label className="inline-flex cursor-pointer items-center gap-2 text-[12.5px] font-medium text-slate-200 select-none">
                <input
                  type="checkbox"
                  checked={configs.blender.enabled}
                  onChange={(e) => onUpdateConfig("blender", { enabled: e.target.checked })}
                  className="h-4 w-4 accent-blue-500"
                />
                Use in SnowPilot
              </label>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="rounded-xl bg-[#081121] p-3.5">
                <div className="flex items-center justify-between text-[11.5px] text-slate-400">
                  <span>Install Add-on via uvx</span>
                  <button
                    type="button"
                    onClick={() => copyText("Blender install command", "uvx mcp-for-blender install-addon")}
                    className="inline-flex items-center gap-1 text-sky-300 hover:text-white cursor-pointer"
                  >
                    {copiedKey === "Blender install command" ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    Copy
                  </button>
                </div>
                <code className="mt-1.5 block truncate font-mono text-[11.5px] text-sky-300">
                  uvx mcp-for-blender install-addon
                </code>
              </div>

              <div className="rounded-xl bg-[#081121] p-3.5">
                <div className="flex items-center justify-between text-[11.5px] text-slate-400">
                  <span>Claude Code One-Liner</span>
                  <button
                    type="button"
                    onClick={() => copyText("Claude Code command", "claude mcp add blender uvx blender-mcp")}
                    className="inline-flex items-center gap-1 text-sky-300 hover:text-white cursor-pointer"
                  >
                    {copiedKey === "Claude Code command" ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    Copy
                  </button>
                </div>
                <code className="mt-1.5 block truncate font-mono text-[11.5px] text-sky-300">
                  claude mcp add blender uvx blender-mcp
                </code>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={downloading === "blender"}
                onClick={() => handleDownloadPlugin("blender", "snowpilot_blender_addon.py")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-blue-500 disabled:opacity-60 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                {downloading === "blender" ? "Downloading..." : "Download Blender Add-on (.py)"}
              </button>
              <button
                type="button"
                onClick={() => onSendToBlender("scene_tree", {}, "Inspect Blender Scene")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3 py-1.5 text-[12px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
              >
                <FolderTree className="h-3.5 w-3.5 text-sky-400" />
                Inspect Scene
              </button>
              <button
                type="button"
                onClick={() =>
                  onSendToBlender(
                    "export_roblox_fbx",
                    { filename: "SnowPilot_Asset.fbx" },
                    "Export FBX for Roblox"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3 py-1.5 text-[12px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
              >
                <Terminal className="h-3.5 w-3.5 text-emerald-400" />
                Export Roblox FBX
              </button>
              <button
                type="button"
                onClick={() =>
                  onPromptInChat(
                    "Write a Blender Python (bpy) script to model a low-poly stylized crystal sword with clean naming, applied scale, and ready to export as FBX for Roblox Studio.",
                    "blender"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-3 py-1.5 text-[12px] font-medium text-sky-300 hover:bg-sky-500/20 cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Model in Chat
              </button>
            </div>

            <div className="mt-4 border-t border-[#162848] pt-3.5 text-[12px] text-slate-400">
              <span className="font-medium text-slate-300">Tools:</span>{" "}
              <span className="font-mono text-sky-300/90">
                get_scene_info · execute_blender_code · look · search_assets · import_asset · generate_3d
              </span>
            </div>
          </section>
        </div>

        {/* Merged MCP JSON Config Generator */}
        <section className="mt-6 rounded-2xl border border-[#192C4E] bg-[#0B162B] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[16px] font-semibold text-white">
                Combined MCP Client Config
              </h2>
              <p className="mt-0.5 text-[12.5px] text-slate-400">
                Automatically includes every enabled MCP server above. Paste into Claude Desktop, Cursor, or VS Code.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg border border-[#1E355E] bg-[#081121] p-0.5 text-[11.5px]">
                {(["windows", "unix"] as OsPreset[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setOsPreset(p)}
                    className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                      osPreset === p ? "bg-blue-600 text-white" : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {p === "windows" ? "Windows" : "macOS / Linux"}
                  </button>
                ))}
              </div>

              <select
                value={clientPreset}
                onChange={(e) => setClientPreset(e.target.value as ClientPreset)}
                className="rounded-lg border border-[#1E355E] bg-[#081121] px-2.5 py-1.5 text-[12px] text-slate-100 focus:border-blue-500 focus:outline-none"
              >
                <option value="claude">Claude Desktop</option>
                <option value="cursor">Cursor</option>
                <option value="vscode">VS Code</option>
              </select>

              <button
                type="button"
                onClick={() => copyText("MCP JSON", generatedConfigJson)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3 py-1.5 text-[12px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
              >
                {copiedKey === "MCP JSON" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                Copy JSON
              </button>
              <button
                type="button"
                onClick={handleDownloadMcpJson}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-[12px] font-medium text-white hover:bg-blue-500 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            </div>
          </div>

          <pre className="mt-4 max-h-[300px] overflow-auto rounded-xl border border-[#1E355E] bg-[#060D1A] p-4 font-mono text-[12px] leading-relaxed text-sky-200">
            <code>{generatedConfigJson}</code>
          </pre>
        </section>
      </div>
    </div>
  );
};
