# Whip Buddy

![Whip Buddy in different moods](docs/preview.png)

**Your AI agent is thinking way too long? Whip the little guy.**

Whip Buddy is a tiny pixel coworker who sits next to your chats while your AI writes code. He types on his laptop while
you type, falls asleep when you don't, throws a party when the agent is done, and complains (loudly, in speech bubbles)
when you crack the whip. Give him coffee and pizza and he'll forgive you.

It started as a joke on my Linux desktop and turned into a little desktop pet for everyone. It's just for fun:
he never types anything into other apps and never sends anything over the internet.

Runs on **Windows, macOS and Linux**. Speaks **English and German**. *(Deutsch weiter unten.)*

## What he does

- **Whip:** click him (or the tray icon) to grab a whip with real rope physics. Swing the mouse fast: *crack!* He flinches,
  complains and sometimes runs away, then comes back. Click once to drop the whip.
- **Lives where you want him:** everywhere, or only inside one app (T3 Code, VS Code, Cursor, a terminal, or any app you name).
  He hides when you switch to another app.
- **Personality:** mood goes down when whipped and recovers over time. He drinks coffee, yawns at night, gets grumpy,
  looks around, waves.
- **Sleeps** when you're away for a minute and wakes up when you return.
- **Watches what you do** (rarely comments): YouTube, other AIs, GitHub, music, chat apps …
  Window titles stay on your computer and are never sent anywhere.
- **Coffee and food:** hover over him, click the cup or the plate. He gets hungry while you work.
- **Petting:** move the mouse back and forth over him.
- **AI status (T3 Code):** types on his laptop while you type, sleeps when you don't, shows "!" when an agent waits for you, and throws a party when it's done.
- **Break reminder** after ~50 minutes in a row, **daily stats** when you hover, a Santa hat in December.
- Drag him anywhere; he remembers the spot. When the app shares the screen with another window (tiled side by side),
  he moves to a top corner so he doesn't sit on your chat input, and remembers a separate spot for that.

## Install

Download the file for your system from [Releases](../../releases/latest):

| System | File |
|---|---|
| Windows | `Whip-Buddy-Setup-x.y.z.exe` (installer) or `Whip-Buddy-x.y.z-portable.exe` |
| macOS | `Whip-Buddy-x.y.z-universal.dmg` (Intel + Apple Silicon) |
| Linux | `Whip-Buddy-x.y.z.AppImage` (make it executable and run it) or `whip-buddy_x.y.z_amd64.deb` |

(Builds are not code-signed: on Windows click "More info" → "Run anyway"; on macOS right-click → "Open" the first time.
To let him see which window is in front on macOS, allow **System Settings → Privacy & Security → Accessibility**.)

Run from source (Node.js 22+):

```sh
git clone https://github.com/Wevve-T3Code/whip-buddy
cd whip-buddy
npm install
npm start
```

## Choose where he appears

Tray icon → **Where should he live?** → *Everywhere*, *T3 Code*, *VS Code*, *Cursor*, *Claude (desktop app)*, *Browser*, *Terminal*.

Any other app works too: set `"follow"` in the settings file to a part of the app's name or window title
(for example `"obsidian"`, `"figma"`, `"slack"`), or run:

```sh
whip-buddy --cmd=follow --arg=obsidian     # only in Obsidian
whip-buddy --cmd=follow --arg=always       # everywhere
```

Settings file:
- Windows: `%APPDATA%\whip-buddy\settings.json`
- macOS: `~/Library/Application Support/whip-buddy/settings.json`
- Linux: `~/.config/whip-buddy/settings.json`

### Let your AI set it up

Using an AI agent (Claude Code, Codex, Cursor …)? Just tell it:

> "Install Whip Buddy from github.com/Wevve-T3Code/whip-buddy"

It first asks you where he should appear (**T3 Code, VS Code, browser, Claude desktop app** or everywhere),
which language you want and whether he should start at login. Then it installs everything.
The steps for the AI are in [AGENTS.md](AGENTS.md).

Installed by hand? On the first start he asks you the same question in a small window.

