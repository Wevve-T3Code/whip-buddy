# Installing Whip Buddy (for AI agents)

You were asked to install Whip Buddy for the user. Follow these steps.

## 1. Ask first

Before you download anything, ask the user these questions (in their language), unless they already answered them:

1. **Where should he appear?** He only shows up while that app is in front:
   - **T3 Code** → `t3code`
   - **VS Code** → `vscode`
   - **Browser** (Chrome, Firefox, Edge, Safari, Brave, Arc …) → `browser`
   - **Claude desktop app** → `claude`
   - **Cursor** → `cursor`, **Terminal** → `terminal`
   - **Everywhere** (on the desktop all the time) → `always`
   - any other app: a part of its name or window title, e.g. `obsidian`
2. **Language:** German (`de`), English (`en`) or automatic (`auto`).
3. **Start at login?** yes / no

If your tool can show choices (for example a question dialog with options), use it.

## 2. Write the settings before the first start

Write `settings.json` with the answers. When this file exists, the app does not ask again on its first start.

| System | Path |
|---|---|
| Windows | `%APPDATA%\whip-buddy\settings.json` |
| macOS | `~/Library/Application Support/whip-buddy/settings.json` |
| Linux | `~/.config/whip-buddy/settings.json` |

```json
{ "follow": "t3code", "lang": "de", "sound": true }
```

If a `settings.json` already exists, only change `follow` and `lang` and keep the rest.

## 3. Download and install

Take the newest release from https://github.com/Wevve-T3Code/whip-buddy/releases/latest
(`gh release download --repo Wevve-T3Code/whip-buddy --pattern '<file>'` works too):

| System | File | Install |
|---|---|---|
| Windows | `Whip-Buddy-Setup-<version>.exe` | run it (not signed: "More info" → "Run anyway") |
| macOS | `Whip-Buddy-<version>-universal.dmg` | open, drag to Applications, first start with right-click → Open |
| Linux (Debian/Ubuntu) | `whip-buddy_<version>_amd64.deb` | `sudo apt install ./whip-buddy_<version>_amd64.deb` |
| Linux (other) | `Whip-Buddy-<version>.AppImage` | e.g. to `~/.local/bin/whip-buddy`, `chmod +x`, run it |

On macOS tell the user to allow **System Settings → Privacy & Security → Accessibility** for Whip Buddy,
otherwise he cannot see which app is in front.

## 4. Start it and finish

- Start the app once.
- Start at login (if wanted): tell the user to tick **Start at login** in the tray menu,
  or create the autostart entry for their system yourself.
- Change the place later without restarting: `whip-buddy --cmd=follow --arg=<value>`, language: `--cmd=lang --arg=de|en|auto`.
- Tell the user: tray icon (or click on him) = grab the whip, hover = coffee and food.

Whip Buddy never types into other apps and sends nothing over the internet.
