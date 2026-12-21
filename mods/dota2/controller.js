import { click, command, createSession, show } from '../panorama/controller.js';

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
  const panels = new Map();
  function register(panel) {
    const id = panel.id;
    if (id) panels.set(id, panel);
    if (panel.paneltype === 'Button') panel.SetPanelEvent('onactivate', () => {
      click(session, id);
      save();
    });
    for (const child of panel.Children()) register(child);
  }
  register(surface);
  const config = GameUI.CustomUIConfig();
  const session = createSession({
    text(id, value) { panels.get(id).text = String(value); },
    cls(id, name, flag) { panels.get(id).SetHasClass(name, !!flag); },
    capture(open) { surface.hittest = open; },
  }, config.calculator);

  function save() {
    config.calculator = { storage: [...session.storage] };
  }
  GameEvents.Subscribe('calculator_command', event => {
    command(session, event.text);
    save();
  });
  show(session);
  save();
  followChat(surface);
  $.Msg('Roselt Calculator HUD ready ', panels.size);
}
$.Schedule(0, start);
