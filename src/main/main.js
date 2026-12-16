// Whip Buddy: a tiny pixel coworker who lives next to your windows.
// Main process: windows, tray menu, settings, and the system information
// the buddy reacts to (active window, idle time, AI agent status).
const { app, BrowserWindow, Tray, Menu, nativeImage, ipcMain, screen, powerMonitor, dialog } = require("electron")
const fs = require("fs")
const os = require("os")
const path = require("path")
const { watchActiveWindow, cursorProbe } = require("./active-window")
const { watchAgents } = require("./agents")

// On Linux Wayland, apps cannot place their own windows. Run through XWayland,
// where they can (the active window is still read from the compositor).
// The switch only works on the real command line, so restart once with it.
if (process.platform === "linux" && process.env.WAYLAND_DISPLAY && !process.env.WHIP_BUDDY_NATIVE_WAYLAND &&
    !process.argv.includes("--ozone-platform=x11")) {
  app.relaunch({ args: process.argv.slice(1).concat(["--ozone-platform=x11"]) })
  app.exit(0)
}
app.setName("whip-buddy")
// A few small transparent windows draw fine without the GPU, and some Linux
// drivers crash the GPU process with transparent XWayland windows.
if (process.platform === "linux") app.disableHardwareAcceleration()

const ROOT = path.join(__dirname, "..", "..")
const RENDERER = path.join(ROOT, "src", "renderer")
const PRELOAD = path.join(__dirname, "preload.js")
const BOT_W = 140, BOT_H = 120, HX = 11, HY = 20, HOLDER_W = 118
const BUBBLE_W = 240, BUBBLE_H = 110

// Which app he follows. "always" = he sits on the desktop all the time.
const TARGETS = {
  always: { label: { de: "Überall", en: "Everywhere" } },
  t3code: { label: "T3 Code", match: ["t3code", "t3 code", "com.t3tools"] },
  vscode: { label: "VS Code", match: ["visual studio code", "vscode", "code - oss", "code-oss"], exact: ["code"] },
  cursor: { label: "Cursor", match: ["cursor"] },
  claude: { label: { de: "Claude (Desktop-App)", en: "Claude (desktop app)" }, match: ["claude"] },
  browser: { label: { de: "Browser", en: "Browser" }, match: ["chrome", "chromium", "firefox", "brave", "microsoft edge", "librewolf", "vivaldi"],
    exact: ["msedge", "safari", "arc", "zen", "opera", "zen-browser"] },
  terminal: { label: { de: "Terminal", en: "Terminal" }, match: ["terminal", "iterm", "warp", "ghostty", "alacritty", "kitty", "foot", "konsole", "windowsterminal"] }
}

const UI = {
  de: {
    grab: "Peitsche nehmen", drop: "Peitsche fallen lassen", show: "Bot anzeigen", coffee: "Kaffee geben", food: "Essen geben",
    pet: "Streicheln", stats: "Tages-Bilanz", where: "Wo soll er sein?", lang: "Sprache", auto: "Automatisch",
    sound: "Knall-Sound", login: "Beim Anmelden starten", reset: "Position zurücksetzen", quit: "Beenden",
    noDetect: "(Dieses System verrät das aktive Fenster nicht: er bleibt auf dem Desktop.)",
    noAccess: "macOS: Bitte Bedienungshilfen erlauben, damit er Fenster sieht"
  },
  en: {
    grab: "Grab the whip", drop: "Drop the whip", show: "Show buddy", coffee: "Give coffee", food: "Give food",
    pet: "Pet", stats: "Today's stats", where: "Where should he live?", lang: "Language", auto: "Automatic",
    sound: "Crack sound", login: "Start at login", reset: "Reset position", quit: "Quit",
    noDetect: "(This system does not reveal the active window: he stays on the desktop.)",
    noAccess: "macOS: allow Accessibility so he can see windows"
  }
}

