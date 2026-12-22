# Live IPO Website - Project Instructions & Guidelines

## 1. Project Overview
- **Project Directory:** `D:\LiveIPO Website`
- **GitHub Repository:** `https://github.com/mehul2687/live-ipo-website.git` (Branch: `main`)
- **Live Website:** `https://liveipo.in/` (mirrored from GitHub repository)

## 2. Core Operational Workflow (Golden Rule)
Whenever any modification, feature addition, or bug fix is requested:
1. **Local Update:** Modify the corresponding local files directly in `D:\LiveIPO Website` (e.g., `ipo-detail.html`, `script.js`, `style.css`, `admin.html`).
2. **Auto GitHub Sync & Mirror via Bulletproof Deploy Script:**
   Always use the automated bulletproof deployment script `deploy.ps1` which handles auto-unlock, process cleanup, commit, and push in a single fail-safe atomic execution:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File "D:\LiveIPO Website\deploy.ps1" -Message "<Clear description of change>"
   ```
   *(Note: Run with BypassSandbox: true for direct network/auth access to GitHub).*
3. Report the result clearly to the user with commit confirmation.

## 3. Auto Diagnostic & Self-Healing
`deploy.ps1` automatically performs pre-flight checks:
- Terminates lingering `git.exe` tasks before running.
- Removes `.git\index.lock`, `.git\HEAD.lock`, and `.git\refs\heads\main.lock` if present.
- Configures Windows-friendly Git settings (`core.autocrlf true`, `core.filemode false`).
- Handles no-op deployments gracefully if no files were changed.

## 4. Platform Scope & Safety Isolation Rules (Website vs Android App vs Admin)
To prevent accidental cross-platform regressions when requesting updates across Desktop Web, Android App, and Admin tools, always enforce the following rules:

### Rule 1 — Strict Scope Boundaries by Tag / Target
- **`[APP]` / `Only App` (Android Application Only):**
  - Target ONLY Android/Mobile UI & native app files (`mobile-app.js`, `.is-mobile-ui` / `.theme-dark` sections in `style.css`, `android/`, `capacitor.config.json`, `scripts/prepare-mobile-web.mjs`, `mobile-preview.html`, `app-auth.html`).
  - Do NOT alter Desktop Website layout, desktop tables, or desktop-only behavior.
- **`[WEB]` / `Only Web` (Desktop Website Only):**
  - Target ONLY the Desktop Website presentation/flows.
  - Keep Android mobile UI (`mobile-app.js`) and APK flows unaffected.
- **`[BOTH]` / `Web + App` (Shared User Features):**
  - Update shared features, calculations, allotment logic, share posters, or data flows cleanly across both Desktop and Android App.
- **`[ADMIN]` / `Admin / Telegram` (Backend & Automation Only):**
  - Target ONLY `admin.html`, `admin.js`, `admin.css`, `cloudflare-worker.js`, `wrangler.toml`, `sync-cron.js`, or Telegram poster workflows (`post_*.mjs`).
  - Verify `admin.*` and backend secrets NEVER enter `dist-mobile/`.

### Rule 2 — Ask Before Editing When Scope Is Unclear
- If the user's instruction does **NOT** clearly state whether the requested change is for **Android App only**, **Desktop Website only**, **Both (Web + App)**, or **Admin/Telegram** — **STOP and ask the user for quick clarification BEFORE editing any files**, rather than assuming.

### Rule 3 — Cross-Platform Verification Before Reporting Done
- Even when scoping to a single platform (`[APP]` or `[WEB]`), verify BOTH Desktop and Mobile views (including `dist-mobile/` isolation and `npm run cap:sync` whenever app-bundled assets change) so neither platform breaks.
- Bump cache-buster query strings when updating shared assets (`script.js`, `style.css`, `mobile-app.js`, `admin.js`, `mobile-preview.html`).

