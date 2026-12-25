import { connectPanels } from '../panorama/panels.js';
import { keyboard } from './keyboard.js';

const PAUSED = 4;
const storageKey = 'roselt_calculator.profile.v1';
const complements = { Earned: 'Locked', DrawerOpen: 'DrawerClosed', GraphEditorSelected: 'PlotSelected' };

// Stay in PageInsert so P2:CE owns focus and navigation. Give its content
// the entire viewport only while the calculator is the active page.
function fitViewport(page) {
  const insert = page.GetParent();
  const wrap = insert?.GetParent();
  if (insert?.id !== 'PageInsert' || wrap?.id !== 'PageWrap') return;
  const padding = wrap.style.padding;
  const controls = wrap.Children()
    .filter(panel => ['PageHeadline', 'PageTagline', 'PageActions'].includes(panel.id))
    .map(panel => [panel, panel.visible]);
  function expand() {
    wrap.style.padding = '0px';
    for (const [panel] of controls) panel.visible = false;
  }
  function restore() {
    wrap.style.padding = padding;
    for (const [panel, visible] of controls) panel.visible = visible;
  }
  $.RegisterForUnhandledEvent('MainMenuOpenNestedPage', restore);
  $.RegisterForUnhandledEvent('MainMenuPageClosed', (_, active) => {
    if (active === page.id) expand();
  });
  $.RegisterForUnhandledEvent('MapUnloaded', restore);
  expand();
  return restore;
}

function start() {
  const page = $.GetContextPanel();
  if (GameInterfaceAPI.GetCurrentMap() !== 'roselt_calculator' || !page.HasClass('mainmenu__page__anim')) return;
  const cache = UiToolkitAPI.GetGlobalObject();
  const smoke = page.HasClass('RoseltSmoke');
  const profile = smoke ? undefined : $.persistentStorage.getItem(storageKey);
  const app = connectPanels(page, profile,
    record => { if (!smoke) $.persistentStorage.setItem(storageKey, record); }, {
      resume: cache.roseltCalculatorPause,
      decorate(panel, name, on) {
        if (complements[name]) panel.SetHasClass(complements[name], !on);
      },
    });
  delete cache.roseltCalculatorPause;
  const restore = fitViewport(page);
  // The game owns its background and disposes of it when the menu closes.
  // Leave the actual calculator underneath the menu without accepting input.
  $.RegisterForUnhandledEvent('MainMenuPagePreClose', name => {
    if (name !== page.id) return;
    restore?.();
    page.DeleteAsync(0);
    if (GameInterfaceAPI.GetCurrentMap() !== 'roselt_calculator') return;
    if (GameInterfaceAPI.GetGameUIState() !== PAUSED) return;
    // Keep data, never panel references or callbacks from the closing page.
    const { state, undo, redo, clipboard, collectionType, collectionsOpen, navigation,
      calendar, document, settingsSections, programmerMenu, graphMenu, graphStyle, traceX } = app.session;
    cache.roseltCalculatorPause = { state, undo, redo, clipboard, collectionType, collectionsOpen, navigation,
      calendar, document, settingsSections, programmerMenu, graphMenu, graphStyle, traceX };
    const root = app.panels.get('root');
    root.hittest = false;
    root.hittestchildren = false;
    root.style.brightness = '0.4';
    $.DispatchEvent('MainMenuAddBgPanel', root);
  });
  for (const panel of app.panels.values()) {
    if (panel.paneltype === 'Button') panel.SetDisableFocusOnMouseDown(true);
  }
  // Give map panels the same calculator commands as the Source 2 chat adapters.
  if (!cache.roseltCalculatorEvent) {
    $.DefineEvent('RoseltCalculatorCommand', 1, 'command');
    cache.roseltCalculatorEvent = true;
  }
  $.RegisterForUnhandledEvent('RoseltCalculatorCommand', app.send);
  page.SetAcceptsFocus(true);
  keyboard(page, app);
  page.SetFocus();
  $.Msg('Roselt Calculator ready ', app.panels.size);
}
$.Schedule(0, start);