// ── settings and saved state ────────────────────────────────────────
const SETTINGS_FILE = () => path.join(app.getPath("userData"), "settings.json")
let settings = { follow: "always", lang: "auto", sound: true, state: {} }
let firstStart = false, quitting = false
app.on("before-quit", () => { quitting = true })
function loadSettings() {
  firstStart = !fs.existsSync(SETTINGS_FILE())
  try { settings = Object.assign(settings, JSON.parse(fs.readFileSync(SETTINGS_FILE(), "utf8"))) } catch (e) { /* first start */ }
  if (typeof settings.follow !== "string" || !settings.follow.trim()) settings.follow = "always"
}
let saveTimer = null
function saveSettings() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(app.getPath("userData"), { recursive: true })
      fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings, null, 2))
    } catch (e) { console.error("could not save settings:", e.message) }
  }, 300)
}
function lang() {
  if (settings.lang === "de" || settings.lang === "en") return settings.lang
  const sys = (app.getPreferredSystemLanguages()[0] || app.getLocale() || "en").toLowerCase()
  return sys.startsWith("de") ? "de" : "en"
}
function t(key) { return UI[lang()][key] }
// Any other text in "follow" (e.g. "obsidian") means: only in windows whose
// app name or title contains that text.
function target(key) { return TARGETS[key] || { label: key, match: [String(key).toLowerCase()] } }
function label(key) { const l = target(key).label; return typeof l === "string" ? l : l[lang()] }

// ── windows ─────────────────────────────────────────────────────────
let bot = null, bubble = null, overlay = null, tray = null
let botVisible = false, whipping = false
let lastSay = { align: "left" }

// Window level above other apps. On macOS and Windows a full-screen app sits
// above "floating" windows, so he uses the highest level there; on Linux the
// compositor rules (pinned, floating) keep him in front.
const TOP_LEVEL = process.platform === "linux" ? "floating" : "screen-saver"

function baseWindow(opts) {
  const win = new BrowserWindow(Object.assign({
    show: false, frame: false, transparent: true, resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true,
    hasShadow: false, alwaysOnTop: true, focusable: false, backgroundColor: "#00000000",
    // macOS: a panel may appear over full-screen apps (they live in their own Space)
    type: process.platform === "darwin" ? "panel" : undefined,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
  }, opts))
  win.setAlwaysOnTop(true, TOP_LEVEL)
  if (process.platform === "darwin") win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true })
  win.setMenu(null)
  if (process.env.WHIP_BUDDY_DEBUG) {
    win.webContents.on("console-message", (e) => console.log("[" + (opts.title || "win") + "]", e.message, e.sourceId + ":" + e.lineNumber))
  }
  return win
}

// Hyprland tiles, blurs, dims and animates windows. Ask it to leave ours alone.
// (Lua config on Hyprland 0.55+, otherwise the older keyword syntaxes.)
function hyprlandRules() {
  if (process.platform !== "linux" || !process.env.HYPRLAND_INSTANCE_SIGNATURE) return
  const { execFileSync } = require("child_process")
  const tryRun = (args) => { try { execFileSync("hyprctl", args, { timeout: 2000, stdio: "pipe" }); return true } catch (e) { return false } }
  const lua = "hl.window_rule({ match = { class = '^whip-buddy$' }, float = true, pin = true, no_blur = true, no_shadow = true, " +
    "decorate = false, border_size = 0, rounding = 0, no_dim = true, no_anim = true, opacity = '1.0 override', " +
    "no_focus = true, no_initial_focus = true })"
  if (tryRun(["eval", lua])) return
  const rules = ["float", "pin", "noblur", "noshadow", "noborder", "rounding 0", "nodim", "noanim", "opacity 1.0 override", "nofocus", "noinitialfocus"]
  const newSyntax = ["float on", "pin on", "no_blur on", "no_shadow on", "border_size 0", "rounding 0", "no_dim on", "no_anim on", "opacity 1.0 override", "no_focus on", "no_initial_focus on"]
  if (!tryRun(["--batch", newSyntax.map((r) => "keyword windowrule match:class ^(whip-buddy)$, " + r).join(" ; ")])) {
    tryRun(["--batch", rules.map((r) => "keyword windowrule " + r + ", class:^(whip-buddy)$").join(" ; ")])
  }
}

