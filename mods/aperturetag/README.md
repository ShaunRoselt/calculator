# Roselt Calculator for Aperture Tag

The single-player chamber packages the [shared calculator](../source1/README.md) and its artwork in one BSP file. Use a 16:9 display. History, memory, preferences and achievements last for the session.

## Controls

Move the pointer with the mouse and left-click to press a key. Right-click to open the menu or go back. Hold right-click for pointer settings. See the [Portal 2 controls](../portal2/README.md#playing-a-workshop-copy) for shortcuts.

## Local development

Install Portal 2 and Aperture Tag in the same Steam library. Follow the [Portal 2 build instructions](../portal2/README.md#building-and-testing). The builder looks for an adjacent `Aperture Tag` folder. Set `APERTURETAG_DIR` to override its location.

From the repository root run

```sh
python3 mods/portal2/workshop.py --game aperturetag
./mods/portal2/launch.sh --game aperturetag
```

The build installs `aperturetag/maps/roselt_calculator.bsp` and stages the same file in `.build-tools/aperturetag/workshop/`. The launcher requires the Windows executable and uses Proton on Linux. The native Linux installation alone lacks that executable.

For an isolated build use `--suite release test`. Only upload the release map to Steam app 280740 with the Singleplayer tag. The test map drives the calculator automatically and closes the game.

## Linux compatibility test

On SteamOS the 2015 Linux executable failed during startup. The working test used a separate game directory named `Aperture Tag` next to `Portal 2`. It used Aperture Tag's content and gameinfo, with Portal 2's matching Windows executable, engine libraries and client/server binaries. The original game binaries were left in place. This configuration tests the chamber locally. It does not verify the stock Windows game or the Workshop queue.

On a desktop where the window stays black, run the launcher inside Gamescope with the compatibility directory set as `APERTURETAG_DIR`.

```sh
gamescope --backend sdl -w 1280 -h 720 -W 1280 -H 720 -r 60 -- ./mods/portal2/launch.sh --game aperturetag
```
