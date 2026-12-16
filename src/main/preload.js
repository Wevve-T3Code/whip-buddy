// The only bridge between the windows and the main process.
const { contextBridge, ipcRenderer } = require("electron")

function on(channel) {
  return (cb) => ipcRenderer.on(channel, (_e, ...args) => cb(...args))
}

contextBridge.exposeInMainWorld("buddy", {
  // bot window
  ready: () => ipcRenderer.send("bot:ready"),
  place: (x, y) => ipcRenderer.send("bot:place", x, y),
  setVisible: (v) => ipcRenderer.send("bot:visible", v),
  say: (text) => ipcRenderer.send("bot:say", text),
  grab: (x, y) => ipcRenderer.send("whip:grab", x, y),
  dropWhip: () => ipcRenderer.send("whip:drop"),
  save: (state) => ipcRenderer.send("bot:save", state),
  reportStatus: (s) => ipcRenderer.send("bot:status", s),
  onInit: on("bot:init"),
  onSettings: on("bot:settings"),
  onActive: on("bot:active"),
  onIdle: on("bot:idle"),
  onTyping: on("bot:typing"),
  onAgents: on("bot:agents"),
  onWhip: on("bot:whip"),
  onCommand: on("bot:command"),
  // bubble window
  onBubble: on("bubble:show"),
  // whip overlay window
  whipEvent: (ev) => ipcRenderer.send("whip:event", ev),
  onWhipStart: on("whip:start"),
  onWhipDrop: on("whip:drop")
})
