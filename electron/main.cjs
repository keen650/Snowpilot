const { app, BrowserWindow, shell } = require("electron");
const { spawn } = require("node:child_process");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const fs = require("node:fs");

let mainWindow = null;
let serverProcess = null;

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const tester = net.createServer();
    tester.once("error", () => resolve(false));
    tester.once("listening", () => {
      tester.close(() => resolve(true));
    });
    tester.listen(port, "127.0.0.1");
  });
}

async function pickPort(preferred = 3000) {
  for (let p = preferred; p < preferred + 20; p++) {
    if (await isPortAvailable(p)) return p;
  }
  return 0;
}

function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      const req = http.get(url, (res) => {
        res.resume();
        resolve();
      });
      req.on("error", () => {
        if (Date.now() - start > timeoutMs) {
          reject(new Error("Timed out waiting for SnowPilot server."));
        } else {
          setTimeout(check, 200);
        }
      });
      req.setTimeout(1500, () => {
        req.destroy();
      });
    };
    check();
  });
}

function startBackend(port) {
  const appDir = path.join(__dirname, "app");
  const serverEntry = path.join(appDir, "server.mjs");

  if (!fs.existsSync(serverEntry)) {
    throw new Error(`Missing bundled server at ${serverEntry}`);
  }

  serverProcess = spawn(process.execPath, [serverEntry], {
    cwd: appDir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      PORT: String(port),
    },
    stdio: "ignore",
    windowsHide: true,
  });

  serverProcess.on("exit", () => {
    serverProcess = null;
  });
}

function stopBackend() {
  if (serverProcess && !serverProcess.killed) {
    try {
      serverProcess.kill();
    } catch {
      // ignore shutdown error
    }
    serverProcess = null;
  }
}

function isOAuthUrl(url) {
  try {
    const host = new URL(url).hostname;
    return (
      host === "accounts.google.com" ||
      host.endsWith(".firebaseapp.com") ||
      host.endsWith(".googleapis.com")
    );
  } catch {
    return false;
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    title: "SnowPilot",
    backgroundColor: "#060D1A",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isOAuthUrl(url)) {
      return { action: "allow" };
    }
    if (url.startsWith("http://") || url.startsWith("https://")) {
      shell.openExternal(url);
    }
    return { action: "deny" };
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  return mainWindow;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const win = createWindow();
    const splashHtml = `
      <!doctype html>
      <html>
        <head><meta charset="utf-8"><title>SnowPilot</title></head>
        <body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#060D1A;color:#e2e8f0;font-family:system-ui,sans-serif;">
          <div style="text-align:center;">
            <div style="font-size:24px;font-weight:700;letter-spacing:-0.02em;">Snow<span style="color:#38bdf8;">Pilot</span></div>
            <div style="margin-top:8px;font-size:13px;color:#94a3b8;">Starting desktop workspace…</div>
          </div>
        </body>
      </html>
    `;
    await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(splashHtml)}`);

    try {
      const port = await pickPort(3000);
      startBackend(port);
      const baseUrl = `http://127.0.0.1:${port}`;
      await waitForServer(`${baseUrl}/api/config`);
      if (mainWindow) {
        await mainWindow.loadURL(baseUrl);
      }
    } catch (err) {
      const msg = String(err && err.message ? err.message : err);
      const errHtml = `
        <!doctype html>
        <html>
          <head><meta charset="utf-8"><title>SnowPilot Error</title></head>
          <body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#060D1A;color:#fecaca;font-family:system-ui,sans-serif;padding:24px;">
            <div style="max-width:440px;text-align:center;">
              <h2 style="margin:0 0 8px;color:#fff;">Could not start SnowPilot</h2>
              <p style="font-size:13px;line-height:1.5;color:#cbd5e1;">${msg.replace(/[<>]/g, "")}</p>
            </div>
          </body>
        </html>
      `;
      if (mainWindow) {
        await mainWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(errHtml)}`);
      }
    }
  });

  app.on("before-quit", stopBackend);
  app.on("window-all-closed", () => {
    stopBackend();
    if (process.platform !== "darwin") app.quit();
  });
}