function createWindows() {
  hyprlandRules()
  bot = baseWindow({ width: BOT_W, height: BOT_H, title: "Whip Buddy" })
  bot.loadFile(path.join(RENDERER, "bot.html"))
  bubble = baseWindow({ width: BUBBLE_W, height: BUBBLE_H, title: "Whip Buddy Bubble" })
  bubble.setIgnoreMouseEvents(true)
  bubble.loadFile(path.join(RENDERER, "bubble.html"))
}

function placeBubble() {
  if (!bot || !bubble) return
  const b = bot.getBounds()
  const area = screen.getDisplayMatching(b).workArea
  // right-align when the bot sits near the right edge
  const right = b.x + HX > area.x + area.width - 280
  const x = right ? b.x + HX + HOLDER_W - BUBBLE_W + 4 : b.x + HX - 4
  const y = b.y + HY - BUBBLE_H + 8
  bubble.setBounds({ x: Math.round(x), y: Math.round(y), width: BUBBLE_W, height: BUBBLE_H })
  const align = right ? "right" : "left"
  if (align !== lastSay.align) { lastSay.align = align; bubble.webContents.send("bubble:show", { align }) }
}

function setBotVisible(v) {
  botVisible = v
  if (v) { bot.showInactive(); bubble.showInactive(); placeBubble(); keepOnTop() } else { bot.hide(); bubble.hide() }
}

// An app that switches to full screen can push itself above other top-most
// windows (Windows, macOS). Lift him back up whenever the front window changes.
function keepOnTop() {
  if (process.platform === "linux") return
  for (const w of [bot, bubble]) {
    if (!w || w.isDestroyed() || !w.isVisible()) continue
    w.setAlwaysOnTop(true, TOP_LEVEL)
    w.moveTop()
  }
}

function sendBot(channel, ...args) { if (bot && !bot.isDestroyed()) bot.webContents.send(channel, ...args) }

// ── the whip overlay ────────────────────────────────────────────────
function grabWhip(x, y) {
  if (overlay) return
  const d = screen.getDisplayNearestPoint({ x: Math.round(x), y: Math.round(y) })
  const b = d.bounds
  whipping = true
  // on Linux a non-focusable window still gets the mouse, and tiling
  // compositors leave it floating where we put it
  overlay = baseWindow({ x: b.x, y: b.y, width: b.width, height: b.height, focusable: process.platform !== "linux", title: "Whip Buddy Whip" })
  overlay.setAlwaysOnTop(true, "screen-saver")
  overlay.setBounds(b)
  overlay.loadFile(path.join(RENDERER, "overlay.html"))
  overlay.webContents.once("did-finish-load", () => {
    if (process.platform === "linux") overlay.showInactive()
    else { overlay.show(); overlay.focus() }
    overlay.webContents.send("whip:start", { x: x - b.x, y: y - b.y, originX: b.x, originY: b.y })
  })
  overlay.on("closed", () => { overlay = null; if (whipping) { whipping = false; sendBot("bot:whip", { type: "ended" }) } })
  updateTray()
}
function dropWhip() { if (overlay) overlay.webContents.send("whip:drop") }

// ── tray menu ───────────────────────────────────────────────────────
let detectSupported = true, macNoAccess = false, botStatus = {}

function trayIcon() {
  const img = nativeImage.createFromPath(path.join(ROOT, "assets", "tray.png"))
  return img.resize({ width: process.platform === "darwin" ? 18 : 32, height: process.platform === "darwin" ? 18 : 32 })
}

function command(cmd, arg) { sendBot("bot:command", cmd, arg) }

