// Promo reel (1080 x 1920, 30 fps). renderFrame(i) must be called in order,
// because the whip physics run step by step. Uses the real bot drawing and
// the real whip physics from the app.
/* global BotArt, Whip */
(function () {
  var W = 1080, H = 1920, FPS = 30, S = 4.5
  var canvas = document.getElementById("c")
  canvas.width = W; canvas.height = H
  var ctx = canvas.getContext("2d")
  var FONT = '"Liberation Sans", "Noto Sans", sans-serif'
  var DURATION = 24.5

  // the whip runs on a simulated clock
  var simT = 0
  Date.now = function () { return simT * 1000 }

  var captions = [
    [0.1, 2.5, "Your AI agent is", "taking forever?"],
    [2.5, 6.6, "Grab the", "whip."],
    [6.6, 8.9, "He'll go faster.", "Mostly."],
    [8.9, 13.0, "Give him coffee.", "Or pizza."],
    [13.0, 15.0, "Pet him when", "he's been good."],
    [15.0, 17.6, "He celebrates when", "your AI is done."],
    [17.6, 19.5, "And naps when", "you're away."]
  ]
  var bubbles = [
    [6.75, 7.7, "I'm outta here!"],
    [8.3, 9.0, "Okay, okay, I'm back."],
    [9.15, 10.8, "Coffee! You're the best!"],
    [11.1, 12.9, "Pizza! Best boss in the world!"],
    [13.4, 15.0, "Hehe, that tickles!"],
    [15.25, 17.4, "Done, boss!"]
  ]
  var hitLines = ["Yes boss, I'll go faster!", "Ouch! I'm on it, boss!", "The union has been informed."]
  var swings = [3.3, 4.3, 5.3], SWING = 0.22, AMP = 260
  var WS = 1.6   // whip drawing scale (sim units → pixels)
  var cracks = []
  window.cracks = cracks
  var whip = null

  var BASE_X = 130, BASE_Y = 1180

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)) }
  function outCubic(k) { return 1 - Math.pow(1 - k, 3) }
  function inOutQuad(k) { return k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2 }
  function fade(t, t0, t1, f) { f = f || 0.25; return clamp(Math.min((t - t0) / f, (t1 - t) / f), 0, 1) }

  function rrect(x, y, w, h, r) {
    ctx.beginPath()
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
  }

  function handle(t) {
    var x = 540, y = 690
    for (var i = 0; i < swings.length; i++) {
      var d = t - swings[i]
      if (d >= 0 && d < SWING) {
        var k = d / SWING
        x = 540 - Math.sin(k * Math.PI) * AMP
        y = 690 - Math.sin(k * Math.PI * 2) * 120
      }
    }
    return { x: x + Math.sin(t * 2.1) * 12, y: y + Math.cos(t * 1.7) * 8 }
  }

  function stepWhip(t) {
    var WHIP_IN = 2.6, WHIP_DROP = 6.0
    if (t < WHIP_IN) return
    while (simT < t) {
      simT += 1 / 60
      if (!whip && simT >= WHIP_IN) { var h0 = handle(simT); whip = Whip.create(h0.x, h0.y, W / WS, H / WS); whip.spawnTime = 0 }
      if (!whip) continue
      if (!whip.dropping) { var h = handle(simT); whip.mouseX = h.x; whip.mouseY = h.y }
      if (simT >= WHIP_DROP) Whip.drop(whip)
      if (Whip.step(whip)) cracks.push(simT)
      if (whip.done) { whip = null; simT = 999 }
    }
  }

  function lastCrackBefore(t) { var c = -1; for (var i = 0; i < cracks.length; i++) if (cracks[i] <= t) c = cracks[i]; return c }

  function hurtAt(t) {
    var c = lastCrackBefore(t); if (c < 0) return { hurt: 0, shake: 0 }
    var ms = (t - c) * 1000, hurt = 0, shake = 0
    if (ms < 40) hurt = outCubic(ms / 40); else if (ms < 1040) hurt = 1; else if (ms < 1200) hurt = 1 - outCubic((ms - 1040) / 160)
    shake = ms < 30 ? 9 * ms / 30 : ms < 65 ? 9 - 17 * (ms - 30) / 35 : ms < 100 ? -8 + 12 * (ms - 65) / 35 : ms < 135 ? 4 - 4 * (ms - 100) / 35 : 0
    return { hurt: hurt, shake: shake }
  }

  function jumpAt(t, starts) {
    for (var i = 0; i < starts.length; i++) {
      var ms = (t - starts[i]) * 1000
      if (ms < 0 || ms > 560) continue
      if (ms < 140) return 14 * outCubic(ms / 140)
      if (ms < 300) return 14 * (1 - Math.pow((ms - 140) / 160, 2))
      if (ms < 420) return 10 * outCubic((ms - 300) / 120)
      return 10 * (1 - Math.pow((ms - 420) / 140, 2))
    }
    return 0
  }

  // ── pieces ────────────────────────────────────────────────────
  function background(t) {
    var g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, "#1f1915"); g.addColorStop(1, "#120f0d")
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
    ctx.fillStyle = "rgba(255,255,255,0.035)"
    for (var y = 40; y < H; y += 60) for (var x = 40; x < W; x += 60) ctx.fillRect(x, y, 4, 4)
  }

  function caption(t) {
    for (var i = 0; i < captions.length; i++) {
      var c = captions[i]
      if (t < c[0] || t > c[1]) continue
      var a = fade(t, c[0], c[1], 0.2), k = outCubic(clamp((t - c[0]) / 0.3, 0, 1))
      ctx.save()
      ctx.globalAlpha = a
      ctx.translate(W / 2, 330 + (1 - k) * 30)
      ctx.textAlign = "center"
      ctx.font = "bold 84px " + FONT
      ctx.fillStyle = "#f5efe9"
      ctx.fillText(c[2], 0, 0)
      ctx.fillStyle = "#e8875f"
      ctx.fillText(c[3], 0, 104)
      ctx.restore()
    }
  }

  function appWindow(t) {
    var x = 80, y = 600, w = 920, h = 1000
    var dim = t > 17.6 && t < 19.5 ? 0.55 : 1
    ctx.save()
    ctx.globalAlpha = (t < 19.5 ? 1 : clamp(1 - (t - 19.5) / 0.5, 0, 1)) * dim
    rrect(x, y, w, h, 34); ctx.fillStyle = "#161b22"; ctx.fill()
    ctx.lineWidth = 3; ctx.strokeStyle = "#30363d"; ctx.stroke()
    ctx.fillStyle = "#ff5f57"; ctx.beginPath(); ctx.arc(x + 50, y + 48, 12, 0, 7); ctx.fill()
    ctx.fillStyle = "#febc2e"; ctx.beginPath(); ctx.arc(x + 88, y + 48, 12, 0, 7); ctx.fill()
    ctx.fillStyle = "#28c840"; ctx.beginPath(); ctx.arc(x + 126, y + 48, 12, 0, 7); ctx.fill()
    ctx.fillStyle = "#8b949e"; ctx.font = "bold 34px " + FONT; ctx.textAlign = "center"
    ctx.fillText("AI Agent", x + w / 2, y + 60)
    ctx.fillStyle = "#30363d"; ctx.fillRect(x, y + 96, w, 2)
    // user message
    ctx.textAlign = "left"
    rrect(x + 330, y + 150, 540, 100, 26); ctx.fillStyle = "#2f81f7"; ctx.fill()
    ctx.fillStyle = "#ffffff"; ctx.font = "38px " + FONT
    ctx.fillText("Build me a landing page", x + 362, y + 214)
    // agent message
    var done = t >= 15.0
    rrect(x + 50, y + 300, done ? 680 : 360, 100, 26); ctx.fillStyle = "#21262d"; ctx.fill()
    if (done) {
      ctx.fillStyle = "#3fb950"; ctx.font = "bold 38px " + FONT
      ctx.fillText("✓ Done! Your page is ready.", x + 82, y + 364)
    } else {
      ctx.fillStyle = "#c9d1d9"; ctx.font = "38px " + FONT
      ctx.fillText("Thinking", x + 82, y + 364)
      for (var d = 0; d < 3; d++) {
        var on = Math.floor(t * 3) % 4 > d
        ctx.fillStyle = on ? "#c9d1d9" : "#484f58"
        ctx.beginPath(); ctx.arc(x + 260 + d * 26, y + 352, 7, 0, 7); ctx.fill()
      }
      ctx.fillStyle = "#6e7681"; ctx.font = "28px " + FONT
      var secs = Math.floor(84 + t * 9)
      ctx.fillText("working for " + Math.floor(secs / 60) + "m " + (secs % 60) + "s …", x + 60, y + 450)
    }
    // input box
    rrect(x + 40, y + h - 140, w - 80, 96, 24); ctx.fillStyle = "#0d1117"; ctx.fill()
    ctx.lineWidth = 2; ctx.strokeStyle = "#30363d"; ctx.stroke()
    ctx.fillStyle = "#484f58"; ctx.font = "34px " + FONT
    ctx.fillText("Ask anything…", x + 600, y + h - 80)
    ctx.restore()
  }

  function botPos(t) {
    var x = BASE_X, y = BASE_Y, dir = 1, running = false, rot = 0
    if (t >= 6.7 && t < 7.4) { x = BASE_X + 420 * outCubic((t - 6.7) / 0.7); running = true; rot = 7 }
    else if (t >= 7.4 && t < 7.7) x = BASE_X + 420
    else if (t >= 7.7 && t < 8.5) { x = BASE_X + 420 - 420 * inOutQuad((t - 7.7) / 0.8); running = true; dir = -1; rot = -3 }
    return { x: x, y: y, running: running, rot: rot }
  }

  function botState(t) {
    var s = { emote: "", frame: Math.floor(t / 0.3), working: true, waiting: false, legFrame: 0, lookDir: 0, food: "pizza", christmas: false, newYear: false, hurt: 0 }
    if (t >= 6.6) s.working = false
    if (t >= 8.9 && t < 10.9) { s.emote = "coffee"; s.frame = Math.floor((t - 8.9) / 0.3) }
    else if (t >= 10.9 && t < 13.0) { s.emote = "eat"; s.frame = Math.floor((t - 10.9) / 0.22) }
    else if (t >= 13.2 && t < 15.0) { s.emote = "pet"; s.frame = Math.floor((t - 13.2) / 0.3) }
    else if (t >= 15.0 && t < 17.6) { s.emote = "party"; s.frame = Math.floor((t - 15.0) / 0.3) }
    else if (t >= 17.6 && t < 19.5) { s.emote = "sleep"; s.frame = Math.floor((t - 17.6) / 0.4) }
    else if (t >= 19.5) { s.emote = "wave"; s.frame = Math.floor((t - 19.5) / 0.3) }
    else if (t >= 9.0 && t < 12.0) s.lookDir = 0
    return s
  }

  function drawBuddy(t, x, y, scale, s, rot, shake, jump) {
    var HW = 118, HH = 98
    ctx.save()
    ctx.translate(x + shake * scale, y - jump * scale)
    ctx.translate(HW / 2 * scale, HH * scale)
    ctx.rotate((rot - 8 * s.hurt) * Math.PI / 180)
    ctx.scale(scale * (1 + 0.12 * s.hurt), scale * (1 - 0.14 * s.hurt))
    ctx.translate(-HW / 2, -HH)
    BotArt.drawBot(ctx, s)
    ctx.restore()
  }

  function speech(t, bx, by) {
    var all = bubbles.slice()
    for (var i = 0; i < cracks.length && i < hitLines.length; i++) all.push([cracks[i] + 0.05, Math.min(cracks[i + 1] || 99, cracks[i] + 1.2) , hitLines[i]])
    for (var j = 0; j < all.length; j++) {
      var b = all[j]
      if (t < b[0] || t > b[1]) continue
      var a = fade(t, b[0], b[1], 0.12), k = 0.9 + 0.1 * outCubic(clamp((t - b[0]) / 0.15, 0, 1))
      ctx.save()
      ctx.font = "bold 46px " + FONT
      var tw = ctx.measureText(b[2]).width, w = Math.min(860, tw + 70), h = 96
      var x = clamp(bx - 10, 40, W - 40 - w), y = by - 40
      ctx.globalAlpha = a
      ctx.translate(x + w / 2, y + h)
      ctx.scale(k, k)
      ctx.translate(-(x + w / 2), -(y + h))
      rrect(x, y, w, h, 28); ctx.fillStyle = "#fffaf3"; ctx.fill()
      ctx.lineWidth = 5; ctx.strokeStyle = "#2a1a14"; ctx.stroke()
      ctx.fillStyle = "#2a1a14"; ctx.textAlign = "center"
      ctx.fillText(b[2], x + w / 2, y + 64)
      ctx.restore()
    }
  }

  function cursor(x, y, press) {
    ctx.save()
    ctx.translate(x, y); ctx.scale(press ? 2.0 : 2.3, press ? 2.0 : 2.3)
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 22); ctx.lineTo(6, 17); ctx.lineTo(10, 26); ctx.lineTo(14, 24); ctx.lineTo(10, 15); ctx.lineTo(17, 15); ctx.closePath()
    ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = "#000000"; ctx.stroke()
    ctx.restore()
  }

  function interactions(t, bx, by) {
    // cup and plate appear on hover; the cursor clicks them
    if (t >= 8.6 && t < 11.4) {
      var a = fade(t, 8.6, 11.4, 0.2)
      ctx.save(); ctx.globalAlpha = a
      ctx.save(); ctx.translate(bx, by); ctx.scale(S, S)
      BotArt.drawPlate(ctx, 96, 22, 1); BotArt.drawCup(ctx, 98, 0, 1)
      ctx.restore(); ctx.restore()
      var cup = { x: bx + 108 * S, y: by + 10 * S }, plate = { x: bx + 107 * S, y: by + 32 * S }
      var p
      if (t < 8.9) { var k = outCubic((t - 8.6) / 0.3); p = { x: 980 + (cup.x - 980) * k, y: 1100 + (cup.y - 1100) * k } }
      else if (t < 10.6) p = cup
      else if (t < 10.9) { var k2 = inOutQuad((t - 10.6) / 0.3); p = { x: cup.x, y: cup.y + (plate.y - cup.y) * k2 } }
      else p = plate
      var press = (t >= 8.88 && t < 9.02) || (t >= 10.88 && t < 11.02)
      cursor(p.x, p.y, press)
    }
    // petting: cursor wiggles over his head
    if (t >= 13.0 && t < 15.0) {
      var w = Math.sin((t - 13.0) * 16) * 110
      cursor(bx + 59 * S + w, by + 50 * S, false)
    }
  }

  function endCard(t) {
    if (t < 19.3) return
    var a = clamp((t - 19.3) / 0.5, 0, 1)
    ctx.save()
    ctx.globalAlpha = a
    var s = botState(t)
    var jump = jumpAt(t, [19.6])
    drawBuddy(t, W / 2 - 59 * 6.5, 560, 6.5, s, 0, 0, jump)
    ctx.textAlign = "center"
    ctx.fillStyle = "#e8875f"; ctx.font = "bold 150px " + FONT
    ctx.fillText("Whip Buddy", W / 2, 1330)
    ctx.fillStyle = "#f5efe9"; ctx.font = "bold 62px " + FONT
    ctx.fillText("Free & open source", W / 2, 1450)
    ctx.fillStyle = "#b9aea6"; ctx.font = "52px " + FONT
    ctx.fillText("Windows · macOS · Linux", W / 2, 1540)
    rrect(90, 1640, 900, 110, 30); ctx.fillStyle = "#2a221d"; ctx.fill()
    ctx.fillStyle = "#f5efe9"; ctx.font = "bold 40px \"Liberation Mono\", monospace"
    ctx.fillText("github.com/Wevve-T3Code/whip-buddy", W / 2, 1708)
    ctx.restore()
  }

  window.DURATION = DURATION
  window.FPS = FPS
  window.renderFrame = function (i) {
    var t = i / FPS
    stepWhip(t)
    background(t)
    if (t < 19.8) {
      ctx.save()
      ctx.globalAlpha = t < 19.5 ? 1 : clamp(1 - (t - 19.5) / 0.3, 0, 1)
      caption(t)
      appWindow(t)
      var p = botPos(t), s = botState(t), hs = hurtAt(t)
      s.hurt = hs.hurt
      if (p.running) s.legFrame = Math.floor(t / 0.09) % 2
      var jump = jumpAt(t, [15.05, 16.1, 17.0])
      drawBuddy(t, p.x, p.y, S, s, p.rot, hs.shake, jump)
      // snooze dims the room
      interactions(t, p.x, p.y)
      speech(t, p.x, p.y)
      if (whip) { ctx.save(); ctx.scale(WS, WS); Whip.draw(whip, ctx); ctx.restore() }
      ctx.restore()
    }
    endCard(t)
    return canvas.toDataURL("image/png")
  }
})()
