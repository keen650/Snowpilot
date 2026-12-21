# SnowPilot Windows Desktop App (.exe)

This folder packages SnowPilot as a real standalone Windows application (`SnowPilot-Setup-1.0.0.exe` and `SnowPilot-Portable-1.0.0.exe`) using Electron. It runs SnowPilot's own built-in server locally so you don't need Chrome.

## Option 1 — Build automatically on GitHub (No setup needed)
1. Push/sync this project to GitHub using the **GitHub** button in AI Studio.
2. Open your repo on GitHub → **Actions** tab → **Build Windows Desktop App (.exe)**.
3. When the build finishes (~2 minutes), download **`SnowPilot-Windows-App`** from the Artifacts section.
4. Unzip and run **`SnowPilot-Setup-1.0.0.exe`** (or **`SnowPilot-Portable-1.0.0.exe`**).

## Option 2 — Build locally on Windows (requires Node.js 22)
From the project root in PowerShell:
```powershell
npm install
npm run build
New-Item -ItemType Directory -Force -Path electron/app/public/plugins | Out-Null
npx esbuild server.ts --bundle --platform=node --format=esm --packages=external --outfile=electron/app/server.mjs
Copy-Item -Recurse -Force dist electron/app/dist
Copy-Item -Recurse -Force public/plugins/* electron/app/public/plugins/
Copy-Item -Force public/pwa-512x512.png electron/icon.png
Set-Content -Path electron/app/package.json -Value '{ "type": "module" }'
cd electron
npm install
npm run dist
```
Your installers will appear inside `electron/release/`.