function updateTray() {
  if (!tray) return
  const s = settings.state || {}
  const follow = Object.keys(TARGETS).map((k) => ({
    label: label(k), type: "radio", checked: settings.follow === k,
    click: () => { settings.follow = k; saveSettings(); pushActive(true); updateTray() }
  }))
  if (!TARGETS[settings.follow]) follow.push({ label: label(settings.follow), type: "radio", checked: true })
  if (!detectSupported) follow.push({ type: "separator" }, { label: t("noDetect"), enabled: false })
  const items = [
    { label: whipping ? t("drop") : t("grab"), click: () => command("grab") },
    { label: t("show"), type: "checkbox", checked: s.shown !== false, click: (i) => command(i.checked ? "show" : "hide") },
    { type: "separator" },
    { label: t("coffee"), click: () => command("coffee") },
    { label: t("food"), click: () => command("feed") },
    { label: t("pet"), click: () => command("pet") },
    { label: t("stats"), click: () => command("stats") },
    { type: "separator" },
    { label: t("where"), submenu: follow },
    { label: t("lang"), submenu: [["auto", t("auto")], ["de", "Deutsch"], ["en", "English"]].map(([k, l]) => ({
      label: l, type: "radio", checked: settings.lang === k,
      click: () => { settings.lang = k; saveSettings(); sendBot("bot:settings", { lang: lang() }); updateTray() }
    })) },
    { label: t("sound"), type: "checkbox", checked: settings.sound !== false,
      click: (i) => { settings.sound = i.checked; saveSettings(); sendBot("bot:settings", { sound: i.checked }) } },
    { label: t("login"), type: "checkbox", checked: getAutostart(), click: (i) => { setAutostart(i.checked); updateTray() } },
    { label: t("reset"), click: () => sendBot("bot:settings", { resetPosition: true }) }
  ]
  if (macNoAccess) items.push({ type: "separator" }, { label: t("noAccess"), click: openMacAccessibility })
  items.push({ type: "separator" }, { label: t("quit"), click: () => app.quit() })
  tray.setContextMenu(Menu.buildFromTemplate(items))
  tray.setToolTip("Whip Buddy · " + (s.cracks || 0) + (lang() === "de" ? " Hiebe" : " lashes"))
}

function openMacAccessibility() {
  require("electron").shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")
}

// ── start at login ──────────────────────────────────────────────────
const AUTOSTART_FILE = path.join(os.homedir(), ".config", "autostart", "whip-buddy.desktop")
function getAutostart() {
  if (process.platform === "linux") return fs.existsSync(AUTOSTART_FILE)
  return app.getLoginItemSettings().openAtLogin
}
function setAutostart(on) {
  if (process.platform !== "linux") { app.setLoginItemSettings({ openAtLogin: on }); return }
  if (!on) { try { fs.unlinkSync(AUTOSTART_FILE) } catch (e) { /* not there */ } return }
  const exec = process.env.APPIMAGE || (app.isPackaged ? process.execPath : process.execPath + " " + JSON.stringify(ROOT))
  fs.mkdirSync(path.dirname(AUTOSTART_FILE), { recursive: true })
  fs.writeFileSync(AUTOSTART_FILE, `[Desktop Entry]\nType=Application\nName=Whip Buddy\nExec=${exec}\nX-GNOME-Autostart-enabled=true\n`)
}

// ── system information for the buddy ───────────────────────────────
let lastActive = null, lastActiveKey = ""

function isTarget(info) {
  const tg = target(settings.follow)
  if (!tg.match) return true
  const hay = (info.name + " " + info.title).toLowerCase()
  if (tg.match.some((m) => hay.includes(m))) return true
  return (tg.exact || []).includes(String(info.name).toLowerCase())
}

function workAreaAnchor() {
  const pt = bot ? bot.getBounds() : null
  const d = pt ? screen.getDisplayMatching(pt) : screen.getPrimaryDisplay()
  const a = d.workArea
  return { x: a.x, y: a.y, w: a.width, h: a.height }
}

