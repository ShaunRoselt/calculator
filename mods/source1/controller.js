// esbuild supplies the same language packs, dates, math libraries, and calculator
// as the two Panorama addons. Keep the DOM outside the simulated browser globals.
import { click, command, createSession, show } from '../panorama/controller.js';

export function connect(surface) {
  const session = createSession({
    text(id, value) { surface.getElementById(id).textContent = String(value); },
    cls(id, name, flag) { surface.getElementById(id).classList.toggle(name, !!flag); },
    capture(open) { surface.getElementById('root').hidden = !open; },
  });
  show(session);
  return input => {
    if (input.startsWith('!')) command(session, input);
    else click(session, input);
  };
}
