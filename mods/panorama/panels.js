import { click, command, createSession, show } from './controller.js';

// Dota and Strata both run the controller on a local Panorama panel tree.
export function connectPanels(surface, record, persist, { decorate, background } = {}) {
  const panels = new Map();
  const mirror = background && new Map();
  function register(panel, target) {
    const id = panel.id;
    if (id) target.set(id, panel);
    if (target === panels && panel.paneltype === 'Button') panel.SetPanelEvent('onactivate', () => press(id));
    for (const child of panel.Children()) register(child, target);
  }
  register(surface, panels);
  if (background) register(background, mirror);
  function setClass(panel, name, flag) {
    panel.SetHasClass(name, !!flag);
    decorate?.(panel, name, !!flag);
  }
  const session = createSession({
    text(id, value) {
      panels.get(id).text = String(value);
      if (mirror) mirror.get(id).text = String(value);
    },
    cls(id, name, flag) {
      setClass(panels.get(id), name, flag);
      if (mirror) setClass(mirror.get(id), name, flag);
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
  show(session);
  save();
  return { session, panels, press, send };
}
