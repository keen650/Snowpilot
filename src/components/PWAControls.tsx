import React, { useState } from "react";
import {
  Box,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Gamepad2,
  Monitor,
  Terminal,
  WifiOff,
} from "lucide-react";
import { useOnlineStatus, usePWAInstall } from "../hooks/usePWA.ts";

interface SettingsDesktopAppCardProps {
  onNotify: (message: string, type?: "info" | "success" | "error") => void;
}

function triggerBlobDownload(blob: Blob, filename: string) {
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

export const SettingsDesktopAppCard: React.FC<SettingsDesktopAppCardProps> = ({ onNotify }) => {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [downloading, setDownloading] = useState<string | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const appOrigin =
    typeof window !== "undefined" ? window.location.origin : "https://your-snowpilot-app.com";
  const robloxPath = "%LOCALAPPDATA%\\Roblox\\Plugins\\";

  const handleInstall = async () => {
    const result = await install();
    if (result === "accepted") {
      onNotify("SnowPilot installed as a desktop app window.", "success");
    } else if (result === "dismissed") {
      onNotify("Installation canceled. You can install anytime from Settings.", "info");
    } else {
      if (isInIframe && appOrigin.startsWith("http")) {
        try {
          await navigator.clipboard.writeText(appOrigin);
          setCopiedPath("App URL");
          setTimeout(() => setCopiedPath(null), 2200);
          onNotify(
            "Copied SnowPilot's link. Paste it into a new Chrome or Edge tab (not aistudio.google.com) to install.",
            "info"
          );
          return;
        } catch {
          // fall through to standard guidance
        }
      }
      if (isInIframe) {
        onNotify(
          "Open SnowPilot directly in Chrome or Edge and click the Install app icon in the address bar.",
          "info"
        );
      } else {
        onNotify(
          "Refresh once, then click the Install icon in the address bar — or open Chrome menu (⋮) → Cast, save, and share → Install page as app…",
          "info"
        );
      }
    }
  };

  const handleDownloadShortcut = () => {
    const content = `[InternetShortcut]\r\nURL=${appOrigin}/\r\n`;
    const blob = new Blob([content], { type: "application/octet-stream" });
    triggerBlobDownload(blob, "SnowPilot.url");
    onNotify(
      "Downloaded SnowPilot.url. Put it on your Windows Desktop and double-click to open SnowPilot.",
      "success"
    );
  };

  const handleDownloadPlugin = async (
    target: "roblox" | "blender" | "bridge",
    filename: string
  ) => {
    setDownloading(target);
    try {
      const query =
        target === "roblox"
          ? `?bridgeUrl=${encodeURIComponent(`${appOrigin}/api/bridge/roblox`)}`
          : "";
      const resp = await fetch(`/api/plugins/${target}/download${query}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const blob = await resp.blob();
      triggerBlobDownload(blob, filename);
      onNotify(`Download started: ${filename}`, "success");
    } catch {
      onNotify(`Could not download ${filename}. Try opening SnowPilot in its own tab.`, "error");
    } finally {
      setDownloading(null);
    }
  };

  const handleCopyPath = async (label: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPath(label);
      onNotify(`Copied ${label} path.`, "success");
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      onNotify("Could not copy automatically.", "error");
    }
  };

  return (
    <div id="desktop-app" className="rounded-2xl border border-[#192C4E] bg-[#0B162B] p-6">
      {/* Top Action Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#223B68] bg-[#081121]">
            <img
              src="/assets/snowpilot-icon.png"
              alt="SnowPilot"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-white">Desktop App &amp; Downloads</h2>
            <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-400">
              Install SnowPilot as a standalone desktop window or grab the Windows shortcut and plugin files below. Saved chats and projects stay viewable offline.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-slate-400">
              {isInstalled ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Running as standalone desktop app
                </span>
              ) : isInstallable ? (
                <span className="inline-flex items-center gap-1.5 text-sky-300">
                  <Monitor className="h-3.5 w-3.5" />
                  Ready to install on this device
                </span>
              ) : (
                <span>Standalone window via Chrome, Edge, or Safari</span>
              )}
              <span aria-hidden="true">·</span>
              <span>Offline chat viewing enabled</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap shrink-0 items-center gap-2">
          {!isInstalled && (
            <button
              type="button"
              onClick={handleInstall}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-blue-500 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Monitor className="h-4 w-4" />
              Install Desktop App
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadShortcut}
            className="inline-flex items-center gap-2 rounded-lg border border-[#234070] bg-[#0D1A33] px-4 py-2 text-[13px] font-medium text-slate-100 transition-colors hover:bg-[#132544] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-4 w-4 text-sky-400" />
            Download Shortcut (.url)
          </button>
        </div>
      </div>

      {/* Where to Install Guide */}
      <div className="mt-5 border-t border-[#162848] pt-5">
        {isInIframe && (
          <div className="mb-4 rounded-xl border border-amber-500/35 bg-amber-950/25 p-4">
            <div className="text-[13px] font-semibold text-amber-200">
              Open outside Google AI Studio to install &amp; download
            </div>
            <p className="mt-1 text-[12px] leading-relaxed text-amber-100/80">
              You are viewing SnowPilot inside the Google AI Studio preview frame, so Chrome hides SnowPilot&apos;s install prompt and may block file downloads. Open this link directly in a new tab:
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-[#060D1A] px-3 py-1.5 font-mono text-[11.5px] text-sky-300">
                {appOrigin}
              </code>
              <button
                type="button"
                onClick={() => handleCopyPath("App URL", appOrigin)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#234070] bg-[#0D1A33] px-3 py-1.5 text-[12px] font-medium text-slate-100 hover:bg-[#132544] cursor-pointer"
              >
                {copiedPath === "App URL" ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy link
                  </>
                )}
              </button>
              <a
                href={appOrigin}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-[12px] font-semibold text-[#1A1204] hover:bg-amber-400"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Open in new tab
              </a>
            </div>
          </div>
        )}
        <h3 className="text-[13.5px] font-semibold text-white">Where to install each file</h3>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {/* Desktop App Location */}
          <div className="rounded-xl bg-[#081121] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-white">
                <Monitor className="h-4 w-4 text-blue-400" />
                <span>Desktop Shortcut &amp; App</span>
              </div>
              <span className="text-[11px] text-slate-500">Windows / Mac / Linux</span>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-slate-400">
              {isIOS
                ? "Tap Share in Safari, then choose Add to Home Screen to launch SnowPilot as its own app."
                : "Drag SnowPilot.url to your Windows Desktop to launch quickly, or click the Install icon in Chrome/Edge's address bar to add it to your Start Menu and taskbar."}
            </p>
          </div>

          {/* Roblox Plugin Location */}
          <div className="rounded-xl bg-[#081121] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-white">
                <Gamepad2 className="h-4 w-4 text-blue-400" />
                <span>Roblox Studio Plugin</span>
              </div>
              <button
                type="button"
                disabled={downloading === "roblox"}
                onClick={() => handleDownloadPlugin("roblox", "SnowPilotPlugin.lua")}
                className="inline-flex items-center gap-1 rounded-md bg-blue-600/20 px-2.5 py-1 text-[11.5px] font-medium text-sky-300 hover:bg-blue-600/30 disabled:opacity-60 cursor-pointer"
              >
                <Download className="h-3 w-3" />
                {downloading === "roblox" ? "..." : ".lua"}
              </button>
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <code className="min-w-0 flex-1 truncate rounded bg-[#050B16] px-2 py-1 font-mono text-[11px] text-sky-300">
                {robloxPath}
              </code>
              <button
                type="button"
                onClick={() => handleCopyPath("Roblox Plugins", robloxPath)}
                className="rounded p-1 text-slate-400 hover:bg-[#132544] hover:text-white cursor-pointer"
                title="Copy folder path"
              >
                {copiedPath === "Roblox Plugins" ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <p className="mt-1.5 text-[11.5px] text-slate-400">
              Press Win+R, paste that folder path, drop in the .lua file, and enable Allow HTTP Requests in Studio.
            </p>
          </div>

          {/* Blender Add-on Location */}
          <div className="rounded-xl bg-[#081121] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-white">
                <Box className="h-4 w-4 text-sky-400" />
                <span>Blender 3D Add-on</span>
              </div>
              <button
                type="button"
                disabled={downloading === "blender"}
                onClick={() => handleDownloadPlugin("blender", "snowpilot_blender_addon.py")}
                className="inline-flex items-center gap-1 rounded-md bg-blue-600/20 px-2.5 py-1 text-[11.5px] font-medium text-sky-300 hover:bg-blue-600/30 disabled:opacity-60 cursor-pointer"
              >
                <Download className="h-3 w-3" />
                {downloading === "blender" ? "..." : ".py"}
              </button>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-slate-400">
              In Blender, open <span className="font-medium text-slate-200">Edit → Preferences → Add-ons → Install…</span> and select <span className="font-mono text-[11px] text-sky-300">snowpilot_blender_addon.py</span>. Then press <span className="font-mono text-slate-200">N</span> in the 3D Viewport.
            </p>
          </div>

          {/* Bridge Script Location */}
          <div className="rounded-xl bg-[#081121] p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-white">
                <Terminal className="h-4 w-4 text-sky-400" />
                <span>Local Bridge (Optional)</span>
              </div>
              <button
                type="button"
                disabled={downloading === "bridge"}
                onClick={() => handleDownloadPlugin("bridge", "snowpilot-bridge.js")}
                className="inline-flex items-center gap-1 rounded-md bg-blue-600/20 px-2.5 py-1 text-[11.5px] font-medium text-sky-300 hover:bg-blue-600/30 disabled:opacity-60 cursor-pointer"
              >
                <Download className="h-3 w-3" />
                {downloading === "bridge" ? "..." : ".js"}
              </button>
            </div>
            <p className="mt-2 text-[12px] leading-relaxed text-slate-400">
              Save anywhere (e.g. your Documents folder) and run{" "}
              <span className="font-mono text-[11px] text-sky-300">node snowpilot-bridge.js</span> to link desktop Studio and Blender.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-5 z-50 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-[#231908] px-3.5 py-2 text-[12.5px] font-medium text-amber-200 shadow-2xl sp-fade-up"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
      <span>Offline mode — viewing saved chats</span>
    </div>
  );
};
