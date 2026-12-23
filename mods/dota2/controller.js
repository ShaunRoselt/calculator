import { connectPanels } from '../panorama/panels.js';

// The full-screen calculator normally covers Dota's chat. Reveal it only
// while the game text box has focus, leaving the calculator state intact.
function followChat(surface) {
  let root = surface;
  while (root.GetParent()) root = root.GetParent();
  const chat = root.FindChildTraverse('HudChat')?.FindChildTraverse('ChatInput');
  if (!chat) return;
  $.RegisterEventHandler('InputFocusSet', chat, () => { surface.visible = false; });
  $.RegisterEventHandler('InputFocusLost', chat, () => { surface.visible = true; });
}

function start() {
  const surface = $.GetContextPanel();
  const config = GameUI.CustomUIConfig();
  const { panels, send } = connectPanels(surface, config.calculator, record => {
    config.calculator = record;
  });
  GameEvents.Subscribe('calculator_command', event => send(event.text));
  followChat(surface);
  $.Msg('Roselt Calculator HUD ready ', panels.size);
}
$.Schedule(0, start);
