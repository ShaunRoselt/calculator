import { connectPanels } from '../panorama/panels.js';
import { keyboard } from './keyboard.js';
import { createBackground } from './background.js';

const IN_GAME = 2;
const storageKey = 'roselt_calculator.profile.v1';
const complements = { Earned: 'Locked', DrawerOpen: 'DrawerClosed', GraphEditorSelected: 'PlotSelected' };
const surface = $.GetContextPanel();
const { world, host } = UiToolkitAPI.GetGlobalObject().roseltHudStart;
const background = createBackground(world);
let input = host;
let stopped = false;

// Closing just this popup gives the engine its mouse and keyboard back. The
// calculator stays alive and the camera sees its non-interactive mirror.
function release() {
  surface.visible = false;
  const popup = input;
  input = undefined;
  if (!stopped) background.show();
  if (popup?.IsValid()) $.DispatchEvent('Cancelled', popup, 'keyboard');
}

function resume() {
  if (stopped || !world.IsValid() || GameInterfaceAPI.GetCurrentMap() !== 'roselt_calculator' ||
      GameInterfaceAPI.GetGameUIState() !== IN_GAME) return;
  if (!input?.IsValid()) {
    input = UiToolkitAPI.ShowGlobalCustomLayoutPopup('RoseltInput',
      'file://{resources}/layout/custom_game/roselt_input.xml');
  }
  background.hide();
  surface.visible = true;
  surface.SetFocus();
}

function leave(command) {
  if (!input || stopped) return;
  release();
  GameInterfaceAPI.ConsoleCommand(command);
  // Recover if the engine declined the request, e.g. a disabled console.
  $.Schedule(0.15, resume);
}

// The world panel can be destroyed before MapUnloaded is delivered. Own
// cleanup in this window so neither the UI nor its key binds outlive the map.
function stop() {
  if (stopped) return;
  stopped = true;
  background.hide();
  release();
  surface.DeleteAsync(0);
  $.Msg('Roselt HUD removed');
}

$.RegisterForUnhandledEvent('ShowPauseMenu', release);
$.RegisterForUnhandledEvent('HidePauseMenu', () => $.Schedule(0.04, resume));
$.RegisterForUnhandledEvent('MapUnloaded', stop);
$.RegisterForUnhandledEvent('ShowMainMenu', stop);
$.Schedule(0, () => {
  if (stopped || !world.IsValid()) return;
  const smoke = surface.HasClass('RoseltSmoke');
  const app = connectPanels(surface, smoke ? undefined : $.persistentStorage.getItem(storageKey),
    record => { if (!smoke) $.persistentStorage.setItem(storageKey, record); }, {
      background: world,
      decorate(panel, name, on) {
        if (complements[name]) panel.SetHasClass(complements[name], !on);
      },
    });
  world.hittest = false;
  world.hittestchildren = false;
  for (const panel of app.panels.values()) {
    if (panel.paneltype === 'Button') panel.SetDisableFocusOnMouseDown(true);
  }
  // Allow other panels in this map to send shared calculator commands.
  const globals = UiToolkitAPI.GetGlobalObject();
  if (!globals.roseltCalculatorEvent) {
    $.DefineEvent('RoseltCalculatorCommand', 1, 'command');
    globals.roseltCalculatorEvent = true;
  }
  $.RegisterForUnhandledEvent('RoseltCalculatorCommand', app.send);
  surface.SetAcceptsFocus(true);
  keyboard(surface, app);
  // The global input window consumes these keys. Forward user requests for
  // the native pause menu and console, never use either to show the calculator.
  $.RegisterKeyBind(surface, 'key_escape', () => leave('gameui_activate'));
  $.RegisterKeyBind(surface, 'key_backquote', () => {
    if (GameInterfaceAPI.GetSettingBool('con_enable')) leave('toggleconsole');
  });
  resume();
  $.Msg('Roselt HUD ready ', app.panels.size, ' state ', GameInterfaceAPI.GetGameUIState());
});
