// Void Ledger desktop app: runs the Next.js server inside Electron and shows it in its own window.
// Start with `npm run desktop`; `npm run desktop:shortcut` adds a Start menu entry.
const { app, BrowserWindow, dialog, shell } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const PROJECT_ROOT = path.join(__dirname, "..");
const HOST = "127.0.0.1";
const PORT = Number.parseInt(process.env.VOID_LEDGER_PORT ?? "", 10) || 3000;
const APP_URL = `http://${HOST}:${PORT}`;
const APP_ID = "com.mccal.voidledger";
const ICON_ICO = path.join(__dirname, "assets", "icon.ico");
const ICON_PNG = path.join(__dirname, "assets", "icon.png");

// The app keeps its data in `.void-ledger` under the working folder, as it does with `npm start`.
process.chdir(PROJECT_ROOT);

let mainWindow = null;
/** The server this app started, closed on quit. Null when an already running Void Ledger is reused. */
let ownServer = null;

/** Resolves to true when a Void Ledger page answers at APP_URL, false when nothing (or something else) does. */
function voidLedgerAnswers() {
  return new Promise((resolve) => {
    const request = http.get(APP_URL, { timeout: 2000 }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => {
        if (body.length < 200_000) body += chunk;
      });
      response.on("end", () => resolve(response.statusCode < 500 && body.includes("Void Ledger")));
    });
    request.on("timeout", () => request.destroy());
    request.on("error", () => resolve(false));
  });
}

function hasProductionBuild() {
  return fs.existsSync(path.join(PROJECT_ROOT, ".next", "BUILD_ID"));
}

/** First run only: `npm run build`, as scripts/start-windows.ps1 does. */
function buildApp() {
  return new Promise((resolve, reject) => {
    const npm = process.platform === "win32" ? "npm.cmd" : "npm";
    const child = spawn(npm, ["run", "build"], { cwd: PROJECT_ROOT, shell: true, windowsHide: true, stdio: "ignore" });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`npm run build exited with code ${code}.`))));
  });
}

async function startServer() {
  process.env.NODE_ENV = "production";
  const next = require("next");
  const nextApp = next({ dev: false, dir: PROJECT_ROOT, hostname: HOST, port: PORT });
  await nextApp.prepare();
  const handle = nextApp.getRequestHandler();
  const server = http.createServer((request, response) => handle(request, response));
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(PORT, HOST, resolve);
  });
  return server;
}

function statusPage(title, detail) {
  const html = `<!doctype html><meta charset="utf-8"><title>Void Ledger</title>
<body style="margin:0;height:100vh;display:grid;place-items:center;background:#000;color:#e4e4e7;font:16px system-ui,sans-serif">
<div style="text-align:center;max-width:32rem;padding:2rem"><h1 style="font-size:1.5rem;margin:0 0 .75rem">${title}</h1>
<p style="color:#a1a1aa;margin:0;line-height:1.5">${detail}</p></div></body>`;
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
}

function isAppUrl(url) {
  try {
    return new URL(url).origin === APP_URL;
  } catch {
    return false;
  }
}

function openOutside(url) {
  try {
    const { protocol } = new URL(url);
    if (protocol === "https:" || protocol === "http:") void shell.openExternal(url);
  } catch {
    // Not a URL: ignore.
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 800,
    minHeight: 600,
    title: "Void Ledger",
    icon: ICON_PNG,
    backgroundColor: "#000000",
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
  });
  // Links to other sites (wiki, warframe.market, the Google Sheet) open in the default browser.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isAppUrl(url)) return { action: "allow" };
    openOutside(url);
    return { action: "deny" };
  });
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (isAppUrl(url) || url.startsWith("data:")) return;
    event.preventDefault();
    openOutside(url);
  });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

async function launch() {
  createWindow();
  void mainWindow.loadURL(statusPage("Starting Void Ledger", "Starting the local server..."));

  try {
    if (await voidLedgerAnswers()) {
      // Already running (scripts/start-windows.ps1, for example): show it and leave it running on quit.
    } else {
      if (!hasProductionBuild()) {
        void mainWindow?.loadURL(statusPage("Building Void Ledger", "First start: building the app. This takes about a minute."));
        await buildApp();
      }
      ownServer = await startServer();
    }
    await mainWindow?.loadURL(APP_URL);
  } catch (error) {
    const reason =
      error && error.code === "EADDRINUSE"
        ? `Port ${PORT} is used by another program. Close it, or start with the VOID_LEDGER_PORT environment variable set to a free port.`
        : error instanceof Error
          ? error.message
          : String(error);
    dialog.showErrorBox("Void Ledger could not start", reason);
    app.quit();
  }
}

/** `--create-shortcut`: adds a Start menu entry that opens this app, then exits. */
function createStartMenuShortcut() {
  const shortcutPath = path.join(app.getPath("appData"), "Microsoft", "Windows", "Start Menu", "Programs", "Void Ledger.lnk");
  const ok = shell.writeShortcutLink(shortcutPath, {
    target: process.execPath,
    args: `"${PROJECT_ROOT}"`,
    cwd: PROJECT_ROOT,
    description: "Void Ledger, a local Warframe planner",
    icon: ICON_ICO,
    iconIndex: 0,
    appUserModelId: APP_ID,
  });
  console.log(ok ? `Start menu shortcut written: ${shortcutPath}` : "Could not write the Start menu shortcut.");
  app.exit(ok ? 0 : 1);
}

app.setAppUserModelId(APP_ID);

if (process.argv.includes("--create-shortcut")) {
  if (process.platform === "win32") app.whenReady().then(createStartMenuShortcut);
  else {
    console.log("Start menu shortcuts are only made on Windows.");
    app.exit(1);
  }
} else if (!app.requestSingleInstanceLock()) {
  // A second launch focuses the open window instead of starting another server.
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });
  app.whenReady().then(launch);
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", () => {
    ownServer?.close();
    ownServer = null;
  });
}
