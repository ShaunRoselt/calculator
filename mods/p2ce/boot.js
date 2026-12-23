// This invisible map panel exists only while the chamber is loaded. P2:CE
// routes mouse and keyboard input to the menu, not to world panels.
(() => {
  const reset = () => { delete UiToolkitAPI.GetGlobalObject().roseltCalculatorPause; };
  reset();
  $.RegisterForUnhandledEvent('MapUnloaded', reset);
  const IN_GAME = 2;
  const PAUSED = 4;
  function open(attempt = 0) {
    if (GameInterfaceAPI.GetCurrentMap() !== 'roselt_calculator') return;
    const state = GameInterfaceAPI.GetGameUIState();
    if (state === PAUSED) {
      $.DispatchEvent('MainMenuOpenNestedPage', 'RoseltCalculator', 'roselt_calculator', undefined);
      return;
    }
    if (state === IN_GAME && attempt % 10 === 0) GameInterfaceAPI.ConsoleCommand('gameui_activate');
    if (attempt < 40) $.Schedule(0.05, () => open(attempt + 1));
  }
  $.Schedule(0.15, open);
  $.RegisterForUnhandledEvent('HidePauseMenu', () => $.Schedule(0.15, open));
})();
