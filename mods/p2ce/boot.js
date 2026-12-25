// The world panel supplies a passive view behind P2:CE's own UI. Start the
// interactive view in the independent global Panorama window during gameplay.
(() => {
  const world = $.GetContextPanel();
  let started = false;
  function start() {
    if (started || GameInterfaceAPI.GetCurrentMap() !== 'roselt_calculator' ||
        GameInterfaceAPI.GetGameUIState() !== 2) return;
    started = true;
    const host = UiToolkitAPI.ShowGlobalCustomLayoutPopup('RoseltInput',
      'file://{resources}/layout/custom_game/roselt_input.xml');
    // PopupCustomLayout > PopupManager > GlobalPopups > Popups. The last
    // panel fills the window and survives closing the input popup.
    const window = host.GetParent().GetParent().GetParent();
    const surface = $.CreatePanel('Panel', window, 'RoseltCalculator');
    const cache = UiToolkitAPI.GetGlobalObject();
    // LoadLayout runs the controller synchronously in the new panel's context.
    cache.roseltHudStart = { world, host };
    try {
      surface.LoadLayout('file://{resources}/layout/custom_game/calculator.xml', false, false);
    } finally {
      delete cache.roseltHudStart;
    }
  }
  $.RegisterForUnhandledEvent('HidePauseMenu', () => $.Schedule(0, start));
  $.Schedule(0.15, start);
})();
