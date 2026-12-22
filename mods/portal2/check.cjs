// Replay the shared parity sequence using the actual rendered hit targets.
const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');
const { render, work } = require('./renderer.cjs');

function replay(actions) {
  const failures = [];
  const gestures = [];
  const gameX = x => Math.round(x * 1920 / innerWidth);
  const gameY = y => Math.round(y * 1080 / innerHeight);
  for (const id of actions) {
    if (id.startsWith('!')) {
      calculator.input('command', 0, 0, id);
      gestures.push([id]);
      continue;
    }
    const node = document.getElementById(id);
    if (!node) throw Error('Missing button ' + id);
    // Use the same fixed scroll increments as the player's W/S inputs.
    for (let count = 0; count < 60; count++) {
      const rect = node.getBoundingClientRect();
      const y = rect.top + rect.height / 2;
      let parent = node.parentElement;
      while (parent && !(parent.scrollHeight > parent.clientHeight && getComputedStyle(parent).overflowY === 'auto')) {
        parent = parent.parentElement;
      }
      if (!parent) break;
      const box = parent.getBoundingClientRect();
      if (y >= box.top && y < box.bottom) break;
      const direction = y < box.top ? -1 : 1;
      const px = Math.floor(box.left + box.width / 2), py = Math.floor(box.top + box.height / 2);
      const before = parent.scrollTop;
      calculator.input('scroll', gameX(px), gameY(py), direction * 110);
      if (before === parent.scrollTop) break;
      gestures.push([direction < 0 ? 'up' : 'down', gameX(px), gameY(py)]);
    }
    const rect = node.getBoundingClientRect();
    const x = Math.floor(rect.left + rect.width / 2);
    const y = Math.floor(rect.top + rect.height / 2);
    const hit = document.elementFromPoint(x, y);
    if (hit?.closest('button') !== node) {
      failures.push([id, x, y, hit?.id || hit?.className, document.getElementById('mode_title').textContent]);
      calculator.press(id);
    } else {
      const clicked = calculator.input('click', gameX(x), gameY(y));
      if (clicked !== id) throw Error('Scaled click missed ' + id);
      gestures.push([id, gameX(x), gameY(y)]);
    }
  }
  return { failures, gestures };
}

async function check() {
  const page = await render();
  const actions = JSON.parse(fs.readFileSync(path.join(work, 'actions.json')));
  const { failures, gestures } = await page.executeJavaScript('(' + replay.toString() + ')(' + JSON.stringify(actions) + ')');
  fs.writeFileSync(path.join(work, 'gestures.json'), JSON.stringify(gestures));
  console.log(gestures.length, 'gestures and commands processed');
  if (failures.length) throw Error('Unreachable buttons ' + JSON.stringify(failures.slice(0, 30)));
}

check().then(() => app.quit()).catch(error => {
  console.error(error);
  app.exit(1);
});
