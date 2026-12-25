// The chamber's world panel requests the interactive page on entry. After
// that, only returning from the calculator's own pause menu can request it.
(() => {
  const IN_GAME = 2;
  const PAUSED = 4;
  const inChamber = () => GameInterfaceAPI.GetCurrentMap() === 'roselt_calculator';
  let entering = true;
  let returning = false;
  let pending;

  function cancelOpen() {
    entering = false;
    pending = undefined;
  }

  function open() {
    if (pending || !inChamber() || GameInterfaceAPI.GetGameUIState() !== IN_GAME) return;
    const request = {};
    pending = request;
    GameInterfaceAPI.ConsoleCommand('gameui_activate');
    // An unanswered request must not take over a later manual pause.
    $.Schedule(1, () => {
      if (pending === request) cancelOpen();
    });
  }

  $.RegisterForUnhandledEvent('ShowPauseMenu', () => {
    entering = false;
    const request = pending;
    if (!request) return;
    // Wait until P2:CE has created the pause menu and its focus target.
    $.Schedule(0, () => {
      if (pending !== request) return;
      cancelOpen();
      if (inChamber() && GameInterfaceAPI.GetGameUIState() === PAUSED) {
        $.DispatchEvent('MainMenuOpenNestedPage', 'RoseltCalculator', 'roselt_calculator', undefined);
      }
    });
  });
  $.RegisterForUnhandledEvent('MainMenuOpenNestedPage', cancelOpen);
  $.RegisterForUnhandledEvent('MainMenuPagePreClose', name => {
    // Esc closes the calculator page while P2:CE is still paused. A direct
    // game UI hide or a disconnect closes it after the state has changed.
    if (name === 'RoseltCalculator' && inChamber() && GameInterfaceAPI.GetGameUIState() === PAUSED) {
      returning = true;
    }
  });
  $.RegisterForUnhandledEvent('HidePauseMenu', () => {
    cancelOpen();
    if (!returning) return;
    returning = false;
    open();
  });
  function reset() {
    returning = false;
    cancelOpen();
    delete UiToolkitAPI.GetGlobalObject().roseltCalculatorPause;
  }
  $.RegisterForUnhandledEvent('MapUnloaded', reset);
  $.RegisterForUnhandledEvent('ShowMainMenu', reset);
  delete UiToolkitAPI.GetGlobalObject().roseltCalculatorPause;
  $.Schedule(0.15, () => {
    if (entering) open();
  });
})();
