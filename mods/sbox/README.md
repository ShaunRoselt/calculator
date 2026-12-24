# Roselt Calculator in s&box

Roselt Calculator opens the [live calculator](https://calculator.apps.shaunroselt.com/app.html) in a full-screen s&box WebPanel. The website supplies the interface and calculations. It needs a connection for a fresh load and follows the deployed website, even when this checkout has unpublished web changes.

## Try it locally

1. Start Steam. Open `roselt_calculator.sbproj` in the s&box editor once to compile `Assets/scenes/calculator.scene`. The launcher uses this local build even if you subscribe to the Workshop item.
2. Use Play in the editor, or run `./mods/sbox/run-local.sh` from the repository root to open the local project in s&box. Select **Play** in the Roselt Calculator menu.
3. Try `120 - 21` followed by Enter, check for **99** in History, then open Graphing and enter `x^2`. Press Esc for the s&box menu.

Set `STEAM_COMMON` to your Steam library's `steamapps/common` directory if you installed s&box and Steam Linux Runtime 4 elsewhere. For paths with spaces the launcher links the project under the user's cache directory because the s&box command-line parser retains the surrounding quotes.

## Steam Workshop

[Roselt Calculator](https://steamcommunity.com/sharedfiles/filedetails/?id=3862161965) is a single-player game on the s&box Workshop. Its current visibility is **Friends Only**. The startup scene includes the WebPanel and opens directly in the calculator. It does not need a separate map or server.

1. Sign in to Steam as the owner or one of the owner's friends and subscribe to the Workshop item. Wait for Steam to finish downloading the update.
2. Start s&box from Steam and select **Library → Roselt Calculator → Play**. If s&box remembers the game, choose **Play** directly.
3. Check that Standard mode fills the screen, try the calculation and plot above, and restart s&box to check the saved history.

For updates, use the s&box editor publisher with package `shaunroselt.roselt_calculator`, the existing Workshop item `3862161965` and **Friends Only** visibility. Verify the game loads from that Workshop ID with the editor closed. The local launcher always opens the checkout.

## Scope

- [CalculatorScreen.razor](Code/CalculatorScreen.razor) loads the live URL and gives the browser keyboard focus.
- [CalculatorWebPanel.cs](Code/CalculatorWebPanel.cs) translates calculator keys for Steam's Linux browser. Other operating systems are untested. Steam restricts clipboard shortcuts.
- History and preferences use the website's storage inside Steam's browser. The game has no separate profile or cloud sync. A cached page can take less time to open than a first visit.
