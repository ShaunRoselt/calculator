import { click, command, createSession, show } from './controller.js';

// Dota and Strata both run the controller on a local Panorama panel tree.
export function connectPanels(surface, record, persist, { decorate, resume } = {}) {
  const panels = new Map();
  function register(panel) {
    const id = panel.id;
    if (id) panels.set(id, panel);
    if (panel.paneltype === 'Button') panel.SetPanelEvent('onactivate', () => press(id));
    for (const child of panel.Children()) register(child);
  }
  register(surface);
  const session = createSession({
    text(id, value) { panels.get(id).text = String(value); },
    cls(id, name, flag) {
      const panel = panels.get(id);
      panel.SetHasClass(name, !!flag);
      decorate?.(panel, name, !!flag);
    },
    capture(open) { surface.hittest = open; },
  }, record);
  const save = () => persist({ storage: [...session.storage] });
  function press(id) {
    click(session, id);
    save();
  }
  function send(text) {
    command(session, text);
    save();
  }
  if (resume) Object.assign(session, resume);
  show(session);
  save();
  return { session, panels, press, send };
}
