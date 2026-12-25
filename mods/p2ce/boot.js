// The chamber opens the calculator on entry and resumes its own saved page
// when the game closes the pause menu or developer console.
(() => {
  const IN_GAME = 2;
  const PAUSED = 4;
  const inChamber = () => GameInterfaceAPI.GetCurrentMap() === 'roselt_calculator';
  let entering = true;
  let sessionActive = false;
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
        sessionActive = true;
        $.DispatchEvent('MainMenuOpenNestedPage', 'RoseltCalculator', 'roselt_calculator', undefined);
      }
    });
  });
  $.RegisterForUnhandledEvent('MainMenuOpenNestedPage', cancelOpen);
  $.RegisterForUnhandledEvent('HidePauseMenu', () => {
    cancelOpen();
    // Another console close can interrupt ShowPauseMenu before its callback
    // runs. Replace the request but keep the session until its page takes over.
    if (!sessionActive) return;
    sessionActive = !!UiToolkitAPI.GetGlobalObject().roseltCalculatorPause;
    if (sessionActive) open();
  });
  function reset() {
    sessionActive = false;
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
