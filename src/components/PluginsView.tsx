import React, { useEffect, useState } from "react";
import {
  Box,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FolderTree,
  Gamepad2,
  Play,
  RefreshCw,
  Terminal,
  Upload,
} from "lucide-react";
import type { BridgeStatus } from "../types.ts";
import { BLENDER_PRESET_SCRIPT, ROBLOX_PRESET_SCRIPT } from "../data/providers.ts";

interface PluginsViewProps {
  bridgeStatus: BridgeStatus;
  onRefreshStatus: () => void;
  onSendToRoblox: (tool: string, payload: Record<string, unknown>, label: string) => void;
  onSendToBlender: (tool: string, payload: Record<string, unknown>, label: string) => void;
  onNotify: (message: string, type?: "info" | "success" | "error") => void;
}

export const PluginsView: React.FC<PluginsViewProps> = ({
  bridgeStatus,
  onRefreshStatus,
  onSendToRoblox,
  onSendToBlender,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<"roblox" | "blender" | "bridge">("roblox");
  const [sources, setSources] = useState<Record<string, string>>({});
  const [showCode, setShowCode] = useState(false);
  const [copied, setCopied] = useState(false);

  const rawOrigin =
    typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:34872";
  const isDevPreview = rawOrigin.includes("://ais-dev-");
  const publicOrigin = isDevPreview ? rawOrigin.replace("://ais-dev-", "://ais-pre-") : rawOrigin;
  const robloxBridgeUrl =
    publicOrigin.includes(":34872") ? publicOrigin : `${publicOrigin}/api/bridge/roblox`;
  const [bootstrapCode, setBootstrapCode] = useState("");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    const query =
      activeTab === "roblox" ? `?bridgeUrl=${encodeURIComponent(robloxBridgeUrl)}` : "";
    fetch(`/api/plugins/${activeTab}/source${query}`)
      .then((r) => (r.ok ? r.text() : ""))
      .then((txt) => setSources((prev) => ({ ...prev, [activeTab]: txt })))
      .catch(() => {});

    if (activeTab === "roblox") {
      fetch(`/api/plugins/roblox/bootstrap?bridgeUrl=${encodeURIComponent(robloxBridgeUrl)}`)
        .then((r) => (r.ok ? r.text() : ""))
        .then((txt) => setBootstrapCode(txt))
        .catch(() => {});
    }
  }, [activeTab, robloxBridgeUrl]);

  const copyQuick = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify(`Copied ${label}.`, "success");
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      onNotify(`Could not copy ${label} automatically.`, "error");
    }
  };

  const [downloading, setDownloading] = useState<string | null>(null);

  const handleCopy = async () => {
    const src = sources[activeTab];
    if (!src) return;
    try {
      await navigator.clipboard.writeText(src);
      setCopied(true);
      onNotify("Plugin source copied to clipboard.", "success");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify("Could not copy automatically. Open View Source and copy it manually.", "error");
    }
  };

  const handleDownload = async (target: "roblox" | "blender" | "bridge", filename: string) => {
    setDownloading(target);
    try {
      const query =
        target === "roblox" ? `?bridgeUrl=${encodeURIComponent(robloxBridgeUrl)}` : "";
      const resp = await fetch(`/api/plugins/${target}/download${query}`);
      if (!resp.ok) throw new Error(`Download failed (${resp.status})`);
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      onNotify(`Download started: ${filename}. If blocked inside the preview, open SnowPilot in its own tab or click Copy Code.`, "success");
    } catch {
      onNotify(`Could not download ${filename}. Try opening SnowPilot in a new tab or use Copy Code.`, "error");
    } finally {
      setDownloading(null);
    }
  };

  const bridgeBaseUrl =
    typeof window !== "undefined" ? `${window.location.origin}/api/bridge` : "http://127.0.0.1:34872";

  return (
    <div className="h-full overflow-y-auto bg-[#060D1A] px-6 py-8 sm:px-10">
      <div className="mx-auto max-w-5xl sp-fade-up">
        <div className="flex flex-col justify-between gap-4 border-b border-[#162848] pb-6 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight text-white">
              Plugins &amp; Live Bridges
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14px] text-slate-400">
              Install the SnowPilot plugins inside Roblox Studio and Blender to push AI-generated Luau scripts, 3D models, and FBX exports directly into your open projects.
            </p>
          </div>
          <button
            type="button"
            onClick={onRefreshStatus}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] bg-[#0B162B] px-3.5 py-2 text-[12.5px] font-medium text-slate-200 hover:bg-[#132544] whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Status
          </button>
        </div>

        {/* Live Bridge Summary Strip */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex items-center justify-between rounded-2xl border border-[#192C4E] bg-[#0B162B] p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 text-blue-400">
                <Gamepad2 className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[14px] font-semibold text-white">Roblox Studio Plugin</div>
                <div className="text-[12px] text-slate-400">
                  {bridgeStatus.roblox.connected
                    ? bridgeStatus.roblox.updateAvailable
                      ? `Connected · Update ready (v${bridgeStatus.roblox.latestVersion || "latest"})`
                      : `Connected${bridgeStatus.roblox.pluginVersion ? ` · v${bridgeStatus.roblox.pluginVersion} (Up to date)` : " and polling"}`
                    : `${bridgeStatus.roblox.queuedCount} queued · Waiting for Studio`}
                </div>
              </div>
            </div>
            <span
              className={`text-[12px] font-medium ${
                bridgeStatus.roblox.connected ? "text-emerald-400" : "text-slate-500"
              }`}
            >
              {bridgeStatus.roblox.connected ? "Online" : "Offline"}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-2xl border border-[#192C4E] bg-[#0B162B] p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600/20 text-sky-400">
                <Box className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[14px] font-semibold text-white">Blender 3D Add-on</div>
                <div className="text-[12px] text-slate-400">
                  {bridgeStatus.blender.connected
                    ? "Connected and polling"
                    : `${bridgeStatus.blender.queuedCount} queued · Waiting for Blender`}
                </div>
              </div>
            </div>
            <span
              className={`text-[12px] font-medium ${
                bridgeStatus.blender.connected ? "text-emerald-400" : "text-slate-500"
              }`}
            >
              {bridgeStatus.blender.connected ? "Online" : "Offline"}
            </span>
          </div>
        </div>

        {/* Interactive Plugin Tabs */}
        <div className="mt-6 flex items-center gap-1 rounded-xl border border-[#192C4E] bg-[#0A1426] p-1 w-fit">
          {[
            { id: "roblox" as const, label: "Roblox Studio (.lua)", icon: <Gamepad2 className="h-3.5 w-3.5" /> },
            { id: "blender" as const, label: "Blender Add-on (.py)", icon: <Box className="h-3.5 w-3.5" /> },
            { id: "bridge" as const, label: "Local Bridge (.js)", icon: <Terminal className="h-3.5 w-3.5" /> },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setShowCode(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[12.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab.id
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:bg-[#12223E] hover:text-white"
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        {/* Active Plugin Detail Panel */}
        <div className="mt-4 rounded-2xl border border-[#192C4E] bg-[#0B162B] p-6">
          {activeTab === "roblox" && (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-[18px] font-semibold text-white">
                    SnowPilot Studio Plugin (v4.2 · Paste Link &amp; Done)
                  </h2>
                  <p className="mt-1 max-w-2xl text-[13.5px] text-slate-400">
                    One-time setup with zero AppData folders required. Paste the tiny auto-updating loader into a Script in Studio, click <span className="text-slate-200">Save as Local Plugin</span>, then paste your SnowPilot link and press <span className="text-slate-200">Enter</span>.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={downloading === "roblox"}
                    onClick={() => handleDownload("roblox", "SnowPilotPlugin.lua")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3.5 py-2 text-[13px] font-medium text-slate-200 hover:bg-[#132544] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    {downloading === "roblox" ? "Downloading..." : "Download .lua"}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3.5 py-2 text-[13px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
                  >
                    {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                    {copied ? "Copied" : "Copy Full Code"}
                  </button>
                </div>
              </div>

              {isDevPreview && (
                <div className="mt-4 rounded-xl border border-amber-500/35 bg-amber-950/30 px-4 py-3 text-[12.5px] text-amber-100">
                  <span className="font-semibold text-amber-300">Important:</span> Roblox Studio cannot reach your private preview link (<span className="font-mono">ais-dev-...</span>) because it requires Google login. Click <span className="font-semibold">Publish</span> in AI Studio first, then paste the public <span className="font-mono text-amber-300">ais-pre-...</span> link below into Studio.
                </div>
              )}

              {/* Primary Paste-Link-and-Done Card */}
              <div className="mt-5 rounded-xl border border-blue-500/35 bg-[#081121] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[12.5px] font-semibold text-sky-300">
                      1. Your SnowPilot Studio Link (paste this inside the plugin)
                    </div>
                    <p className="mt-0.5 text-[11.5px] text-slate-400">
                      Works with any base URL — the plugin automatically adds <span className="font-mono text-slate-300">/api/bridge/roblox</span>.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyQuick("bridgeLink", robloxBridgeUrl, "SnowPilot Studio link")}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-[12.5px] font-medium text-white hover:bg-blue-500 cursor-pointer"
                  >
                    {copiedKey === "bridgeLink" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedKey === "bridgeLink" ? "Copied Link" : "Copy Link"}
                  </button>
                </div>
                <div className="rounded-lg border border-[#192C4E] bg-[#060D1A] px-3 py-2 font-mono text-[12px] text-sky-200 break-all">
                  {robloxBridgeUrl}
                </div>

                <div className="border-t border-[#162848] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[12.5px] font-semibold text-white">
                        2. One-Time Plugin Install (no folder digging!)
                      </div>
                      <p className="mt-0.5 text-[11.5px] text-slate-400">
                        Insert a <span className="text-slate-200">Script</span> in Studio → paste this loader → right-click Script → <span className="text-sky-300 font-medium">Save as Local Plugin…</span> → delete the Script. It auto-updates forever!
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={!bootstrapCode}
                      onClick={() => copyQuick("loader", bootstrapCode, "Live Plugin Loader")}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3.5 py-2 text-[12.5px] font-medium text-sky-300 hover:bg-sky-500/20 disabled:opacity-50 cursor-pointer"
                    >
                      {copiedKey === "loader" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey === "loader" ? "Copied Loader" : "Copy Live Loader"}
                    </button>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-xl bg-[#081121] p-3.5">
                  <div className="text-[11.5px] font-semibold text-sky-400">Step 1</div>
                  <div className="mt-1 text-[13px] font-medium text-white">Save as Local Plugin</div>
                  <p className="mt-1 text-[11.5px] text-slate-400">
                    Paste the Live Loader (or downloaded .lua) in a Studio Script, right-click → Save as Local Plugin.
                  </p>
                </div>
                <div className="rounded-xl bg-[#081121] p-3.5">
                  <div className="text-[11.5px] font-semibold text-sky-400">Step 2</div>
                  <div className="mt-1 text-[13px] font-medium text-white">Allow HTTP Requests</div>
                  <p className="mt-1 text-[11.5px] text-slate-400">
                    Game Settings → Security → turn Allow HTTP Requests ON (publish your place first if greyed out).
                  </p>
                </div>
                <div className="rounded-xl bg-[#081121] p-3.5">
                  <div className="text-[11.5px] font-semibold text-sky-400">Step 3</div>
                  <div className="mt-1 text-[13px] font-medium text-white">Paste Link &amp; Enter</div>
                  <p className="mt-1 text-[11.5px] text-slate-400">
                    Click <span className="text-slate-200">SnowPilot</span> in Plugins tab, paste your copied <span className="font-mono text-sky-300">ais-pre-...</span> link, and press Enter.
                  </p>
                </div>
              </div>

              {bridgeStatus.robloxContext && (
                <div className="mt-5 rounded-xl border border-[#1E355E] bg-[#081121] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[13px] font-semibold text-white">
                      Synced Place: {bridgeStatus.robloxContext.placeName}
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11.5px] text-slate-400 tabular-nums">
                      <span>{bridgeStatus.robloxContext.scriptCount} scripts</span>
                      <span>{bridgeStatus.robloxContext.workspaceCount} objects</span>
                      <span
                        className={
                          bridgeStatus.robloxContext.errorCount > 0
                            ? "text-red-400"
                            : "text-emerald-400"
                        }
                      >
                        {bridgeStatus.robloxContext.errorCount} errors
                      </span>
                    </div>
                  </div>
                  {bridgeStatus.robloxContext.selection.length > 0 && (
                    <div className="mt-2 text-[12px] text-sky-300 truncate">
                      Selected: {bridgeStatus.robloxContext.selection.join(", ")}
                    </div>
                  )}
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#162848] pt-4">
                <span className="mr-1 text-[12px] text-slate-400">Quick actions:</span>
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
                  onClick={() => onSendToRoblox("selection", {}, "Read Studio Selection")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3 py-1.5 text-[12px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
                >
                  <Gamepad2 className="h-3.5 w-3.5 text-blue-400" />
                  Read Selection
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
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600/20 border border-blue-500/35 px-3 py-1.5 text-[12px] font-medium text-sky-300 hover:bg-blue-600/30 cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  Spawn Pine Tree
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
                  onClick={() => setShowCode((s) => !s)}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium text-slate-400 hover:text-white cursor-pointer"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  {showCode ? "Hide Source" : "View Source"}
                </button>
              </div>
            </div>
          )}

          {activeTab === "blender" && (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-[18px] font-semibold text-white">
                    snowpilot_blender_addon.py for Blender 3.6+ &amp; 4.x
                  </h2>
                  <p className="mt-1 max-w-2xl text-[13.5px] text-slate-400">
                    Adds a SnowPilot tab right inside Blender&apos;s 3D Viewport sidebar (N-Panel). Run AI-generated Python modeling scripts with Undo support and export FBX/GLB scaled cleanly for Roblox Studio.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={downloading === "blender"}
                    onClick={() => handleDownload("blender", "snowpilot_blender_addon.py")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-medium text-white hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    {downloading === "blender" ? "Downloading..." : "Download Add-on"}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3.5 py-2 text-[13px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
                  >
                    {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                    {copied ? "Copied" : "Copy Code"}
                  </button>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
                <div className="rounded-xl bg-[#081121] p-4">
                  <div className="text-[12px] font-semibold text-sky-400">Step 1</div>
                  <div className="mt-1 text-[13.5px] font-medium text-white">Install Add-on</div>
                  <p className="mt-1 text-[12px] text-slate-400">
                    Edit → Preferences → Add-ons → Install… and pick the .py file.
                  </p>
                </div>
                <div className="rounded-xl bg-[#081121] p-4">
                  <div className="text-[12px] font-semibold text-sky-400">Step 2</div>
                  <div className="mt-1 text-[13.5px] font-medium text-white">Open SnowPilot N-Panel</div>
                  <p className="mt-1 text-[12px] text-slate-400">
                    Press <span className="font-mono text-slate-200">N</span> in the 3D Viewport and click the SnowPilot tab.
                  </p>
                </div>
                <div className="rounded-xl bg-[#081121] p-4">
                  <div className="text-[12px] font-semibold text-sky-400">Step 3</div>
                  <div className="mt-1 text-[13.5px] font-medium text-white">Paste Bridge URL</div>
                  <p className="mt-1 font-mono text-[11px] text-slate-400 break-all">
                    {bridgeBaseUrl}/blender
                  </p>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-[#162848] pt-4">
                <span className="mr-1 text-[12px] text-slate-400">Quick tests:</span>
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
                      "run_python",
                      { source: BLENDER_PRESET_SCRIPT, label: "Spawn Stylized Tree" },
                      "Spawn Pine Tree in Blender"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600/20 border border-blue-500/35 px-3 py-1.5 text-[12px] font-medium text-sky-300 hover:bg-blue-600/30 cursor-pointer"
                >
                  <Box className="h-3.5 w-3.5" />
                  Create Tree in Blender
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onSendToBlender(
                      "export_roblox_fbx",
                      { filename: "SnowPilot_Prop.fbx" },
                      "Export FBX for Roblox"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3 py-1.5 text-[12px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 text-emerald-400" />
                  Export Roblox FBX
                </button>
                <button
                  type="button"
                  onClick={() => setShowCode((s) => !s)}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium text-slate-400 hover:text-white cursor-pointer"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  {showCode ? "Hide Source" : "View Source"}
                </button>
              </div>
            </div>
          )}

          {activeTab === "bridge" && (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h2 className="text-[18px] font-semibold text-white">
                    snowpilot-bridge.js (Optional Local Relay)
                  </h2>
                  <p className="mt-1 max-w-2xl text-[13.5px] text-slate-400">
                    Run this lightweight Node.js companion script on your PC to keep Roblox Studio (port 34872) and Blender (port 34873) connected seamlessly to this hosted SnowPilot workspace.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={downloading === "bridge"}
                    onClick={() => handleDownload("bridge", "snowpilot-bridge.js")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-medium text-white hover:bg-blue-500 disabled:opacity-60 whitespace-nowrap cursor-pointer"
                  >
                    <Download className="h-4 w-4" />
                    {downloading === "bridge" ? "Downloading..." : "Download Bridge"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCode((s) => !s)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] px-3.5 py-2 text-[13px] font-medium text-slate-200 hover:bg-[#132544] cursor-pointer"
                  >
                    <Code2 className="h-4 w-4" />
                    {showCode ? "Hide Source" : "View Source"}
                  </button>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-[#1E355E] bg-[#071020] p-4 font-mono text-[12.5px] text-sky-300">
                node snowpilot-bridge.js {typeof window !== "undefined" ? window.location.origin : "https://your-snowpilot-app.com"}
              </div>
              <p className="mt-3 text-[12.5px] text-slate-400">
                Requires Node.js installed on your computer. No extra npm packages needed.
              </p>
            </div>
          )}

          {showCode && (
            <pre className="mt-4 max-h-[380px] overflow-auto rounded-xl border border-[#1E355E] bg-[#071020] p-4 font-mono text-[12px] leading-relaxed text-slate-200">
              <code>{sources[activeTab] || "Loading source..."}</code>
            </pre>
          )}
        </div>

        {/* Recent Bridge Activity */}
        <div className="mt-6 rounded-2xl border border-[#192C4E] bg-[#0B162B] p-5">
          <div className="flex items-center justify-between">
            <h3 className="text-[14.5px] font-semibold text-white">Recent Bridge Queue</h3>
            <span className="font-mono text-[12px] text-slate-400 tabular-nums">
              {bridgeStatus.history.length} commands
            </span>
          </div>
          {bridgeStatus.history.length === 0 ? (
            <p className="mt-3 text-[13px] text-slate-400">
              No commands sent yet. Click &quot;Send to Studio&quot; or &quot;Send to Blender&quot; on any AI script, or run a quick test above.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#162848]">
              {bridgeStatus.history.slice(0, 8).map((entry) => (
                <div key={`${entry.bridge}-${entry.id}`} className="flex items-center justify-between gap-3 py-2.5 text-[12.5px]">
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span className="font-mono text-[11px] uppercase text-sky-400">
                      {entry.bridge}
                    </span>
                    <span className="truncate font-medium text-slate-200">{entry.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[12px]">
                    {entry.status === "ok" ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Done
                      </span>
                    ) : entry.status === "error" ? (
                      <span className="text-red-400">Error</span>
                    ) : (
                      <span className="text-amber-400">Queued</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
