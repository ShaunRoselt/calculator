# Roselt Calculator for Portal 2: Community Edition

## Play the map

1. Subscribe to [Roselt Calculator on the P2:CE Workshop](https://steamcommunity.com/sharedfiles/filedetails/?id=3861867615), wait for Steam to download it, then start **Portal 2: Community Edition**. On first launch the game may display its open beta notice.
2. Choose **Play → Singleplayer → Maps**.
3. Select **Roselt Calculator** and choose **Play**. A developer build is labeled **Local Install**.

The calculator fills the screen when the chamber loads. Press **Esc** to open P2:CE’s pause menu over your calculation. Press **Esc** again or choose **Resume Game** to continue calculating. Choose **Exit** to leave the map. No developer console, custom key bindings or separate app is required.

Use the top-left menu for Standard, Scientific, Graphing, Programmer, Date calculation, the 13 converters and Settings. Use the on-screen controls or the keyboard for numbers and basic arithmetic. **Enter** evaluates or plots. **Backspace** erases and **Delete** clears. In the numeric calculators **Ctrl+Z** and **Ctrl+Y** undo and redo. **Ctrl+C** and **Ctrl+V** use the calculator's own clipboard.

History, memory, preferences and achievement progress are local to P2:CE's Panorama storage. **Settings → Preferences → Achievements** shows the menu entry. All 100 achievements track silently even when the entry is hidden. They are separate from Steam achievements. Currency conversion uses the bundled sample rates.

## Build and install

Use the installed P2:CE game and its bundled VBSP and VPKEdit CLI, Python 3.10+, Node and npm, and `rsvg-convert`. Run these commands at the repository root with the game closed.

```sh
npm ci
python3 mods/p2ce/build.py --install
```

The default game folder is `~/.local/share/Steam/steamapps/common/Portal 2 Community Edition`. Set `P2CE_DIR` to the directory containing `bin` and `p2ce` for another Steam library. The build has been tested on Linux. The installer copies only the generated add-on into `p2ce/addons/roselt_calculator`. Rebuilding updates a packaged local copy with matching metadata. Move any previous loose copy outside the add-ons directory first. Remove that folder to uninstall. A local install does not create a Steam Workshop listing.

Without `--install`, the build stops at `.build-tools/p2ce/roselt_calculator`. Upload the entire folder, including `addon.kv3`, `.assets`, `pak01_dir.vpk` and `pak01_000.vpk`. Workshop discovers a loose BSP in the Maps menu but only mounts the VPK content at launch. Both the map and Panorama resources must be inside the archive. The map mounts on demand via the **Maps** menu.

## Gameplay HUD

The default build uses a full-screen Panorama HUD. The published Workshop item remains on its previous release until a new package is uploaded.

The [shared UI generator](../panorama/build_ui.py) builds the same controls used by CS2 and Dota 2. [layout.py](layout.py) adapts the layout and styles to Strata. A `panorama_screen` in the [map](build.py) runs [boot.js](boot.js), which creates the interactive HUD and a small input popup. The [controller](controller.js) connects the [keyboard](keyboard.js) and buttons to one [calculator session](../panorama/controller.js). It mirrors text and styles to the passive screen facing the camera.

**Esc** opens the native pause menu. Backtick opens the developer console when enabled. The controller hides the HUD and releases input while the game UI is open. P2:CE blurs the passive screen behind it. Resuming restores focus to the same HUD. Exiting the map removes the overlay and its key bindings.

The camera sees the full height of the [world screen](screen.json). The [background layout](background.js) centers the calculator and sizes it to the game’s aspect ratio. Changing video modes can resize the Panorama texture a frame later, so the controller checks both sizes while the pause menu or console is visible. The screen covers aspect ratios up to 2048:270 (about 7.59:1).

For UI development, `panorama_reload` checks loaded resources for changes. `panorama_reload force` reloads layouts even when the files are unchanged and can reset an unfinished calculation. Restart with the rebuilt add-on to test changes to the map or its packaged files.

## Checks

- Run `node --test test/p2ceHud.test.js` to check HUD startup, background sizing and cleanup.
- Start P2:CE and load the calculator before opening the game's Settings for the first time. Press **Esc → Settings → Video** and check that **Video**, **Rendering** and **Miscellaneous** appear. Opening Settings first can hide a conflict between the calculator's Source 2 placeholder `{s:text}` and P2:CE's `{s:Text}`.
- Run `python3 mods/panorama/check_parity.py` to compare both panel layouts with the Source 2 controls and exercise the generated controller, keyboard, pause and console handling. Set `ROSELT_CHAMBER_REFERENCE` to a temporary JSON path for the extended replay.
- For an in-game test, run `python3 mods/p2ce/build.py --smoke --install`, launch the game at 1920×1080 with `-condebug`, and play the map. Look for `Roselt smoke PASS 56` and five passing `Roselt layout` lines in `p2ce/console.log`. This build uses a temporary profile. Quit and run `python3 mods/p2ce/build.py --install` to restore the normal build.
- Enter a number and press **Esc**. Check that clicking behind the menu leaves the number unchanged and **Settings** opens normally. Change the aspect ratio in Video settings and check keypad and history alignment. Try both **Esc** and **Resume Game** to return to the calculation.
- With the developer console enabled, enter `6 × 7` without pressing equals. Open the console and close it with backtick. Repeat with **Esc** and the console’s **X** button. Alternate backtick and **Esc** rapidly, then close any open console or pause menu. Press **Enter** and check for 42.
- Exit to the main menu. Check for `Roselt HUD removed` and verify that pausing and resuming a regular map never shows the calculator. Launch the calculator again and check that each keypress enters one digit.

After uploading the normal package, move any local calculator add-on outside the game, restart P2:CE after the Workshop download and use the Maps menu. With `-condebug`, check for the `auto_workshop` campaign, `Host_NewGame on map roselt_calculator` and `Roselt HUD ready`. Repeat the pause and console checks.
