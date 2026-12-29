# Void Ledger

[![CI](https://github.com/McCal-Codes/void-ledger/actions/workflows/ci.yml/badge.svg)](https://github.com/McCal-Codes/void-ledger/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D22.18-brightgreen)](package.json)

Void Ledger is a local-first Warframe planner built around Void Relics. It reads your own inventory from AlecaFrame and combines relic planning with live fissures, Prime-part ducat and platinum decisions, market prices, and a wishlist for Baro Ki'Teer's visits. The dashboard counts down to the daily reset (00:00 UTC), the weekly reset (Monday 00:00 UTC) and Baro's next arrival or departure, and the ducat plan works toward his visit. The Checklist page tracks daily and weekly tasks (sortie, Archon Hunt, Nightwave acts, Steel Path Honors and more) with live details from the world state; ticks clear on their own at each reset, and you can hide tasks or add your own. The Mods page lists where each mod you want drops and how likely it is, from the official drop tables, with your owned count and the missions where several of them drop together.

Void Ledger is **not** a hosted account service. Each copy runs on your Windows machine, stores planning state in your browser (`localStorage`), and stores imported account snapshots under the local `.void-ledger` folder (gitignored, never uploaded).

## Display-only rule

Void Ledger is display-only. It never reads or writes Warframe's memory, never injects into or hooks the game, and never sends input to it. Its data comes only from public APIs, local files (the AlecaFrame cache and `EE.log`, both read-only), and what you enter yourself.

## Disclaimer

Void Ledger is a **fan-made tool** and is **not** officially affiliated with Digital Extremes or Warframe. Warframe and related names are trademarks of Digital Extremes Ltd.

## Tech stack

- [Next.js 16](https://nextjs.org/) (App Router) + [React 19](https://react.dev/)
- [TypeScript](https://www.typescriptlang.org/), [Tailwind CSS v4](https://tailwindcss.com/)
- [Zustand](https://zustand.docs.pmnd.rs/) (persisted client state), [Zod](https://zod.dev/) (validation)

## Windows Quick Start

Requirements:

- Windows PowerShell
- Node.js 22.18 or newer, with npm available (`npm test` runs TypeScript directly, which older Node cannot)
- AlecaFrame installed only if you want real account inventory import

From the Void Ledger folder:

```powershell
scripts\setup-windows.ps1
scripts\start-windows.ps1
```

`setup-windows.ps1` installs dependencies and builds the app. `start-windows.ps1` starts Void Ledger on `http://127.0.0.1:3000`, opens your browser, and writes server logs to `.void-ledger\logs`.

To stop the hidden local server started by the script:

```powershell
scripts\stop-windows.ps1
```

### Desktop app

Void Ledger can also run as its own Windows app, in a window with its own icon instead of a browser tab. After `setup-windows.ps1`:

```powershell
npm run desktop
```

To add a **Void Ledger** entry to the Start menu (it can then be pinned to Start or the taskbar):

```powershell
npm run desktop:shortcut
```

The desktop app starts the same local server on `http://127.0.0.1:3000`, so other devices (a Steam Deck through a tunnel, for example) still reach it while the window is open. If Void Ledger is already running from `start-windows.ps1`, the window shows that copy and leaves it running when closed. Otherwise the server stops with the window. Set `VOID_LEDGER_PORT` to use another port. Links to other sites open in your default browser.

Planning state saved in a browser (wishlist, resource settings) stays in that browser. To bring it into the desktop app, save a JSON Backup in the browser and restore it in the app (Settings, Backup). Imported account data lives in `.void-ledger` and is shared.

The first `npm run desktop` downloads Electron's runtime (about 100 MB) if it is missing.

If you only want the developer commands:

```bash
npm install
npm run build
npm run start -- -H 127.0.0.1 -p 3000
```

## First Run

Void Ledger works before account import:

1. Open `http://127.0.0.1:3000`.
2. Add wishlist items or sync the Baro compendium.
3. Enter current credits and ducats manually in Settings.
4. Optional: import AlecaFrame account inventory from Settings.
5. Optional: save a JSON Backup from Settings to move this local data to another copy.

## AlecaFrame Import

The primary real-account flow is local AlecaFrame import:

1. Run Void Ledger from your normal Windows user account.
2. Open Warframe with AlecaFrame running.
3. Wait until AlecaFrame has loaded account data.
4. In Void Ledger, open Settings -> Account.
5. Click Check in AlecaFrame Account Data.
6. Click Import Cache when `lastData.dat` is readable.

Void Ledger reads `%LOCALAPPDATA%\AlecaFrame\lastData.dat`, creates its own normalized snapshot, and saves that snapshot in `.void-ledger\overwolf-inventory.json`. It does not modify AlecaFrame, Warframe, or your Warframe account, and it does not read Warframe Market token files.

## Backup and Portability

Use Settings -> Backup and Restore to save a portable JSON backup. The backup can include:

- planning settings
- wishlist
- relic and prime-part planning state
- Baro catalog rows
- the current account snapshot, if imported

Restore the JSON backup in another local Void Ledger copy to move data between machines.

## Packaging a Portable Copy

To create a zip-ready folder for another Windows user:

```powershell
scripts\package-portable.ps1
```

The package excludes `.void-ledger`, `.next`, `node_modules`, local agent/tooling folders, logs, and env files. The receiving user should unzip it, run `scripts\setup-windows.ps1`, then run `scripts\start-windows.ps1`.

## Local Data Sources

- AlecaFrame cache status: `GET /api/alecaframe/status`
- AlecaFrame cache import: `POST /api/alecaframe/import`
- Account snapshot status/restore: `GET/POST/DELETE /api/overwolf/inventory`
- Live world state: `GET /api/world-state`
- Active fissures: `GET /api/fissures`
- Relic drop tables and expected value: `GET /api/relic-prices` (owned relics; add `?relic=<name or game path>` for one relic, `POST /api/relic-prices?refresh=drops|prices|all` to refresh; refresh is POST-only and refuses cross-site requests). Drop data is cached in `.void-ledger/relic-drop-data.json` and refreshed daily.
- Relic watcher: `GET /api/relic-watch` reads only the last 4 MB of `%LOCALAPPDATA%\Warframe\EE.log` (read-only) and returns parsed fields only. Set `VOID_LEDGER_EE_LOG` to another path, for example a Proton prefix.
- Baro status: `GET /api/baro`
- Baro recommendation sheet: `GET /api/baro-compendium`
- Prime-part analysis and market data: `GET /api/prime-parts?market=1`
- Overall health: `GET /api/health`

The Overwolf bridge remains available as an advanced local capture path, but AlecaFrame import is the normal portable-user flow. See [`overwolf-bridge/README.md`](overwolf-bridge/README.md).

## Verification

After changing live-data, account-data, or portable startup code, verify:

```bash
npm run lint
npm test
npm run build
npm test
npm run smoke -- --base-url http://127.0.0.1:3000
```

Then run the app and check these routes:

- `/`
- `/wishlist`
- `/inventory`
- `/relics`
- `/fissures`
- `/world-state`
- `/settings`
- `/api/health`
- `/api/alecaframe/status`
- `/api/world-state`
- `/api/prime-parts?market=1`

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for setup and PR guidelines.

## Security

Report vulnerabilities responsibly. See [SECURITY.md](SECURITY.md).

## License

Licensed under the [Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for third-party attributions.
