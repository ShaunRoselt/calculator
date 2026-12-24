# Roselt Calculator for Thinking with Time Machine

This single-player chamber uses the [Portal 2 controls](../portal2/README.md#playing-a-workshop-copy) and the [shared Source 1 calculator](../source1/README.md). The scripts and artwork are inside the map. Use a 16:9 display. History, Memory, settings and achievement progress last for the current session.

## Play the Workshop chamber

1. Subscribe to **Roselt Calculator** in the Thinking with Time Machine Workshop using a Steam account with access to the listing.
2. Start Thinking with Time Machine and choose **Community Test Chambers → Play Single Player Chambers**.
3. Under **My Queue**, select **Roselt Calculator** and click **Play** at the bottom left. With a keyboard, move down to the chamber before pressing Enter. **Quick Play** opens a separate browser.
4. The Standard calculator opens automatically. Left-click the keys and right-click to open the menu or go back. Choose **Esc → Exit to Queue** to leave.

Use **My Queue** to reopen the chamber. In testing, the game recorded the wrong Workshop ID in **My History** and left that list empty. This is separate from the calculator's own History panel.

## Build and test locally

Use the [Portal 2 build prerequisites](../portal2/README.md#building-and-testing). The builder uses Portal 2's VBSP and looks for the sibling `Thinking with Time Machine` installation. Set `TWTM_DIR` to the game root if you use another library. The local launcher uses the Windows game on Windows or through Proton on Linux.

From the repository root, run the following commands to install and play a local development copy.

```sh
python3 mods/portal2/workshop.py --game twtm
./mods/portal2/launch.sh --game twtm
```

The builder installs `TWTM/maps/roselt_calculator.bsp` and stages a verified copy in `.build-tools/twtm/workshop/`. Uploading to Steam is a separate step. Use Steam app **286080**, tag **Singleplayer** and a JPEG cover for the in-game queue. Keep test listings private.

To prepare a standalone release and an instrumented test without changing installed maps, run

```sh
python3 mods/portal2/workshop.py --game twtm --suite release test
```

Only the BSP in `.build-tools/twtm/suite/release/` is for distribution. For a separate test session, copy `.build-tools/twtm/suite/test/roselt_native_test.bsp` into `TWTM/maps/`. Start the game with `-w 1920 -h 1080 +con_logfile roselt_test.log +map roselt_native_test`. The test takes 80 screenshots and exits. Set `TWTM_DIR` to the game root before running the verifier. For example, on Linux with the default library, run

```sh
export TWTM_DIR="$HOME/.local/share/Steam/steamapps/common/Thinking with Time Machine"
python3 mods/portal2/chamber/verify.py --game twtm "$TWTM_DIR/TWTM/roselt_test.log" "$TWTM_DIR/TWTM/screenshots"
```

Thinking with Time Machine adds sway to the viewmodel as the player turns. The chamber keeps the player in the centre of one large visibility region and projects the interface farther away. This keeps the key sizes and mouse coordinates aligned while limiting the visible movement. The 1080p test checks that the pointer remains visible in the corner and that History text stays within one pixel during the turn. Portal 2 retains its own stricter colour comparison.