function pushActive(force) {
  // nothing known yet: in "everywhere" mode he can still sit on the desktop
  const info = lastActive || (settings.follow === "always" ? { supported: false } : null)
  if (!info) return
  const anyMode = settings.follow === "always" || !info.supported
  const own = info.supported && info.pid === process.pid
  let msg
  if (own) msg = { own: true, anyMode, targetName: label(settings.follow) }
  else {
    const target = info.supported && isTarget(info)
    let anchor = null
    if (anyMode) anchor = workAreaAnchor()
    else if (target && info.bounds && info.bounds.w > 50) anchor = info.bounds
    // shares the screen with other windows (tiled side by side, or a narrow
    // window)? Then he sits in a top corner instead of over the chat input.
    let split = false, rightHalf = false
    if (anchor && !anyMode && info.tiled !== false) {
      const area = screen.getDisplayMatching({ x: anchor.x, y: anchor.y, width: anchor.w, height: anchor.h }).workArea
      split = anchor.w < area.width * 0.75
      rightHalf = anchor.x + anchor.w / 2 > area.x + area.width / 2
    }
    msg = {
      own: false, anyMode, targetName: label(settings.follow), split, rightHalf,
      name: info.name || "", title: info.title || "", bounds: info.bounds || null,
      isTarget: anyMode || target, anchor
    }
  }
  const key = JSON.stringify(msg)
  if (!force && key === lastActiveKey) return
  if (process.env.WHIP_BUDDY_DEBUG) console.log("active:", key)
  lastActiveKey = key
  sendBot("bot:active", msg)
}

function startWatchers() {
  // last mouse / window activity, for the idle timer below
  let lastCursor = null, lastInput = Date.now()
  watchActiveWindow((info) => {
    if (!info.supported && detectSupported) { detectSupported = false; updateTray() }
    if (info.noAccess !== macNoAccess) { macNoAccess = !!info.noAccess; updateTray() }
    if (info.supported && info.bounds) info.bounds = {
      x: Math.round(info.bounds.x), y: Math.round(info.bounds.y), w: Math.round(info.bounds.w), h: Math.round(info.bounds.h)
    }
    if (lastActive && info.supported && info.pid !== lastActive.pid) lastInput = Date.now()
    const changed = !lastActive || lastActive.pid !== info.pid || JSON.stringify(lastActive.bounds) !== JSON.stringify(info.bounds)
    lastActive = info
    pushActive(false)
    if (changed && botVisible) keepOnTop()
  })
  // the work area can change (dock, display) — keep "always" mode in place
  setInterval(() => { if (settings.follow === "always" || !detectSupported) pushActive(false) }, 2000)

  // idle seconds: the system's idle timer, plus cursor movement and window
  // switches (on Wayland the system timer only sees X11 apps)
  // typing: the system idle timer is (nearly) zero while keys are pressed and the
  // cursor is still; no keyboard hooks, so this is only a guess from those two
  const probe = cursorProbe()
  let lastCursorMoveAt = Date.now(), typing = false, typingUntil = 0, tick = 0
  setInterval(async () => {
    let c = null
    try { c = await probe() } catch (e) { c = null }
    if (!c) { try { const p = screen.getCursorScreenPoint(); c = p.x + "," + p.y } catch (e) { c = null } }
    if (c && c !== lastCursor) {
      if (lastCursor !== null) lastInput = Date.now()
      lastCursor = c
      lastCursorMoveAt = Date.now()
    }
    let sys = Infinity
    try { sys = powerMonitor.getSystemIdleTime() } catch (e) { /* unsupported */ }
    const now = Date.now()
    if (sys <= 1 && now - lastCursorMoveAt > 1200) typingUntil = now + 2500
    const isTyping = now < typingUntil
    if (isTyping !== typing) { typing = isTyping; sendBot("bot:typing", typing) }
    // "bot:idle" once per second is enough
    if (++tick % 2 === 0) {
      const sinceCursor = Math.floor((now - lastInput) / 1000)
      sendBot("bot:idle", Math.min(sys, sinceCursor))
    }
  }, 500)

  watchAgents((a) => sendBot("bot:agents", a))
}

