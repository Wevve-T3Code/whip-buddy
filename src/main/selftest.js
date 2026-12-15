// Self-test for CI: does he stay visible over a full-screen app?
// Run with WHIP_BUDDY_SELFTEST=<output folder> and "follow": "always".
// Opens a green full-screen window, takes a screenshot and checks that the
// buddy's pixels are not green. Writes result.json and screen.png, exits 0/1.
const { app, BrowserWindow, desktopCapturer, screen } = require("electron")
const fs = require("fs")
const path = require("path")

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

async function run({ getBot, getVisible }) {
  const out = process.env.WHIP_BUDDY_SELFTEST
  fs.mkdirSync(out, { recursive: true })
  const result = { platform: process.platform, ok: false }
  try {
    await wait(4000)   // let him appear
    const display = screen.getPrimaryDisplay()
    const full = new BrowserWindow({ show: false, backgroundColor: "#00ff00", x: display.bounds.x, y: display.bounds.y })
    await full.loadURL("data:text/html,<body style='margin:0;background:%2300ff00'></body>")
    full.show()
    full.focus()
    full.setFullScreen(true)
    await wait(6000)   // macOS animates into its own Space
    result.fullScreen = full.isFullScreen()

    const bot = getBot()
    result.botVisible = getVisible() && bot.isVisible()
    const b = bot.getBounds()
    result.botBounds = b
    const scale = display.scaleFactor
    const size = { width: Math.round(display.size.width * scale), height: Math.round(display.size.height * scale) }
    const sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: size })
    const src = sources.find((s) => String(s.display_id) === String(display.id)) || sources[0]
    const img = src.thumbnail
    fs.writeFileSync(path.join(out, "screen-" + process.platform + ".png"), img.toPNG())
    const shot = img.getSize()
    const fx = shot.width / display.size.width, fy = shot.height / display.size.height
    const bmp = img.toBitmap()   // BGRA
    const isGreen = (x, y) => {
      const i = (y * shot.width + x) * 4
      return bmp[i + 1] > 200 && bmp[i] < 80 && bmp[i + 2] < 80
    }
    // inside his window: how much is not green (= him)?
    let other = 0, total = 0
    for (let y = Math.max(0, Math.round((b.y - display.bounds.y) * fy)); y < Math.min(shot.height, Math.round((b.y - display.bounds.y + b.height) * fy)); y += 2) {
      for (let x = Math.max(0, Math.round((b.x - display.bounds.x) * fx)); x < Math.min(shot.width, Math.round((b.x - display.bounds.x + b.width) * fx)); x += 2) {
        total++; if (!isGreen(x, y)) other++
      }
    }
    // the middle of the screen must be green, or the full-screen window is not in front
    result.fullScreenInFront = isGreen(Math.round(shot.width / 2), Math.round(shot.height / 2))
    result.botPixels = total ? other / total : 0
    result.ok = result.fullScreen && result.fullScreenInFront && result.botVisible && result.botPixels > 0.03
  } catch (e) {
    result.error = String(e && e.stack || e)
  }
  fs.writeFileSync(path.join(out, "result-" + process.platform + ".json"), JSON.stringify(result, null, 2))
  console.log("selftest:", JSON.stringify(result))
  app.exit(result.ok ? 0 : 1)
}

module.exports = { run }
