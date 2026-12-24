# Shared Source 1 calculator

[Portal 2](../portal2/README.md), [Thinking with Time Machine](../twtm/README.md), [Team Fortress 2 and Left 4 Dead 2](solo/README.md) use the same calculator screens, logic, pointer movement and artwork.

## Where to change the interface

Start in [`draw()` in display.nut](ui/display.nut). The script draws a frame in a 1920 × 1080 coordinate system. It uses the same coordinates to place controls and process clicks.

| Change | Source |
| --- | --- |
| Main screen, keypad, History, Memory and scrolling | [ui/display.nut](ui/display.nut) |
| Text, button surfaces, layers and click targets | [ui/render.nut](ui/render.nut) |
| Settings, themes, language and unit lists | [ui/options.nut](ui/options.nut) |
| Translation widths, shaped text, and button and icon positions for translated toolbars | [bake/locales.cjs](bake/locales.cjs) |
| Equations, plots and tracing | [ui/graph.nut](ui/graph.nut) |
| Command sheet and on-screen keyboards | [ui/commands.nut](ui/commands.nut) |
| Actions and mode state | [calculator/modes.nut](calculator/modes.nut) |
| Arithmetic, dates and graph analysis | [calculator/](calculator/) |
| Theme previews, fonts and other artwork | [bake/assets.py](bake/assets.py) and [bake/fonts.cjs](bake/fonts.cjs) |

## How the build works

1. [preview/hud.py](preview/hud.py) converts the [layout](../panorama/build_ui.py) and [styles](../panorama/panorama.css) used by CS2 and Dota 2 into local HTML. The [preview controller](controller.js) lets the build exercise those controls in Electron.
2. [bake/bake.cjs](bake/bake.cjs) measures the rendered interface and records the control positions, palette, text and unit data. The builds share [calendar data](../panorama/date-formats.js) and the offline currency snapshot.
3. [bake/resources.py](bake/resources.py) generates sprite artwork, data tables and Squirrel code. Each game supplies its own sprite budget and packaging function.
4. The game integration adds input bindings, drawing operations, camera setup and code to start and update the calculator. The game runs the packaged Squirrel code without Electron or Panorama.

The label packer keeps each shaped text run intact, including joined letters, combining marks and right-to-left text. It groups similar widths at the same height to limit empty texture space and sprite counts. Run `python3 -m unittest mods.source1.tests.test_words` with Pillow installed to check frame boundaries, whitespace, offsets and pixel coverage.

## What a game integration supplies

All four ports use [pointer.nut](pointer.nut) for look deltas, mouse speed, scrolling and right-click timing. TF2 and Left 4 Dead 2 use a [fixed camera](solo/session.nut) and [networked sprites](solo/sprites.nut).

Portal 2 and Thinking with Time Machine map look and fire events to calculator actions in [input.nut](../portal2/input.nut). Their [sprite code](../portal2/chamber/sprites.nut) implements `put()` and `hideSlot()`. The [session code](../portal2/chamber/session.nut) attaches the display to the viewmodel, schedules updates and adds the camera blur control. [workshop.py](../portal2/workshop.py) assembles the chamber for the chosen game.

Keep those choices local to each game. In particular, games with multiple players need a way to keep each player's data, input and visible controls separate. Reuse the screens and calculations here before adding a second copy of a control.

## Check graph calculations during development

Run `python3 -m mods.source1.tests --analysis` after changing a formula. Set `SQUIRREL` to the path to the Squirrel 3 interpreter if it is unavailable as `sq`. The command reads current source, regenerates the shared math tables and compares all 13 fields across 482 formulas and angle settings. It needs Node, Python, Pillow and Squirrel. It skips the HUD, artwork, game and Steam.

Run the complete checks below before packaging. Check the in-game replay too. Portal 2's older Squirrel runtime can handle function scope differently from the command-line interpreter. Pass values to helpers explicitly, including the coefficients used to solve an equation.

## Build and test the shared UI without a game installation

Install the repository dependencies with `npm ci`. Use Python 3 with Pillow, the Squirrel 3 interpreter, fontconfig, DejaVu Sans and `rsvg-convert`. Set `SQUIRREL` to the interpreter path if `sq` is unavailable or points to another program. From the repository root, run

```sh
python3 -m mods.source1.tests
```

This builds the interface under `.build-tools/source1/` without a map compiler or a Steam account. The controller replay runs while the build measures and compiles the interface. The conversion tests wait for both jobs so they always read the current unit controls.

A test renderer checks the texture frames, positions and sprite budget as it draws every mode, then redraws after each recorded action. The replay compares calculator results, conversions and graph analysis with the shared JavaScript interface. Additional checks cover inactive Memory and Programmer keys in every theme, the centering of changing captions and the baseline and glyphs of long numbers. The [plot test](tests/plot-samples.mjs) also compares 18,808 values with the shared JavaScript evaluator. It covers small offsets beside large constants, multiplication, division, powers, floor, ceil and shifted sine waves.

To check the exact shared script from a [Portal 2 build](../portal2/README.md#building-and-testing), run `python3 mods/portal2/chamber/reference.py` followed by `sq mods/source1/tests/check_ui.nut .build-tools/portal2/chamber`. Test the packaged map in each game to check the final artwork, camera and physical controls.
