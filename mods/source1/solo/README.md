# Roselt Calculator for Team Fortress 2 and Left 4 Dead 2

These are local, single-user maps. Neither package requires Electron, a server plugin or a separate calculator process. Only the local host controls the screen. A second player joining the same server could see the host's entries. Use a private local game. Dedicated servers have no local user.

## Open the calculator

Subscribe to **Roselt Calculator** on the game's Steam Workshop and let Steam finish downloading it before launching the game.

- **Team Fortress 2** — Open **Find a Game → Create Server**. Select **[UGC] roselt_calculator** near the bottom of the map list and choose **Local Network (LAN)**. On the **Game** tab, set the player limit to **1** and the time limit to **0**. Click **Start** and then **Skip Movie** if the projector appears. The map handles team and class selection.
- **Left 4 Dead 2** — Check that **Roselt Calculator** is enabled under **Add-ons**. Open **Play Campaign → Single Player → Campaign → Add-on Campaign**. Choose **Roselt Calculator**, click **Select**, then **Start Game**.

For local development, install the TF2 BSP in `tf/maps` or the L4D2 VPK in `left4dead2/addons` and restart the game. The local TF2 map is listed without the **[UGC]** prefix. You can also open either local map with `map roselt_calculator`. Move local copies out of the game before testing a Workshop subscription, including any loose L4D2 BSP in the maps directory. Building or installing a package does not publish it to Steam.

## Controls

| Action | Default control |
| --- | --- |
| Point and select | Move the mouse and left-click |
| Open the menu or go back | Tap right-click |
| Commands, expression entry and pointer speed | Hold right-click for just over half a second |
| Scroll | W and S, or drag a scrollbar |
| Undo and redo | A and D |
| Leave | Esc and disconnect |

Use a 16:9 display. The interface is designed for 1920 × 1080. The game converts look input to pointer motion. Check the mouse speed control if the cursor moves too fast or too slowly. These ports use a fixed camera and each game's simulation rate. Portal 2's motion blur and alternate-tick switches don't apply.

As in the Portal 2 chamber, History, Memory, preferences and achievement progress last for the map session. Turn on **Settings → Achievements** to show the menu entry. Tracking runs silently even while hidden. Dates and exchange rates use the same offline data as the chamber.

## Build

Use the [Source 1 prerequisites](../README.md) and [Portal 2 build setup](../../portal2/README.md). TF2 uses the Portal 2 compiler for the empty spawn room. L4D2 uses its own VBSP and VPK tools. Set `TF2_DIR`, `L4D2_DIR`, `PORTAL2_DIR` and `CALCULATOR_PROTON` for nonstandard installs. Run from the repository root with Pillow installed.

```sh
python3 mods/source1/solo/build_maps.py --install
```

Omit `--install` to build only. Select one target with `--game tf2` or `--game l4d2`. Use `--cached` only when the measured Portal 2 HUD is up to date. The build checks the embedded archives and produces the following files.

- `.build-tools/tf2/roselt_calculator.bsp` for the TF2 map uploader
- `.build-tools/l4d2/roselt_calculator.vpk` for the L4D2 add-on uploader

For an L4D2 release, first copy the generated BSP into `left4dead2/maps` with the VPK disabled. Start the loose map, let L4D2 generate its string table, then quit. Move the updated BSP out of the game folder and pass its path to `--dictionary-from` when rebuilding. The engine cannot write the dictionary into a mounted VPK.

## Verify

Run the [shared checks](../../README.md) and `python3 mods/source1/solo/verify.py` to validate both release packages, the VPK checksums and the matching material sets. For a native replay, generate a same-day fixture with `python3 mods/portal2/chamber/reference.py`. Concatenate the following files in order as a temporary `scripts/vscripts/rc_replay.nut` in the game's content directory.

1. `.build-tools/portal2/chamber/reference.nut`
2. `mods/source1/tests/compare.nut`
3. `mods/source1/solo/replay.nut`

In a fresh local development map, after `ROSELT ready`, run the following in a temporary development VScript. The replay changes calculator state. Do not interact until the `ROSELT REPLAY` report appears. Remove the temporary files after testing.

```squirrel
IncludeScript("rc_replay", Entities.FindByName(null,"rc").GetScriptScope())
```

Also verify the real controls on a fresh map. Calculate 2 + 3, undo and redo, open the menu, plot a function, switch themes, then enable Achievements and expand a set. Confirm the packaging and menu flow separately on a Workshop subscription before publishing.
