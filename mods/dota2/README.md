# Roselt Calculator for Dota 2

This is a solo custom game. You do not need to play a match, choose a team, or pick a hero.

## Play through Arcade

1. Subscribe to [Roselt Calculator on the Steam Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=3860242059) and wait for the download to finish.
2. Start Dota 2 normally from Steam and open **Arcade → Library → Roselt Calculator**.
3. If the button says **Update**, click it and wait for Steam to finish. If Dota says **Download Queued**, check **Steam → Downloads** for other Dota updates.
4. Click **Play Roselt Calculator**, then **Accept** when prompted. Dota can show a dark loading screen for a minute or longer. The calculator opens automatically once the map loads. There is no need to click **Lock + Start**.

The add-on uses Dota's small `test_basic` map and a silent target dummy. The calculator runs during pregame with the announcer disabled. It stops the pregame music and keeps the match from starting for seven days. This is why you may see a long timer if you hide the calculator. Dota's menus, loading screens and chat can still make sounds. Loading audio may take a few seconds to fade. Your normal volume settings are unchanged.

## Use the calculator

- Click the menu at top left to choose a mode. Settings is at the bottom.
- Choose **Settings → Preferences → Achievements**, then go back and open **Achievements** above Settings in the menu. The menu entry starts hidden. All 100 achievements progress silently, even while hidden. Progress lasts for the current session. These awards are separate from Steam achievements.
- Use `!copy` and then `!paste` in chat to reuse a number within this calculator session.
- Use the on-screen keypad for calculations. In Graphing, enter an expression with the keypad and click the blue Enter key. Click the expression to access analysis, color and line style. Turn on tracing and click the plot to sample points.
- Press Enter to open Dota chat. Type a command, then press Enter again to send it. Use `!undo`, `!redo` or `!paste 12.34` in calculator modes. Use `!plot sin(x)` to graph a function. Commands appear in game chat.
- Use `!hidecalculator` to hide the calculator and `!calculator` to bring it back. To leave, hide the calculator, click Dota's top-left up arrow, then **Disconnect** or the power icon. Dota may show a seasonal item or first-run prompt before the dashboard.

History, memory and preferences stay with the active session. Currency uses the bundled snapshot. Graph export and browser-specific keyboard shortcuts are outside the shared game interface.

## Launch for development

With Steam running and Dota 2 closed, run `./mods/dota2/launch.sh` from the repository. It opens a local game at 1920×1080. If Dota is already open and the developer console is enabled, enter `dota_launch_custom_game roselt_calculator test_basic` there. Wait for the map to load.

To run the [Workshop version](https://steamcommunity.com/sharedfiles/filedetails/?id=3860242059), wait for Steam to finish downloading the subscribed item. With Dota closed, use `./mods/dota2/launch.sh --workshop`. The equivalent Dota console command is `dota_launch_custom_game 3860242059 test_basic`.

Steam may prompt for your PIN or process Vulkan shaders first. The launch script uses `-insecure` for the solo custom game. Quit Dota and start it normally from Steam for regular matchmaking.

## Build and test on Linux

The build uses Python 3, Node.js, npm, rsvg-convert, Proton and the same Windows Source 2 resource compiler as the [CS2 build](../cs2/README.md#rebuild). Only the compiled Panorama files, Dota Lua and addon resources ship in the VPK. Players do not need the build tools or CS2. Set `CALCULATOR_DOTA2_DIR` if Dota is installed outside the default Steam library.

Run `python3 mods/dota2/build.py` to install in `game/dota_addons/roselt_calculator/` and verify the local Workshop package in `.build-tools/dota2/workshop/`. Building does not upload anything. The title, description, links and images are in `mods/dota2/workshop/`.

Run `python3 mods/panorama/check_parity.py` to compare the CS2 and Dota layouts and controllers. The test checks the generated panels and runs the same actions against simulated game interfaces. It requires Python, Node.js, npm and `rsvg-convert`. It does not start either game or replace the installed addon.

For in-game checks run `python3 mods/dota2/build.py --smoke`, then `./mods/dota2/launch.sh -condebug`. Look for `Roselt smoke PASS` and five `Roselt layout` passes in `game/dota/console.log`. Quit Dota and run the normal build again to remove the test driver. The test build never creates a Workshop package.
