// Draws the pixel buddy. Coordinates are in "holder" space: 118 x 98 px,
// body starts at (3, 38), one pixel block is 8 px.
(function (g) {
  var BODY = "#d97757"
  var EYE = "#1a1a1a"

  // s: { hurt, emote, frame, working, waiting, legFrame, lookDir, food, christmas, newYear }
  function drawBot(ctx, s) {
    var hurt = s.hurt > 0.3
    var e = s.emote, f = s.frame
    var u = 8, ox = 3, oy = 38
    var working = s.working && !hurt && (e === "" || e === "look")
    var party = !hurt && e === "party", stretch = !hurt && e === "stretch"
    function px(c, r, col) { ctx.fillStyle = col; ctx.fillRect(ox + c * u, oy + r * u, u, u) }
    function part(c, r, x0, y0, w, h, col) { ctx.fillStyle = col; ctx.fillRect(ox + (c + x0) * u, oy + (r + y0) * u, w * u, h * u) }

    for (var c = 1; c <= 10; c++) for (var r = 0; r <= 4; r++) px(c, r, BODY)
    // left arm
    if (party || stretch) { px(0, 0, BODY); px(0, 1, BODY); if (stretch) px(0, -1, BODY) }
    else if (working && f % 2 === 1) { px(0, 3, BODY); px(0, 4, BODY) }
    else { px(0, 2, BODY); px(0, 3, BODY) }
    // right arm: waves, holds the coffee up, types
    if (party || stretch) {
      px(11, 0, BODY); px(11, 1, BODY); if (stretch) px(11, -1, BODY)
    } else if (working) {
      if (f % 2 === 0) { px(11, 3, BODY); px(11, 4, BODY) } else { px(11, 2, BODY); px(11, 3, BODY) }
    } else if (!hurt && e === "wave") {
      if (f % 2 === 0) { px(11, 0, BODY); px(11, 1, BODY) } else { px(11, 1, BODY); px(12, 1, BODY); px(12, 0, BODY) }
    } else if (!hurt && e === "eat") {
      px(11, 3, BODY); px(11, 4, BODY)
    } else if (!hurt && e === "coffee") {
      px(11, 1, BODY); px(11, 2, BODY)
    } else {
      px(11, 2, BODY); px(11, 3, BODY)
    }
    var legs = [2, 4, 7, 9]
    for (var i = 0; i < legs.length; i++) {
      var step = s.legFrame === 1 ? (i % 2 === 0 ? 1 : -1) : 0
      px(legs[i], 5, BODY); px(legs[i] + step, 6, BODY)
    }

    // eyes
    if (hurt) {
      px(3, 1, EYE); px(4, 2, EYE); px(3, 3, EYE)
      px(8, 1, EYE); px(7, 2, EYE); px(8, 3, EYE)
      px(12, -2, "#7fd1ff"); px(12, -1, "#7fd1ff"); px(13, -1, "#7fd1ff")
    } else if (working) {
      part(3, 1, 0, 0.7, 1, 1.1, EYE); part(8, 1, 0, 0.7, 1, 1.1, EYE)
    } else if (e === "sleep" || e === "yawn" || stretch || (e === "coffee" && f % 6 >= 3)) {
      part(2, 2, 0, 0.3, 2, 0.45, EYE); part(8, 2, 0, 0.3, 2, 0.45, EYE)
      if (e === "yawn") { px(5, 3, "#5a2a1a"); px(6, 3, "#5a2a1a") }
    } else if (e === "happy" || party || e === "pet" || e === "eat") {
      px(2, 2, EYE); px(3, 1, EYE); px(4, 2, EYE)
      px(7, 2, EYE); px(8, 1, EYE); px(9, 2, EYE)
    } else if (e === "grumpy") {
      part(3, 2, 0, 0.45, 1, 0.55, EYE); part(8, 2, 0, 0.45, 1, 0.55, EYE)
      part(2, 1, 0, 0.1, 1, 0.4, EYE); part(3, 1, 0, 0.5, 1, 0.4, EYE)
      part(9, 1, 0, 0.1, 1, 0.4, EYE); part(8, 1, 0, 0.5, 1, 0.4, EYE)
    } else if (e === "hungry") {
      px(3, 0, EYE); px(3, 1, EYE); px(8, 0, EYE); px(8, 1, EYE)
    } else if (e === "look") {
      var dx = (f % 4 < 2) ? -1 : 1
      px(3 + dx, 1, EYE); px(3 + dx, 2, EYE)
      px(8 + dx, 1, EYE); px(8 + dx, 2, EYE)
    } else {
      // looks towards the window you are working in
      var ld = s.lookDir
      px(3 + ld, 1, EYE); px(3 + ld, 2, EYE)
      px(8 + ld, 1, EYE); px(8 + ld, 2, EYE)
    }

    // coffee mug with steam
    if (!hurt && e === "coffee") {
      var mug = "#f2efe9"
      px(12, 1, mug); px(12, 2, mug); px(13, 1, mug); px(13, 2, mug)
      part(12, 1, 0.15, 0, 1.7, 0.3, "#6b3e26")
      part(12 + (f % 2), -0.2 - (f % 2) * 0.5, 0.3, 0, 0.4, 0.9, "rgba(220,225,230,0.8)")
    }
    // laptop and thinking dots while you type in the followed app
    if (working) {
      part(3, 3, 0, 0.1, 6, 1.3, "#b9c1c9")
      part(2, 4, 0.5, 0.4, 7, 0.35, "#8d959e")
      part(5, 3, 0.7, 0.5, 0.6, 0.4, "#e8edf2")
      for (var d = 0; d < 3; d++) if (d <= f % 4) part(4 + d * 1.4, -1, 0.3, 0.2, 0.5, 0.5, "#cfd8e3")
    }
    // exclamation mark when the AI waits for you
    if (s.waiting && !hurt && e !== "sleep") {
      var ex = f % 2 === 0 ? "#ffb347" : "#ffd27f"
      part(5, -3, 0.25, 0, 0.6, 1.4, ex); part(5, -1, 0.25, 0.1, 0.6, 0.5, ex)
    }
    // food in front of the mouth, chewing and crumbs
    if (!hurt && e === "eat") drawFood(ctx, s.food, Math.min(3, Math.floor(f / 3)), ox + 3.6 * u, oy + 2.9 * u, 1.7, u)
    if (!hurt && e === "eat") {
      if (f % 2 === 0) part(5, 2, 0, 0.35, 2, 0.55, "#5a2a1a")
      else part(5, 2, 0, 0.55, 2, 0.2, "#5a2a1a")
      var crumb = "#e3c27a"
      part(9 + (f % 3) * 0.5, 4 + (f % 4) * 0.6, 0, 0, 0.3, 0.3, crumb)
      part(7 + ((f + 2) % 3) * 0.4, 4.5 + ((f + 1) % 4) * 0.5, 0, 0, 0.25, 0.25, crumb)
    }
    // hungry: drool drop
    if (!hurt && e === "hungry") part(6, 3, 0.2, 0.3, 0.35, 0.8, "#7fd1ff")
    // blush and hearts while petting
    if (!hurt && e === "pet") {
      part(1, 3, 0.3, 0.1, 1.2, 0.6, "#f4a6a6"); part(8, 3, 0.5, 0.1, 1.2, 0.6, "#f4a6a6")
      ctx.fillStyle = "#ff5c8a"
      ctx.font = "bold 13px sans-serif"
      for (var hh = 0; hh < 2; hh++) {
        var hy = oy - 4 - ((f * 5 + hh * 11) % 22)
        ctx.fillText("♥", ox + (3 + hh * 5 + (f % 2)) * u, hy)
      }
    }
    // confetti
    if (party) {
      var cols = ["#ff6b6b", "#ffd166", "#06d6a0", "#4cc9f0", "#b388ff"]
      for (var k = 0; k < 10; k++) {
        var cx = ((k * 37 + f * 11) % 15) - 1, cy = -4 + ((k * 23 + f * 7) % 5)
        part(cx, cy, 0.2, 0.2, 0.45, 0.45, cols[k % cols.length])
      }
    }
    // hats: Christmas or New Year's Eve
    if (s.christmas) {
      var red = "#d62828", white = "#f5f5f5"
      for (var hc = 2; hc <= 9; hc++) part(hc, -1, 0, 0.2, 1, 0.8, white)
      for (var r1 = 3; r1 <= 8; r1++) px(r1, -2, red)
      for (var r2 = 4; r2 <= 7; r2++) px(r2, -3, red)
      px(7, -4, red); px(8, -4, red)
      part(9, -4, 0.1, 0.1, 0.8, 0.8, white)
    } else if (s.newYear) {
      var pc = ["#ff6b6b", "#ffd166", "#4cc9f0"]
      for (var hr = 0; hr < 3; hr++) part(4 + hr * 0.5, -1 - hr, 0, 0, 3 - hr, 1, pc[hr])
      part(5.25, -4, 0.2, 0.2, 0.6, 0.6, "#ffffff")
    }
    // floating Zzz
    if (e === "sleep") {
      ctx.fillStyle = "#cfd8e3"
      ctx.font = "bold " + (11 + (f % 3) * 2) + "px monospace"
      var zy = oy - 6 - (f % 3) * 7
      ctx.fillText("z", ox + 11 * u, zy)
      if (f % 3 >= 1) ctx.fillText("Z", ox + 12.5 * u, zy - 10)
    }
  }

  // food item, shrinking with every bite; (x, y) top left, k = scale
  function drawFood(ctx, kind, bites, x, y, k, u) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(k, k)
    function fp(x0, y0, w, h, col) { ctx.fillStyle = col; ctx.fillRect(x0 * u, y0 * u, w * u, h * u) }
    if (kind === "pizza") {
      fp(0, 0, 2 - bites * 0.4, 0.5, "#e9b44c")
      fp(0.2, 0.5, 1.6 - bites * 0.4, 0.6, "#f4d35e")
      fp(0.4, 0.6, 0.35, 0.35, "#d62828"); fp(1.1, 0.75, 0.3, 0.3, "#d62828")
      fp(0.6, 1.1, 0.8 - bites * 0.2, 0.5, "#f4d35e")
    } else if (kind === "donut") {
      fp(0, 0.1, 1.9, 1.7, "#c98b4f")
      fp(0.1, 0.1, 1.7, 1.0, "#ff8fb1")
      fp(0.72, 0.62, 0.5, 0.5, BODY)
      fp(0.3, 0.3, 0.2, 0.2, "#ffd166"); fp(1.3, 0.35, 0.2, 0.2, "#4cc9f0")
      if (bites > 0) fp(1.9 - bites * 0.45, 0, bites * 0.45, 0.6, BODY)
    } else if (kind === "apple") {
      fp(0.1, 0.3, 1.7 - bites * 0.35, 1.5, "#d62828")
      fp(0.8, 0, 0.25, 0.4, "#6b3e26"); fp(1.0, -0.05, 0.5, 0.3, "#2a9d4b")
      if (bites > 0) fp(1.8 - bites * 0.35, 0.5, 0.3, 1.0, "#fff3d6")
    } else if (kind === "burger") {
      fp(0, 0, 2 - bites * 0.4, 0.55, "#d9902f")
      fp(0, 0.55, 2 - bites * 0.4, 0.25, "#2a9d4b")
      fp(0, 0.8, 2 - bites * 0.4, 0.35, "#6b3e26")
      fp(0, 1.15, 2 - bites * 0.4, 0.45, "#d9902f")
    } else {
      fp(0.1, 0.2, 1.7 - bites * 0.35, 1.5, "#d6a461")
      fp(0.4, 0.5, 0.3, 0.3, "#5a3520"); fp(1.1, 1.0, 0.3, 0.3, "#5a3520")
    }
    ctx.restore()
  }

  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath()
    ctx.moveTo(x + r, y)
    ctx.arcTo(x + w, y, x + w, y + h, r)
    ctx.arcTo(x + w, y + h, x, y + h, r)
    ctx.arcTo(x, y + h, x, y, r)
    ctx.arcTo(x, y, x + w, y, r)
    ctx.closePath()
  }

  // coffee cup button, 20 x 20 at (x, y)
  function drawCup(ctx, x, y, alpha) {
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(x, y)
    rrect(ctx, 3, 6, 11, 11, 2); ctx.fillStyle = "#f2efe9"; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = "#2a1a14"; ctx.stroke()
    ctx.fillStyle = "#6b3e26"; ctx.fillRect(4, 7, 9, 3)
    rrect(ctx, 13, 9, 5, 5, 2); ctx.lineWidth = 2; ctx.strokeStyle = "#f2efe9"; ctx.stroke()
    ctx.fillStyle = "rgba(207,216,227,0.8)"; ctx.fillRect(6, 1, 2, 4)
    ctx.fillStyle = "rgba(207,216,227,0.6)"; ctx.fillRect(10, 0, 2, 4)
    ctx.restore()
  }

  // plate with a donut, 22 x 20 at (x, y)
  function drawPlate(ctx, x, y, alpha) {
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.translate(x, y)
    rrect(ctx, 1, 12, 20, 5, 2.5); ctx.fillStyle = "#f2efe9"; ctx.fill(); ctx.lineWidth = 1; ctx.strokeStyle = "#2a1a14"; ctx.stroke()
    rrect(ctx, 5, 4, 12, 10, 5); ctx.fillStyle = "#c98b4f"; ctx.fill()
    rrect(ctx, 6, 4, 10, 6, 4); ctx.fillStyle = "#ff8fb1"; ctx.fill()
    rrect(ctx, 9.5, 7, 3, 3, 1.5); ctx.fillStyle = "#2a1a14"; ctx.fill()
    ctx.fillStyle = "#ffd166"; ctx.fillRect(7, 5, 2, 1.5)
    ctx.fillStyle = "#4cc9f0"; ctx.fillRect(13, 6, 2, 1.5)
    ctx.restore()
  }

  g.BotArt = { drawBot: drawBot, drawCup: drawCup, drawPlate: drawPlate }
})(typeof window !== "undefined" ? window : globalThis)
