// Privacy-friendly SHA-256 hashed hardware/device identifier for shared allowances.
// Raw device signals are never transmitted — only the SHA-256 digest is sent.

let cachedHashPromise: Promise<string> | null = null;

function getWebGlSignature(): string {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl") as WebGLRenderingContext | null) ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return "no-webgl";
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    if (!ext) {
      return `${gl.getParameter(gl.VENDOR) || ""}|${gl.getParameter(gl.RENDERER) || ""}`;
    }
    const vendor = String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || "");
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || "");
    return `${vendor}|${renderer}`;
  } catch {
    return "webgl-err";
  }
}

function getCanvasSignature(): string {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 220;
    canvas.height = 40;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "no-canvas";
    ctx.textBaseline = "top";
    ctx.font = "14px Arial";
    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(10, 6, 90, 20);
    ctx.fillStyle = "#f8fafc";
    ctx.fillText("SnowPilot-HW-ID", 14, 10);
    return canvas.toDataURL().slice(-64);
  } catch {
    return "canvas-err";
  }
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== "undefined" && crypto.subtle && typeof crypto.subtle.digest === "function") {
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback deterministic 64-char hex hash if SubtleCrypto is unavailable
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const partA = (h1 >>> 0).toString(16).padStart(8, "0");
  const partB = (h2 >>> 0).toString(16).padStart(8, "0");
  return (partA + partB).repeat(4).slice(0, 64);
}

async function computeHardwareIdHash(): Promise<string> {
  if (typeof window === "undefined") return "";
  const desktopBridge = (window as { snowpilotDesktop?: { getHardwareId?: () => Promise<string> } })
    .snowpilotDesktop;
  if (desktopBridge && typeof desktopBridge.getHardwareId === "function") {
    try {
      const nativeId = String((await desktopBridge.getHardwareId()) || "").trim();
      if (nativeId.length >= 8) {
        return sha256Hex(`sp-desktop-hw::${nativeId}`);
      }
    } catch {
      // fall through to browser hardware signals
    }
  }

  const nav = navigator as Navigator & {
    deviceMemory?: number;
    userAgentData?: { platform?: string };
  };
  const scr = window.screen;
  const tz = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch {
      return "";
    }
  })();

  const signals = [
    nav.userAgentData?.platform || nav.platform || "",
    String(nav.hardwareConcurrency || 0),
    String(nav.deviceMemory || 0),
    String(nav.maxTouchPoints || 0),
    `${scr?.width || 0}x${scr?.height || 0}`,
    String(scr?.colorDepth || 0),
    String(window.devicePixelRatio || 1),
    tz,
    getWebGlSignature(),
    getCanvasSignature(),
  ].join("||");

  return sha256Hex(`sp-browser-hw::${signals}`);
}

export function getHardwareIdHash(): Promise<string> {
  if (!cachedHashPromise) {
    cachedHashPromise = computeHardwareIdHash().catch(() => "");
  }
  return cachedHashPromise;
}

export function shortHardwareTag(hash: string): string {
  const clean = hash.replace(/[^a-fA-F0-9]/g, "").slice(0, 6).toUpperCase();
  return clean ? `HW-${clean}` : "HW-LOCAL";
}
