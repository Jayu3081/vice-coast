# Building a Standalone Windows `.exe` for VICE COAST

This project produces a **100% offline** WebGL2 / Three.js bundle in `dist/` (all textures, shaders, audio, and UI are bundled locally — no internet or CDN required while playing).

Because the build environment used to create this project was a headless Linux VM (without Unreal Engine 5 or Windows), a compiled `.exe` could not be generated and executed inside that VM.

## Prerequisites (Windows 10 / 11)
- Install **Node.js 20 LTS or 22 LTS** from https://nodejs.org (includes `npm`).
- An internet connection is only needed once during `npm install` to download Electron / `electron-builder`; the final `.exe` runs completely offline.

## 1. (Optional) Rebuild the Offline Web Bundle
A freshly built `dist/` folder is **already included** in this ZIP. Only re-run this step if you modify files in `src/` or `index.html`:

```powershell
cd vice-coast
npm install
npm run build
```

## 2. Copy `dist/` into `desktop\dist` and Package the Windows `.exe`
Run from the `vice-coast` root folder in **PowerShell**:

```powershell
Remove-Item -Recurse -Force desktop\dist -ErrorAction SilentlyContinue
Copy-Item -Recurse -Force dist desktop\dist
cd desktop
npm install
npm run dist:win
```

*(If using Command Prompt instead of PowerShell, replace the first two lines with: `rmdir /s /q desktop\dist 2>nul & xcopy /E /I /Y dist desktop\dist`)*

Optional quick desktop test before building the installer:
```powershell
npm start
```

## 3. Output Executables
After `npm run dist:win` completes, your Windows builds will be in `desktop\release\`:
- Portable single executable (`VICE COAST 0.1.0.exe`)
- Windows NSIS installer (`VICE COAST Setup 0.1.0.exe`)

> Note: If Windows SmartScreen or `electron-builder` shows a warning about unsigned builds or symlinks (`winCodeSign`), enable **Developer Mode** in Windows Settings (or run PowerShell as Administrator) and re-run `npm run dist:win`.

## Recommended Settings for GTX 1650 4GB / i5-9400F / 16GB RAM
- Start with the default **Medium** preset (`GTX 1650 Target`).
- If you want crisper shadows and higher resolution on a 1080p display, switch to **High** inside **Settings (Esc)**.
- For maximum FPS during Tropical Storm rain, use **Medium** or **Low**.

