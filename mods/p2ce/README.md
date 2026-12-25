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

## Implementation and checks

The map uses the [shared Source 1 room](../source1/room.py). An off-camera `panorama_screen` loads [boot.js](boot.js). P2:CE routes input to menu pages, so the calculator runs as a full-screen native pause menu page. On **Esc**, it restores the game’s normal page layout and passes the calculator controls to P2:CE’s background layer with input disabled. The game removes that layer when the menu closes.

Closing the developer console switches P2:CE back to gameplay before it closes the calculator page. The page saves the current calculation in both the paused and gameplay states. If another console close interrupts a pending reopen, the chamber replaces the request and keeps the saved calculation. The page handles **Esc** even before its first frame so the pause menu can still show the calculation behind it. Leaving the map clears the temporary session.

The [shared UI generator](../panorama/build_ui.py) builds the same controls used by CS2 and Dota 2. [layout.py](layout.py) translates unsupported CSS and isolates overlays from the page flow. The [controller](controller.js) connects P2:CE's menu lifecycle, storage and [key bindings](keyboard.js) to the [shared calculator](../panorama/controller.js).

- Run `node --test test/p2ceMenu.test.js` to check automatic opening, console returns, manual pauses and cancellation on map changes.
- Run `python3 mods/panorama/check_parity.py` to compare the generated game controllers and test keyboard handling. Set `ROSELT_CHAMBER_REFERENCE` to a temporary JSON path for the extended replay.
- For an in-game test, run `python3 mods/p2ce/build.py --smoke --install`, launch the game at 1920×1080 with `-condebug`, and play the map. Look for `Roselt smoke PASS 56` and five passing `Roselt layout` lines in `p2ce/console.log`. This build exercises the buttons with a temporary profile.
- Quit and run `python3 mods/p2ce/build.py --install` to restore the normal map. Enter a number and press **Esc**. Check that the game menu opens over the calculator, clicking behind the menu leaves the number unchanged, and **Settings** opens normally. Try both **Esc** and **Resume Game** to return to the full-screen calculation. Return to the main menu, open **Play** and verify that pausing and resuming a regular map never shows the calculator. Use the normal build for distribution.

- With the developer console enabled, enter `6 × 7` without pressing equals. Open the console over the calculator and close it with the console key. Repeat with **Esc** and the console’s **X** button. Alternate the console key and **Esc** rapidly, then close any open console or pause menu. Press **Enter** and check for 42. Check that **Esc** still opens the game menu over the calculator.

For Workshop verification, move any local calculator add-on outside the game, restart P2:CE after the download and use the Maps menu. With `-condebug`, check for the `auto_workshop` campaign, `Host_NewGame on map roselt_calculator` and `Roselt Calculator ready`. Calculate 6 × 7, open the pause menu and choose **Resume Game**. Check that 42 is still on screen and the keypad works immediately.
