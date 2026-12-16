// The buddy's brain: mood, emotes, reactions. Runs in the small bot window.
// The main process tells it which window is active, how long you have been
// idle, whether you are typing and whether an AI agent waits; it tells the
// main process where to put the window and what to say.
/* global Persona, BotArt, buddy */
(function () {
  // window layout: the 118 x 98 "holder" sits inside a slightly larger window
  // so that shaking, jumping and hats are not cut off
  var WIN_W = 140, WIN_H = 120, HX = 11, HY = 20, HOLDER_W = 118, HOLDER_H = 98
  var CUP = { x: 98, y: 0, w: 20, h: 20 }, PLATE = { x: 96, y: 22, w: 22, h: 20 }

  var canvas = document.getElementById("bot")
  var ctx = canvas.getContext("2d")
  var dpr = window.devicePixelRatio || 1
  canvas.width = WIN_W * dpr; canvas.height = WIN_H * dpr
  canvas.style.width = WIN_W + "px"; canvas.style.height = WIN_H + "px"

  var P = Persona.create("en")
  var S = {
    shown: true,
    botX: -1, botY: -1,          // position relative to the anchor; -1 = default spot
    cracks: 0, mood: 70, hunger: 20,
    statDay: todayKey(), activeSec: 0, cracksToday: 0, greetDay: ""
  }

  // what the main process reports
  var anchor = null              // { x, y, w, h } the followed window or the work area
  var targetFocused = false
  var targetName = ""
  var anyMode = false
  // own saved spot for "shares the screen" (tiled side by side) and normal
  var split = false, rightHalf = false, other = { x: -1, y: -1 }
  var activeName = "", activeTitle = "", activeBounds = null
  var idleSec = 0
  var agentRuns = 0, agentWaiting = 0, doneUnseen = false
  var userTyping = false, lastTypedAt = Date.now(), sleepFromIdle = false

  // live state
  var whipping = false
  var emote = "", emoteFrame = 0, emoteTimer = null
  var lastInteraction = Date.now(), lastSpoke = 0, lastFlee = 0
  var fleeing = false, returning = false, away = false, homeX = 0, homeY = 0
  var tween = null                // flee / return animation
  var hurtStart = -1, jumpStart = -1
  var legFrame = 0, dir = 1, lookDir = 0
  var hovered = false, hoverCup = false, hoverPlate = false
  var drag = null
  var foodKind = "donut"
  var flakes = []
  var visible = false
  var lastSeen = {}, lastWatchComment = 0, awayRule = null
  var streakStart = Date.now(), lastBreakNag = 0
  var wasIdle = false, wasLongIdle = false
  var pet = { lastX: -1, dir: 0, flips: 0, window: 0, lastTalk: 0 }

  function todayKey() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate() }
  function now() { return Date.now() }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
  function isIdle() { return idleSec >= 60 }
  function christmas() { var d = new Date(); return d.getMonth() === 11 && d.getDate() !== 31 }
  function newYear() { var d = new Date(); return (d.getMonth() === 11 && d.getDate() === 31) || (d.getMonth() === 0 && d.getDate() === 1) }
  function hurtValue() {
    if (hurtStart < 0) return 0
    var t = now() - hurtStart
    if (t < 40) return 1 - Math.pow(1 - t / 40, 3)
    if (t < 1040) return 1
    if (t < 1200) return 1 - (1 - Math.pow(1 - (t - 1040) / 160, 3))
    hurtStart = -1
    return 0
  }
  function busy() { return whipping || fleeing || returning || hurtValue() > 0.05 || (drag && drag.moved) }

  // ── position ────────────────────────────────────────────────────
  function defaultX() { return split ? (rightHalf ? (anchor ? anchor.w - HOLDER_W - 14 : 0) : 14) : 30 }
  function defaultY() { return split ? 46 : (anchor ? anchor.h - 130 : 0) }
  function setSplit(v) {
    if (v === split) return
    if (away) { S.botX = homeX; S.botY = homeY }
    settle()
    var cur = { x: S.botX, y: S.botY }
    S.botX = other.x; S.botY = other.y
    other = cur
    split = v
    save()
  }
  function relX() { return clamp(S.botX < 0 ? defaultX() : S.botX, 0, Math.max(0, anchor.w - HOLDER_W)) }
  function relY() { return clamp(S.botY < 0 ? defaultY() : S.botY, 0, Math.max(0, anchor.h - HOLDER_H)) }
  function holderScreen() { return { x: anchor.x + relX(), y: anchor.y + relY() } }

  var placed = { x: NaN, y: NaN }
  function place() {
    if (!anchor) return
    var h = holderScreen()
    var x = Math.round(h.x - HX), y = Math.round(h.y - HY)
    if (x !== placed.x || y !== placed.y) { placed.x = x; placed.y = y; buddy.place(x, y) }
  }

  function updateVisible() {
    var v = whipping || (S.shown && !!anchor && (targetFocused || fleeing || returning))
    if (v !== visible) { visible = v; buddy.setVisible(v); if (v) invalidate() }
  }

  // ── saving ──────────────────────────────────────────────────────
  function save() {
    var cx = away ? homeX : S.botX, cy = away ? homeY : S.botY
    buddy.save({
      x: split ? other.x : cx, y: split ? other.y : cy,
      tx: split ? cx : other.x, ty: split ? cy : other.y, shown: S.shown,
      cracks: S.cracks, mood: Math.round(S.mood), hunger: Math.round(S.hunger),
      day: S.statDay, activeSec: S.activeSec, cracksToday: S.cracksToday, greetDay: S.greetDay
    })
  }
  function rollDay() { var k = todayKey(); if (k !== S.statDay) { S.statDay = k; S.activeSec = 0; S.cracksToday = 0 } }

  // ── speaking ────────────────────────────────────────────────────
  function say(text) {
    if (!text) return
    lastSpoke = now()
    buddy.say(text)
  }

  // ── emotes ──────────────────────────────────────────────────────
  function interact() { lastInteraction = now(); if (emote !== "") endEmote() }

  // speak: true = always, false = never, otherwise sometimes (30 %)
  function startEmote(name, speak) {
    emote = name
    emoteFrame = 0
    var talk = speak === true || (speak !== false && Math.random() < 0.3 && now() - lastSpoke > 60000)
    var line = P.pick(P.L.emote[name] || [""])
    if (line && talk) say(line)
    clearTimeout(emoteTimer)
    var ms = P.durations[name]
    if (ms > 0) emoteTimer = setTimeout(endEmote, ms)
    if (name === "happy" || name === "party") jumpStart = now()
    invalidate()
  }
  function endEmote() { emote = ""; clearTimeout(emoteTimer); invalidate() }

  function celebrate(line) {
    if (emote !== "") endEmote()
    startEmote("party", false)
    say(line || P.pick(P.L.celebrate))
    // fall back asleep afterwards if you are still away
    if (isIdle() && !userTyping) setTimeout(function () { if (isIdle() && emote === "") { startEmote("sleep", false); sleepFromIdle = true } }, 3200)
  }

  // ── getting hit ─────────────────────────────────────────────────
  function hit() {
    var wasAsleep = emote === "sleep"
    interact()
    S.mood = Math.max(0, S.mood - 7)
    hurtStart = now()
    invalidate()
    if (wasAsleep) { say(P.pick(P.L.wake)); return }
    if (Math.random() < 0.25 && now() - lastFlee > 2500) { setTimeout(runAway, 450); return }
    if (now() - lastSpoke < 4000 || Math.random() < 0.4) return
    say(P.pick(P.L.hit[P.moodKey(S.mood)]))
  }

  function onCrack() {
    S.cracks++; rollDay(); S.cracksToday++
    playCrack()
    if (S.shown) hit()
  }

  var sounds = ["A", "B", "C", "D", "E"].map(function (n) { return "../../assets/sounds/" + n + ".wav" })
  var soundOn = true
  function playCrack() {
    if (!soundOn) return
    var a = new Audio(sounds[Math.floor(Math.random() * sounds.length)])
    a.volume = 0.9
    a.play().catch(function () {})
  }

  // ── running away and coming back ────────────────────────────────
  function animateTo(tx, ty, ms, ease, done) {
    var fx = relX(), fy = relY(), t0 = now()
    tween = { step: function () {
      var t = Math.min(1, (now() - t0) / ms), k = ease(t)
      S.botX = fx + (tx - fx) * k; S.botY = fy + (ty - fy) * k
      place()
      if (t >= 1) { tween = null; done() }
    } }
    invalidate()
  }
  function outCubic(t) { return 1 - Math.pow(1 - t, 3) }
  function inOutQuad(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2 }

  var returnTimer = null
  function runAway() {
    if (fleeing || !S.shown || !anchor || (drag && drag.moved)) return
    var maxX = anchor.w - HOLDER_W - 20, maxY = anchor.h - HOLDER_H - 20
    var tx = 0, ty = 0, fx = relX(), fy = relY()
    for (var k = 0; k < 12; k++) {
      tx = 20 + Math.random() * Math.max(1, maxX - 20)
      ty = 60 + Math.random() * Math.max(1, maxY - 60)
      if (Math.hypot(tx - fx, ty - fy) > 250) break
    }
    if (!away) { homeX = fx; homeY = fy; away = true }
    clearTimeout(returnTimer); returning = false
    S.botX = fx; S.botY = fy
    dir = tx > fx ? 1 : -1
    fleeing = true
    lastFlee = now()
    say(P.pick(P.L.flee))
    updateVisible()
    animateTo(tx, ty, Math.min(1100, 350 + Math.hypot(tx - fx, ty - fy) * 0.9), outCubic, function () {
      fleeing = false
      updateVisible()
      if (away) returnTimer = setTimeout(comeBack, 2500)
    })
  }
  function comeBack() {
    if (!away || fleeing || drag) return
    var fx = relX(), fy = relY()
    dir = homeX > fx ? 1 : -1
    returning = true
    updateVisible()
    animateTo(homeX, homeY, Math.min(2200, 500 + Math.hypot(homeX - fx, homeY - fy) * 1.6), inOutQuad, function () {
      returning = false
      away = false
      updateVisible()
      say(P.pick(P.L.back))
      save()
    })
  }
  // moved by hand: this is his new home
  function settle() { tween = null; clearTimeout(returnTimer); fleeing = false; returning = false; away = false }

  // ── coffee, food, petting ───────────────────────────────────────
  function feedCoffee() {
    interact()
    var before = S.mood
    S.mood = Math.min(100, S.mood + 30)
    startEmote("coffee", false)
    say(S.mood >= 100 && before < 100 ? P.pick(P.L.full) : P.pick(P.L.thanks))
    save()
  }
  function feedFood() {
    interact()
    var full = S.hunger < 5
    foodKind = P.pick(P.foods)
    S.hunger = Math.max(0, S.hunger - 45)
    S.mood = Math.min(100, S.mood + (full ? 5 : 15))
    startEmote("eat", false)
    say(full ? P.pick(P.L.fullFood) : P.pick(P.L.food[foodKind]))
    save()
  }
  function petMove(x) {
    restartStatsHover()
    var t = now()
    if (t - pet.window > 1500) { pet.flips = 0; pet.window = t }
    if (pet.lastX >= 0 && Math.abs(x - pet.lastX) > 3) {
      var d = x > pet.lastX ? 1 : -1
      if (pet.dir !== 0 && d !== pet.dir) pet.flips++
      pet.dir = d
    }
    pet.lastX = x
    if (pet.flips >= 3) { pet.flips = 0; pet.window = t; doPet() }
  }
  function doPet() {
    if (whipping || fleeing || returning || hurtValue() > 0.05) return
    clearTimeout(statsTimer)
    S.mood = Math.min(100, S.mood + 6)
    lastInteraction = now()
    if (emote === "sleep") { emoteFrame++; invalidate(); return }
    if (emote !== "pet") startEmote("pet", false)
    else { clearTimeout(emoteTimer); emoteTimer = setTimeout(endEmote, P.durations.pet); emoteFrame++ }
    if (now() - pet.lastTalk > 10000 && Math.random() < 0.5) { pet.lastTalk = now(); say(P.pick(P.L.pet)) }
    save()
  }

  // ── stats on hover ──────────────────────────────────────────────
  var statsTimer = null
  function restartStatsHover() { clearTimeout(statsTimer); statsTimer = setTimeout(function () { if (hovered && !busy()) showStats() }, 900) }
  function showStats() {
    var where = anyMode ? P.L.whereAny : P.L.whereApp(targetName)
    say(P.L.stats(P.formatDuration(S.activeSec), where, S.cracksToday, P.moodWord(S.mood), P.hungerWord(S.hunger)))
  }

  // ── the whip (drawn by a separate full-screen overlay window) ───
  function grab(x, y) {
    if (!S.shown) { S.shown = true; save() }
    if (!anchor) return
    var h = holderScreen()
    if (x === undefined) { x = h.x + HOLDER_W + 60; y = h.y + 20 }
    interact()
    whipping = true
    updateVisible()
    buddy.grab(x, y)
    if (Math.random() < 0.2) setTimeout(runAway, 450)
  }

  // ── what you are doing ──────────────────────────────────────────
  var watchTimer = null
  function onActive(a) {
    targetName = a.targetName || ""
    anyMode = !!a.anyMode
    if (a.own) return   // clicks on our own windows change nothing
    var wasFocused = targetFocused
    var changed = a.name !== activeName || a.title !== activeTitle
    activeName = a.name || ""; activeTitle = a.title || ""; activeBounds = a.bounds || null
    targetFocused = !!a.isTarget
    if (a.anchor) anchor = a.anchor
    rightHalf = !!a.rightHalf
    if (a.anchor) setSplit(!!a.split)
    if (activeBounds && anchor) {
      var wx = activeBounds.x + activeBounds.w / 2, bx = holderScreen().x + HOLDER_W / 2
      lookDir = Math.abs(wx - bx) < 120 ? 0 : (wx < bx ? -1 : 1)
    } else lookDir = 0
    place()
    updateVisible()
    if (changed) { clearTimeout(watchTimer); watchTimer = setTimeout(watch, 2000) }
    if (targetFocused && !wasFocused) setTimeout(greet, 1200)
    invalidate()
  }

  function watch() {
    if (isIdle() || busy() || emote === "sleep") return
    var seen = P.classify(activeName, activeTitle)
    // outside the followed app he is hidden: only remember what you did ...
    if (!targetFocused) { if (seen && seen.key !== "code") awayRule = seen; return }
    // ... and comment on it (rarely) when you are back
    var rule = awayRule || seen
    awayRule = null
    if (!rule) return
    var t = now()
    if (t - lastWatchComment < 180000) return
    if (lastSeen[rule.key] && t - lastSeen[rule.key] < 900000) return
    lastSeen[rule.key] = t
    if (Math.random() < 0.5) return
    lastWatchComment = t
    if (emote !== "") endEmote()
    startEmote(rule.emote, false)
    say(P.pick(P.L.watch[rule.key]))
  }

  function greet() {
    if (!targetFocused || busy()) return
    if (doneUnseen) { doneUnseen = false; celebrate(P.pick(P.L.doneLate)); return }
    var k = todayKey()
    if (S.greetDay === k) return
    S.greetDay = k
    if (emote === "sleep") endEmote()
    startEmote("wave", false)
    say(P.greeting(new Date().getHours()))
    save()
  }

  // ── idle: sleeps when you do nothing ────────────────────────────
  function onIdle(sec) {
    idleSec = sec
    var idle = isIdle(), longIdle = sec >= 300
    if (idle && !wasIdle) {
      if (!whipping && !fleeing && !returning && agentWaiting === 0) { startEmote("sleep", false); sleepFromIdle = true }
    } else if (!idle && wasIdle && emote === "sleep") {
      endEmote()
      if (sleepFromIdle) say(P.pick(P.L.backFromIdle))
      sleepFromIdle = false
    }
    if (!longIdle && wasLongIdle) streakStart = now()
    wasIdle = idle; wasLongIdle = longIdle
  }

  // ── typing: he types on his laptop while you type ───────────────
  // the main process sends true/false when it notices keys (and no cursor movement)
  function laptopTyping() { return userTyping && targetFocused && visible }
  function onTyping(v) {
    userTyping = !!v
    if (userTyping) {
      lastTypedAt = now()
      // a short nap (not from the 60 s idle rule) ends silently
      if (emote === "sleep" && !sleepFromIdle) endEmote()
    }
    invalidate()
  }
  // falls asleep after 20 s without typing, when nothing else is going on
  setInterval(function () {
    if (userTyping) lastTypedAt = now()
    if (!visible || userTyping || emote !== "" || busy() || agentWaiting > 0) return
    if (now() - lastTypedAt < 20000) return
    startEmote("sleep", false)
    sleepFromIdle = false
  }, 1000)

  // ── AI agent status (T3 Code) ───────────────────────────────────
  function onAgents(a) {
    var wasRuns = agentRuns, wasWaiting = agentWaiting
    agentRuns = a.runs || 0; agentWaiting = a.waiting || 0
    if (agentWaiting > wasWaiting && targetFocused && !busy()) say(P.pick(P.L.wait))
    if (wasRuns > 0 && agentRuns === 0) {
      if (targetFocused && !busy()) celebrate(P.pick(P.L.done))
      else doneUnseen = true
    }
    invalidate()
  }

  // ── timers ──────────────────────────────────────────────────────
  setInterval(function () {   // emote animation frames
    if (emote !== "" || laptopTyping() || agentWaiting > 0) { emoteFrame++; invalidate() }
  }, 300)
  setInterval(function () {   // running legs
    if (fleeing || returning) { legFrame = 1 - legFrame; invalidate() } else if (legFrame) { legFrame = 0; invalidate() }
  }, 90)
  setInterval(function () {   // snow in December
    if (!christmas() || !visible) { flakes = []; return }
    if (flakes.length < 7 && Math.random() < 0.3) flakes.push({ x: Math.random() * HOLDER_W, y: 0, s: 1 + Math.random() * 1.5 })
    for (var i = flakes.length - 1; i >= 0; i--) {
      flakes[i].y += flakes[i].s
      flakes[i].x += Math.sin((flakes[i].y + i * 13) / 9) * 0.6
      if (flakes[i].y > HOLDER_H) flakes.splice(i, 1)
    }
    invalidate()
  }, 120)
  setInterval(function () {   // active time today
    rollDay()
    if (targetFocused && !isIdle()) { S.activeSec += 10; if (S.activeSec % 120 === 0) save() }
  }, 10000)
  setInterval(function () {   // slowly gets hungry while you work
    if (targetFocused && !isIdle()) S.hunger = Math.min(100, S.hunger + 1)
  }, 120000)
  setInterval(function () {   // break reminder after ~50 minutes in a row
    var t = now()
    if (idleSec >= 300) return
    if (t - streakStart < 50 * 60000 || t - lastBreakNag < 50 * 60000) return
    if (!targetFocused || busy()) return
    lastBreakNag = t
    startEmote("stretch", false)
    say(P.pick(P.L.breakTime))
  }, 60000)
  ;(function idleLoop() {     // does something on his own now and then
    setTimeout(function () {
      S.mood += (65 - S.mood) * 0.15
      if (!busy() && emote === "") startEmote(P.chooseEmote(S.mood, now() - lastInteraction, new Date().getHours(), S.hunger))
      idleLoop()
    }, 60000 + Math.random() * 90000)
  })()

  // ── drawing ─────────────────────────────────────────────────────
  var frameQueued = false
  function invalidate() { if (!frameQueued) { frameQueued = true; requestAnimationFrame(frame) } }
  function frame() {
    frameQueued = false
    if (tween) tween.step()
    var hurt = hurtValue()
    var shake = 0, jump = 0
    if (hurtStart >= 0) {
      var ht = now() - hurtStart
      shake = ht < 30 ? 9 * ht / 30 : ht < 65 ? 9 - 17 * (ht - 30) / 35 : ht < 100 ? -8 + 12 * (ht - 65) / 35 : ht < 135 ? 4 - 4 * (ht - 100) / 35 : 0
    }
    if (jumpStart >= 0) {
      var jt = now() - jumpStart
      if (jt < 140) jump = 14 * outCubic(jt / 140)
      else if (jt < 300) jump = 14 * (1 - Math.pow((jt - 140) / 160, 2))
      else if (jt < 420) jump = 10 * outCubic((jt - 300) / 120)
      else if (jt < 560) jump = 10 * (1 - Math.pow((jt - 420) / 140, 2))
      else jumpStart = -1
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, WIN_W, WIN_H)
    ctx.translate(HX, HY)
    if (christmas()) {
      ctx.fillStyle = "rgba(255,255,255,0.85)"
      for (var i = 0; i < flakes.length; i++) ctx.fillRect(flakes[i].x, flakes[i].y, 3, 3)
    }
    ctx.save()
    ctx.translate(shake, -jump)
    ctx.translate(HOLDER_W / 2, HOLDER_H)
    var angle = -8 * hurt + (fleeing ? 7 * dir : (returning ? 3 * dir : 0))
    ctx.rotate(angle * Math.PI / 180)
    ctx.scale(1 + 0.12 * hurt, 1 - 0.14 * hurt)
    ctx.translate(-HOLDER_W / 2, -HOLDER_H)
    BotArt.drawBot(ctx, {
      hurt: hurt, emote: emote, frame: emoteFrame, working: laptopTyping(), waiting: agentWaiting > 0,
      legFrame: legFrame, lookDir: lookDir, food: foodKind, christmas: christmas(), newYear: newYear()
    })
    ctx.restore()
    if ((hovered || hoverCup || hoverPlate) && !whipping) {
      BotArt.drawPlate(ctx, PLATE.x, PLATE.y, hoverPlate ? 1 : 0.8)
      BotArt.drawCup(ctx, CUP.x, CUP.y, hoverCup ? 1 : 0.8)
    }
    if (tween || hurtStart >= 0 || jumpStart >= 0) invalidate()
  }

  // ── mouse ───────────────────────────────────────────────────────
  function inRect(r, x, y) { return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h }
  function local(e) { return { x: e.clientX - HX, y: e.clientY - HY } }
  function updateHover(e) {
    var p = local(e)
    var c = inRect(CUP, p.x, p.y), pl = inRect(PLATE, p.x, p.y)
    if (c !== hoverCup || pl !== hoverPlate) { hoverCup = c; hoverPlate = pl; invalidate() }
    canvas.style.cursor = drag && drag.moved ? "grabbing" : "pointer"
  }

  canvas.addEventListener("pointerenter", function () { hovered = true; restartStatsHover(); invalidate() })
  canvas.addEventListener("pointerleave", function () {
    hovered = false; hoverCup = hoverPlate = false; pet.lastX = -1; pet.dir = 0
    clearTimeout(statsTimer); invalidate()
  })
  canvas.addEventListener("pointerdown", function (e) {
    if (e.button !== 0 || whipping) return
    canvas.setPointerCapture(e.pointerId)
    var h = holderScreen()
    drag = { sx: e.screenX, sy: e.screenY, gx: e.screenX - h.x, gy: e.screenY - h.y, moved: false, local: local(e) }
  })
  canvas.addEventListener("pointermove", function (e) {
    updateHover(e)
    if (!drag) { petMove(e.clientX); return }
    if (!drag.moved && Math.abs(e.screenX - drag.sx) + Math.abs(e.screenY - drag.sy) < 6) return
    if (!drag.moved) { settle(); interact() }
    drag.moved = true
    S.botX = e.screenX - drag.gx - anchor.x
    S.botY = e.screenY - drag.gy - anchor.y
    place()
  })
  canvas.addEventListener("pointerup", function (e) {
    if (!drag) return
    var d = drag
    drag = null
    if (d.moved) { save(); return }
    if (inRect(CUP, d.local.x, d.local.y)) { feedCoffee(); return }
    if (inRect(PLATE, d.local.x, d.local.y)) { feedFood(); return }
    grab(e.screenX + 40, e.screenY - 30)
  })

  // ── messages from the main process ──────────────────────────────
  buddy.onInit(function (init) {
    P = Persona.create(init.lang)
    soundOn = init.sound !== false
    var d = init.state || {}
    if (typeof d.x === "number") S.botX = d.x
    if (typeof d.y === "number") S.botY = d.y
    if (typeof d.tx === "number") other.x = d.tx
    if (typeof d.ty === "number") other.y = d.ty
    if (typeof d.shown === "boolean") S.shown = d.shown
    if (typeof d.cracks === "number") S.cracks = Math.max(0, Math.floor(d.cracks))
    if (typeof d.mood === "number") S.mood = clamp(d.mood, 0, 100)
    if (typeof d.hunger === "number") S.hunger = clamp(d.hunger, 0, 100)
    if (d.day === todayKey()) {
      if (typeof d.activeSec === "number") S.activeSec = d.activeSec
      if (typeof d.cracksToday === "number") S.cracksToday = d.cracksToday
    }
    if (typeof d.greetDay === "string") S.greetDay = d.greetDay
    invalidate()
  })
  buddy.onSettings(function (s) {
    if (s.lang) P = Persona.create(s.lang)
    if (typeof s.sound === "boolean") soundOn = s.sound
    if (s.resetPosition) { settle(); S.botX = -1; S.botY = -1; other = { x: -1, y: -1 }; place(); save() }
  })
  buddy.onActive(onActive)
  buddy.onIdle(onIdle)
  buddy.onTyping(onTyping)
  buddy.onAgents(onAgents)
  buddy.onWhip(function (ev) {
    if (ev.type === "crack") onCrack()
    else if (ev.type === "near") {
      if (fleeing || now() - lastFlee < 4000 || !anchor) return
      var h = holderScreen()
      if (Math.hypot(ev.x - (h.x + HOLDER_W / 2), ev.y - (h.y + HOLDER_H / 2)) < 140 && Math.random() < 0.12) runAway()
    } else if (ev.type === "ended") { whipping = false; updateVisible(); save(); invalidate() }
  })
  buddy.onCommand(function (cmd, arg) {
    switch (cmd) {
      case "grab": if (whipping) buddy.dropWhip(); else grab(); break
      case "show": S.shown = true; updateVisible(); save(); break
      case "hide": S.shown = false; updateVisible(); save(); break
      case "toggle": S.shown = !S.shown; updateVisible(); save(); break
      case "flee": runAway(); break
      case "coffee": feedCoffee(); break
      case "feed": feedFood(); break
      case "pet": doPet(); break
      case "celebrate": celebrate(""); break
      case "stats": showStats(); break
      case "crack": onCrack(); break
      case "emote": if (P.durations[arg] !== undefined) startEmote(arg, true); break
    }
    buddy.reportStatus({
      shown: S.shown, visible: visible, emote: emote, mood: Math.round(S.mood), hunger: Math.round(S.hunger),
      cracks: S.cracks, today: S.cracksToday, target: targetFocused, agentRuns: agentRuns, waiting: agentWaiting
    })
  })
  buddy.ready()
})()
