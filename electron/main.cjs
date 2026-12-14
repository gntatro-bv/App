/*
 * The desktop shell.
 *
 * This is deliberately thin: it opens a window on the SAME built app the
 * web copy serves, and does nothing the web copy cannot do. The planner
 * is the renderer's business; nothing here knows about schedules, goals
 * or children, and the renderer gets no Node access to keep it that way.
 *
 * Three things it does have to get right, each of which has bitten this
 * app before in its browser form.
 */
const {
  app,
  BrowserWindow,
  protocol,
  shell,
  dialog,
  session,
} = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");

/*
 * 1. THE ORIGIN, WHICH IS WHERE A YEAR OF REAL DATA LIVES.
 *
 * Every score, goal and schedule in this app is in localStorage, and
 * localStorage is keyed by ORIGIN. Loading the app off the disk as
 * file:// would be the easy thing to do and is the wrong one: file://
 * has no proper origin, browsers treat its storage as a special case,
 * and Electron has changed its mind about that more than once. A year
 * of a teacher's data is not a thing to hang on an implementation
 * detail.
 *
 * So the app is served from a scheme of its own, registered as standard
 * (so it HAS an origin) and secure (so storage, and anything else gated
 * on a secure context, behaves exactly as it does on https). The origin
 * is then a stable "intr://app" for the life of the install.
 *
 * CHANGING THIS STRING ORPHANS EVERY INSTALLED COPY'S DATA. It is not a
 * name to tidy up later.
 */
const SCHEME = "intr";
const HOST = "app";
const ORIGIN = `${SCHEME}://${HOST}`;

/** The built web app, exactly as GitHub Pages would serve it. */
const ROOT = path.join(__dirname, "..", "dist");

/*
 * The second thing a year of data hangs on, after the origin.
 *
 * Electron puts localStorage under a folder named after the app, and it
 * works that name out differently depending on how it was started: from
 * "name" in package.json when run from source, from the packaged
 * productName once installed. Left alone those are two different
 * folders, so a teacher's data would sit in one and the installed app
 * would look in the other and open empty.
 *
 * Pinning it says which folder, for good. LIKE THE SCHEME ABOVE, THIS
 * STRING IS NOT A LABEL TO TIDY UP: changing it orphans the data of
 * every copy already installed.
 */
app.setName("INT-R Data");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
    },
  },
]);

/*
 * 2. ONE COPY AT A TIME.
 *
 * Two copies of this app running at once is the "two tabs ate each
 * other's work" bug with a different wrapper: both hold the whole store
 * in memory, both write ALL of it on any change, and the idle one lands
 * on top of the busy one's afternoon. In a browser that took two tabs
 * and cost a day of real scores. A second launch here just raises the
 * window that is already open.
 */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(start);
}

function serve() {
  protocol.handle(SCHEME, async (request) => {
    const { pathname } = new URL(request.url);
    const rel = decodeURIComponent(pathname).replace(/^\/+/, "") || "index.html";
    // Resolve, then check: a request is only allowed to name a file
    // inside the bundle, whatever ".." it was spelled with.
    const file = path.resolve(ROOT, rel);
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) {
      return new Response("Not found", { status: 404 });
    }
    try {
      // fs, not net.fetch: these files live inside the packaged asar,
      // which fs reads straight through and a file:// fetch does not.
      const body = await fs.readFile(file);
      return new Response(body, {
        headers: {
          "content-type":
            MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream",
        },
      });
    } catch {
      return new Response("Not found", { status: 404 });
    }
  });
}

/*
 * 3. A BACKUP HAS TO LAND SOMEWHERE THE TEACHER CAN FIND IT.
 *
 * The backup is one <a download> of a JSON blob, and it is the only way
 * a year of data moves between copies of this app — including into this
 * one. Electron's default is to save it wherever it likes without
 * saying so, which for THIS file is indistinguishable from the button
 * not working. So it always asks.
 */
function askWhereToSave() {
  session.defaultSession.on("will-download", (event, item) => {
    item.setSaveDialogOptions({
      title: "Save backup",
      defaultPath: item.getFilename(),
      filters: [
        { name: "Backup", extensions: ["json"] },
        { name: "All files", extensions: ["*"] },
      ],
    });
  });
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#e5e5e5",
    title: "Morse INT-R Data Collection",
    show: false,
    webPreferences: {
      // The renderer is the web app and wants nothing from Node. Saying
      // so costs nothing and keeps it true as the app grows.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });

  // No flash of an empty grey window while the bundle parses.
  win.once("ready-to-show", () => win.show());

  // A share link, a Supabase dashboard, anything external: that belongs
  // in the real browser, not in a second chrome-less window of a
  // classroom app with no address bar and no way back.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith(ORIGIN)) {
      event.preventDefault();
      if (url.startsWith("https://")) shell.openExternal(url);
    }
  });

  win.loadURL(`${ORIGIN}/index.html`);
  return win;
}

function start() {
  serve();
  askWhereToSave();
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// A classroom laptop is not a place to be told a renderer crashed in a
// dialog nobody can act on; it is a place to get the window back.
app.on("render-process-gone", (_event, _contents, details) => {
  dialog.showErrorBox(
    "The app stopped unexpectedly",
    `It closed with: ${details.reason}.\n\nYour data is saved on this computer and will still be there when you open it again.`,
  );
});
