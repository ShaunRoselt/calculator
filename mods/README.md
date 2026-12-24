# Calculator game integrations

## Web and game parity

Update each applicable game alongside the web calculator. Reuse the definitions under [scripts](../scripts/) for modes, keys, converters, languages, themes and achievements. The mods use the same 100 achievements, eight sets, filters, artwork and menu preference. The web app and all three Panorama integrations also use the same event tracker. Keep [the Source 1 rules](source1/calculator/achievements.nut) in sync when the web rules change.

1. Run `npm test` for web behavior and the comparison between the web and game menus and preferences.
2. Run `python3 mods/panorama/check_parity.py` to exercise the generated CS2, Dota 2 and P2:CE controllers and the Source 1 preview. This also tests tracking with the menu hidden and restoring a saved profile.
3. Run `python3 -m mods.source1.tests` to compare the Squirrel implementation with the same controls, including achievement progress. See [setup](source1/README.md#build-and-test-the-shared-ui-without-a-game-installation).
4. Rebuild each affected mod and check the changed screens in the game. Workshop uploads are separate from local builds.

The **Check** job runs the web tests and the generated controller comparisons on pull requests and builds. It sets `ROSELT_CHAMBER_REFERENCE` to a temporary JSON file to include the full keypad and achievement replay. The Source 1 preview runs JavaScript. For the actual Squirrel implementation, run step 3 and test the chamber in Portal 2.

## Code layout

| Directory | What belongs here |
| --- | --- |
| [panorama](panorama/) | Layout, styles and JavaScript used in CS2, Dota 2 and Portal 2: Community Edition. The Source 1 build also reads these files to measure controls and compare results. |
| [source1](source1/README.md) | Shared Squirrel calculator, screens, controls and build tools for Source 1 games. Start with [draw() in display.nut](source1/ui/display.nut). |
| [p2ce](p2ce/README.md) | Portal 2: Community Edition map, Strata Panorama menu and local installation. |
| [portal2](portal2/README.md) | Shared Portal 2 engine input, camera, sprite drawing and Workshop chamber packaging. |
| [aperturetag](aperturetag/README.md) | Aperture Tag Workshop chamber and local build instructions. |
| [twtm](twtm/README.md) | Thinking with Time Machine installation, Workshop instructions and camera checks. |
| [tf2](source1/solo/README.md) | Team Fortress 2 local training map and Workshop BSP. |
| [l4d2](source1/solo/README.md) | Left 4 Dead 2 single-player campaign and Workshop VPK. |
| [cs2](cs2/README.md) | CS2 map, bindings and Workshop build. |
| [dota2](dota2/README.md) | Dota 2 custom game, bindings and Workshop build. |
| [sbox](sbox/README.md) | s&box game, full-screen WebPanel for the deployed calculator and Linux launcher. |

To change how a control looks across games, start with the [layout](panorama/build_ui.py) and [styles](panorama/panorama.css). For a Source 1 control that changes size or content while the calculator is running, check the corresponding [drawing and input bounds](source1/ui/) as well. Rebuild the chamber without `--cached` after editing the layout, styles, translations or artwork.

The native Source 1 maps contain their own scripts and artwork. A future Source 1 integration can reuse the calculator and screens while supplying the game-specific functions described in the [Source 1 guide](source1/README.md#what-a-game-integration-supplies).

The Settings reader uses [shared document text](panorama/documents.js) generated from the repository README, release notes and license. Rebuild the Source 1 and Panorama integrations when these files change. The s&box game picks up website changes after deployment. The Portal 2 build measures line breaks in the shared layout and packs the text into the chamber. Use the [in-game document test](portal2/README.md) to check scrolling and clipping.
