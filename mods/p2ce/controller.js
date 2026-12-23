import { connectPanels } from '../panorama/panels.js';
import { keyboard } from './keyboard.js';

const storageKey = 'roselt_calculator.profile.v1';
const complements = { Earned: 'Locked', DrawerOpen: 'DrawerClosed', GraphEditorSelected: 'PlotSelected' };

function start() {
  const page = $.GetContextPanel();
  // Keep the page in the game's back stack, outside its inset content area.
  let parent = page.GetParent();
  while (parent && parent.id !== 'MainMenuInput') parent = parent.GetParent();
  if (parent) page.SetParent(parent);
  page.RemoveClass('mainmenu__page');
  page.RemoveClass('mainmenu__page__anim');
  page.style.zIndex = 100;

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
  // Escape removes this page. Keep unfinished work in memory until Resume
  // or map unload, without retaining the closed page and its event handlers.
  $.RegisterForUnhandledEvent('MainMenuPagePreClose', name => {
    if (name !== page.id) return;
    const { state, undo, redo, clipboard, collectionType } = app.session;
    cache.roseltCalculatorPause = { state, undo, redo, clipboard, collectionType };
    page.DeleteAsync(0);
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
