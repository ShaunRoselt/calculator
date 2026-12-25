import { connectPanels } from '../panorama/panels.js';
import { keyboard } from './keyboard.js';

const IN_GAME = 2;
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

const page = $.GetContextPanel();
const cache = UiToolkitAPI.GetGlobalObject();
let app;
let restore;
let closed = false;

function connect() {
  const smoke = page.HasClass('RoseltSmoke');
  const profile = smoke ? undefined : $.persistentStorage.getItem(storageKey);
  return connectPanels(page, profile,
    record => { if (!smoke) $.persistentStorage.setItem(storageKey, record); }, {
      resume: cache.roseltCalculatorPause,
      decorate(panel, name, on) {
        if (complements[name]) panel.SetHasClass(complements[name], !on);
      },
    });
}

$.RegisterForUnhandledEvent('MainMenuPagePreClose', name => {
  if (closed || name !== page.id) return;
  closed = true;
  restore?.();
  page.DeleteAsync(0);
  if (GameInterfaceAPI.GetCurrentMap() !== 'roselt_calculator') return;
  // Esc closes the page while paused. Closing the console switches to
  // gameplay first, then closes the page as it hides the entire menu.
  const uiState = GameInterfaceAPI.GetGameUIState();
  if (uiState !== PAUSED && uiState !== IN_GAME) return;
  // Esc can arrive before the first scheduled frame. Draw the background
  // from the saved session without focusing a page that is already closing.
  if (!app && uiState === IN_GAME && cache.roseltCalculatorPause) return;
  if (!app) app = connect();
  // Keep data, never panel references or callbacks from the closing page.
  const { state, undo, redo, clipboard, collectionType, collectionsOpen, navigation,
    calendar, document, settingsSections, programmerMenu, graphMenu, graphStyle, traceX } = app.session;
  cache.roseltCalculatorPause = { state, undo, redo, clipboard, collectionType, collectionsOpen, navigation,
    calendar, document, settingsSections, programmerMenu, graphMenu, graphStyle, traceX };
  // Only a visible pause menu needs a non-interactive background.
  if (uiState !== PAUSED) return;
  const root = app.panels.get('root');
  root.hittest = false;
  root.hittestchildren = false;
  root.style.brightness = '0.4';
  $.DispatchEvent('MainMenuAddBgPanel', root);
});

function start() {
  if (closed || GameInterfaceAPI.GetCurrentMap() !== 'roselt_calculator' || !page.HasClass('mainmenu__page__anim')) return;
  app = connect();
  delete cache.roseltCalculatorPause;
  restore = fitViewport(page);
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
