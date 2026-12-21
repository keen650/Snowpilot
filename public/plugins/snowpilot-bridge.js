#!/usr/bin/env node
/**
 * SnowPilot Local Bridge Daemon (optional companion for Windows/macOS)
 * Bridges your local Roblox Studio plugin (port 34872) and Blender add-on (port 34873)
 * with your hosted SnowPilot web app URL.
 *
 * Usage:
 *   node snowpilot-bridge.js https://your-snowpilot-url.com
 */
const http = require("http");

const REMOTE = (process.argv[2] || "").replace(/\/+$/, "");
const ROBLOX_PORT = 34872;
const BLENDER_PORT = 34873;

function createRelay(name, port, remotePath) {
  const queue = [];
  let waiter = null;

  const server = http.createServer((req, res) => {
    if (req.headers["x-snowpilot"] !== "1") {
      res.writeHead(403);
      return res.end("Forbidden");
    }
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 5e6) req.destroy();
    });
    req.on("end", async () => {
      const reply = (obj) => {
        if (res.writableEnded) return;
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(obj || {}));
      };

      if (req.url === "/version" || req.url === "/agent") {
        if (!REMOTE) {
          res.writeHead(404, { "content-type": "application/json" });
          return res.end(JSON.stringify({ error: "No remote SnowPilot URL configured." }));
        }
        try {
          const r = await fetch(REMOTE + remotePath + req.url, {
            headers: { "x-snowpilot": "1" },
          });
          const text = await r.text();
          const outHeaders = { "content-type": r.headers.get("content-type") || "text/plain" };
          const lh = r.headers.get("x-snowpilot-latest-hash");
          const lv = r.headers.get("x-snowpilot-latest-version");
          if (lh) outHeaders["x-snowpilot-latest-hash"] = lh;
          if (lv) outHeaders["x-snowpilot-latest-version"] = lv;
          res.writeHead(r.status, outHeaders);
          return res.end(text);
        } catch {
          res.writeHead(502, { "content-type": "application/json" });
          return res.end(JSON.stringify({ error: "Remote SnowPilot unreachable." }));
        }
      } else if (req.url === "/poll") {
        if (queue.length) return reply(queue.shift());
        const give = () => {
          clearTimeout(timer);
          waiter = null;
          reply(queue.shift());
        };
        const timer = setTimeout(() => {
          if (waiter === give) waiter = null;
          reply({});
        }, 8000);
        res.on("close", () => {
          clearTimeout(timer);
          if (waiter === give) waiter = null;
        });
        waiter = give;
      } else if (req.url === "/result" || req.url === "/context") {
        if (REMOTE) {
          try {
            await fetch(REMOTE + remotePath + req.url, {
              method: "POST",
              headers: { "content-type": "application/json", "x-snowpilot": "1" },
              body,
            });
          } catch {}
        }
        reply({ ok: true });
      } else if (req.url === "/command" && req.method === "POST") {
        try {
          const cmd = JSON.parse(body || "{}");
          queue.push(cmd);
          if (waiter) waiter();
          reply({ queued: true });
        } catch {
          reply({ error: "Invalid JSON" });
        }
      } else {
        reply({});
      }
    });
  });

  server.listen(port, "127.0.0.1", () => {
    console.log(`[SnowPilot ${name} Bridge] Listening on http://127.0.0.1:${port}`);
  });

  // Optional forwarding from hosted SnowPilot web app
  if (REMOTE) {
    (async function forwardLoop() {
      while (true) {
        try {
          const r = await fetch(REMOTE + remotePath + "/poll", {
            headers: { "x-snowpilot": "1" },
            signal: AbortSignal.timeout(12000),
          });
          if (r.ok) {
            const cmd = await r.json();
            if (cmd && cmd.id) {
              queue.push(cmd);
              if (waiter) waiter();
            }
          }
        } catch {
          await new Promise((ok) => setTimeout(ok, 2500));
        }
      }
    })();
  }
}

createRelay("Roblox", ROBLOX_PORT, "/api/bridge/roblox");
createRelay("Blender", BLENDER_PORT, "/api/bridge/blender");
console.log(REMOTE ? `Forwarding commands from ${REMOTE}` : "Local-only mode. Pass your hosted SnowPilot URL to relay web commands.");