// ── IPC ─────────────────────────────────────────────────────────────
function setupIpc() {
  ipcMain.on("bot:ready", () => {
    sendBot("bot:init", { lang: lang(), sound: settings.sound !== false, state: settings.state || {} })
    pushActive(true)
  })
  ipcMain.on("bot:place", (_e, x, y) => {
    if (!bot) return
    bot.setBounds({ x: Math.round(x), y: Math.round(y), width: BOT_W, height: BOT_H })
    placeBubble()
  })
  ipcMain.on("bot:visible", (_e, v) => setBotVisible(!!v))
  ipcMain.on("bot:say", (_e, text) => {
    if (!bubble) return
    placeBubble()
    bubble.webContents.send("bubble:show", { text: String(text).slice(0, 200), align: lastSay.align })
  })
  ipcMain.on("bot:save", (_e, state) => {
    settings.state = Object.assign({}, settings.state, state)
    saveSettings()
    updateTray()
  })
  ipcMain.on("bot:status", (_e, s) => {
    botStatus = s
    try { fs.writeFileSync(path.join(app.getPath("userData"), "status.json"), JSON.stringify(s, null, 2)) } catch (e) { /* ignore */ }
  })
  ipcMain.on("whip:grab", (_e, x, y) => grabWhip(x, y))
  ipcMain.on("whip:drop", () => dropWhip())
  ipcMain.on("whip:event", (_e, ev) => {
    if (ev.type === "ended") {
      whipping = false
      if (overlay) overlay.destroy()
      overlay = null
      updateTray()
    }
    sendBot("bot:whip", ev)
  })
}

// Commands from the command line, e.g. `whip-buddy --cmd=crack`
// (handy for testing and for keyboard shortcuts of your desktop).
function handleArgv(argv) {
  const get = (name) => { const a = argv.find((x) => x.startsWith("--" + name + "=")); return a ? a.split("=").slice(1).join("=") : null }
  const cmd = get("cmd")
  if (cmd === "follow" && get("arg")) { settings.follow = get("arg"); saveSettings(); pushActive(true); updateTray(); return }
  if (cmd === "lang" && get("arg")) { settings.lang = get("arg"); saveSettings(); sendBot("bot:settings", { lang: lang() }); updateTray(); return }
  if (cmd === "quit") { app.quit(); return }
  if (cmd) command(cmd, get("arg"))
}

// First start (no settings file yet, e.g. installed by hand): ask once where
// he should live. An AI that installs him writes settings.json first, so
// this question only appears when nobody has answered it yet.
async function askWhereOnFirstStart() {
  if (!firstStart || process.argv.some((a) => a.startsWith("--cmd=follow"))) return
  const keys = ["t3code", "vscode", "browser", "claude", "always"]
  const de = lang() === "de"
  const res = await dialog.showMessageBox({
    type: "question",
    title: "Whip Buddy",
    message: de ? "Wo soll Whip Buddy sein?" : "Where should Whip Buddy live?",
    detail: de ? "Er erscheint nur, wenn die gewählte App vorne ist. Du kannst das jederzeit im Tray-Menü unter „Wo soll er sein?“ ändern."
      : "He only shows up while the app you pick is in front. You can change it any time in the tray menu under \"Where should he live?\".",
    buttons: keys.map(label),
    defaultId: 0,
    cancelId: keys.length - 1,
    noLink: true
  })
  if (quitting) return   // closed by quitting: ask again next time
  settings.follow = keys[res.response] || "always"
  saveSettings()
  pushActive(true)
  updateTray()
}

// ── start ───────────────────────────────────────────────────────────
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on("second-instance", (_e, argv) => handleArgv(argv))
  app.whenReady().then(() => {
    if (process.platform === "darwin" && app.dock) app.dock.hide()
    loadSettings()
    createWindows()
    setupIpc()
    tray = new Tray(trayIcon())
    tray.on("click", () => { if (process.platform !== "darwin") command("grab") })
    updateTray()
    startWatchers()
    screen.on("display-metrics-changed", () => pushActive(true))
    setTimeout(() => handleArgv(process.argv), 1500)
    if (process.env.WHIP_BUDDY_SELFTEST) require("./selftest").run({ getBot: () => bot, getVisible: () => botVisible })
    else askWhereOnFirstStart().catch((e) => console.error("first-start question failed:", e.message))
  })
  app.on("window-all-closed", (e) => e.preventDefault())
}