## Commands

The running app accepts commands from a second call, handy for keyboard shortcuts:

```sh
whip-buddy --cmd=grab        # grab / drop the whip
whip-buddy --cmd=toggle      # show / hide
whip-buddy --cmd=coffee | feed | pet | celebrate | stats | flee | crack
whip-buddy --cmd=emote --arg=coffee|grumpy|happy|wave|look|yawn|sleep|party|stretch|hungry
whip-buddy --cmd=follow --arg=<app>
whip-buddy --cmd=lang --arg=de|en|auto
whip-buddy --cmd=quit
```

(From source: `npx electron . --cmd=grab`.)

## Platform notes

| | Active window detection | Notes |
|---|---|---|
| Windows 10/11 | ✅ (PowerShell + user32) | |
| macOS | ✅ (needs Accessibility permission) | without it he stays on the desktop |
| Linux X11 | ✅ (`xprop`, `xwininfo`) | needs a compositor for transparency |
| Linux Hyprland | ✅ (`hyprctl`) | window rules are added automatically |
| Linux Sway | ✅ (`swaymsg`) | |
| GNOME / KDE on Wayland | ❌ | these desktops don't tell apps which window is active, so he stays on the desktop ("Everywhere") |

On Linux Wayland the app runs through XWayland, because only there can it place its own windows.

## Build

```sh
npm run dist:linux   # AppImage + deb
npm run dist:win     # NSIS installer + portable exe (run on Windows)
npm run dist:mac     # universal dmg (run on macOS)
```

GitHub Actions (`.github/workflows/build.yml`) builds all three on every push and attaches the installers to the release on every `v*` tag.

## Privacy

Everything stays on your computer. No network access, no telemetry. The AI status comes from reading T3 Code's
local database read-only (`~/.t3/userdata/statev2.sqlite`), if it exists.

## Credits & license

MIT. Whip physics and crack sounds from [badclaude](https://github.com/VibeWhip/badclaude) (MIT), see [NOTICE.md](NOTICE.md).
Not affiliated with Anthropic or T3 Code.

---

## Deutsch

**Deine KI braucht mal wieder ewig? Dann gib dem Kleinen die Peitsche.**

Whip Buddy ist ein kleiner Pixel-Mitarbeiter, der neben deinen Chats sitzt, während deine KI programmiert. Er tippt mit,
solange du tippst, schläft ein, wenn du nicht tippst, zeigt "!", wenn ein Agent auf dich wartet, feiert, wenn er fertig ist, und beschwert sich in Sprechblasen,
wenn die Peitsche knallt. Mit Kaffee und Pizza verzeiht er dir alles. Nur zum Spaß: Er tippt nie etwas in andere
Programme und schickt nichts ins Internet.

- **Installieren:** Datei für dein System unter [Releases](../../releases) herunterladen (siehe Tabelle oben).
- **Sprache:** Tray-Symbol → *Sprache* → Deutsch (oder `--cmd=lang --arg=de`).
- **Wo er auftaucht:** Tray-Symbol → *Wo soll er sein?* → *Überall* oder nur in einer App (T3 Code, VS Code, Browser, Claude …).
  Jede andere App geht auch: `--cmd=follow --arg=obsidian` oder `"follow"` in der `settings.json` setzen.
- **Sag es einfach deiner KI:** „Installiere Whip Buddy von github.com/Wevve-T3Code/whip-buddy“. Sie fragt dich zuerst,
  wo er sein soll (**T3 Code, VS Code, Browser, Claude-Desktop-App** oder überall), welche Sprache und ob er beim
  Anmelden starten soll. Selbst installiert? Dann fragt er dich beim ersten Start in einem kleinen Fenster.
- **Bedienung:** Klick auf ihn = Peitsche nehmen, schnell schwingen = Knall, einmal klicken = fallen lassen.
  Ziehen = verschieben. Ist das Fenster neben einem anderen gekachelt, sitzt er oben in der Ecke statt vor dem Chat. Drüberfahren = Tasse und Teller. Maus hin und her = streicheln.
