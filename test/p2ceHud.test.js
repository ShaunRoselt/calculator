import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { createBackground } from '../mods/p2ce/background.js';
import screen from '../mods/p2ce/screen.json' with { type: 'json' };

const boot = readFileSync(new URL('../mods/p2ce/boot.js', import.meta.url), 'utf8');

function startMap() {
  const game = { map: 'roselt_calculator', state: 2, starts: 0 };
  const cache = {};
  const tasks = [];
  const events = {};
  const world = {};
  const window = {};
  const host = { GetParent: () => ({ GetParent: () => ({ GetParent: () => window }) }) };
  runInNewContext(boot, {
    GameInterfaceAPI: {
      GetCurrentMap: () => game.map,
      GetGameUIState: () => game.state,
    },
    UiToolkitAPI: {
      GetGlobalObject: () => cache,
      ShowGlobalCustomLayoutPopup(name, layout) {
        assert.equal(name, 'RoseltInput');
        assert.equal(layout, 'file://{resources}/layout/custom_game/roselt_input.xml');
        return host;
      },
    },
    $: {
      GetContextPanel: () => world,
      RegisterForUnhandledEvent(name, handler) { events[name] = handler; },
      Schedule(delay, callback) { tasks.push(callback); },
      CreatePanel(type, parent, id) {
        assert.equal(type, 'Panel');
        assert.equal(parent, window);
        assert.equal(id, 'RoseltCalculator');
        return {
          LoadLayout(layout) {
            assert.equal(layout, 'file://{resources}/layout/custom_game/calculator.xml');
            assert.equal(cache.roseltHudStart.world, world);
            assert.equal(cache.roseltHudStart.host, host);
            game.starts++;
          },
        };
      },
    },
  });
  function frame() {
    for (const callback of tasks.splice(0)) callback();
    assert.equal(cache.roseltHudStart, undefined);
  }
  return { game, frame, resume: events.HidePauseMenu };
}

test('P2:CE creates a single gameplay HUD across startup and repeated resumes', () => {
  const { game, frame, resume } = startMap();
  frame();
  assert.equal(game.starts, 1);
  for (let i = 0; i < 100; i++) resume();
  frame();
  assert.equal(game.starts, 1);
});

test('P2:CE defers startup while paused and leaves other maps alone', () => {
  const { game, frame, resume } = startMap();
  game.state = 4;
  frame();
  assert.equal(game.starts, 0);
  game.state = 2;
  resume();
  frame();
  assert.equal(game.starts, 1);

  const other = startMap();
  other.game.map = 'sp_a1_intro1';
  other.resume();
  other.frame();
  assert.equal(other.game.starts, 0);
});

function chamber(t) {
  const timers = new Map();
  const window = { aspectRatio: 16 / 9 };
  const style = {};
  const world = {
    actuallayoutwidth: screen.width * 2,
    actuallayoutheight: screen.height * 2,
    IsValid: () => true,
    FindChildTraverse: id => id === 'root' && { style },
  };
  let id = 0;
  globalThis.GameInterfaceAPI = { GetWindowDimensions: () => window };
  globalThis.$ = {
    Schedule(delay, fn) { timers.set(++id, fn); return id; },
    CancelScheduled(key) { timers.delete(key); },
  };
  t.after(() => {
    delete globalThis.$;
    delete globalThis.GameInterfaceAPI;
  });
  function tick() {
    const [[key, callback]] = timers;
    timers.delete(key);
    callback();
  }
  return { background: createBackground(world), world, window, style, timers, tick };
}

test('P2:CE centers the paused calculator and keeps its width proportional to the view', t => {
  const { background, window, style, timers, tick } = chamber(t);
  assert.equal(style.horizontalAlign, 'center');
  assert.equal(timers.size, 0);
  background.show();
  background.show();
  assert.equal(timers.size, 1);
  for (const [width, height] of [[1280, 1024], [1440, 1080], [1280, 800], [1920, 1080],
    [3440, 1440], [3840, 1080], [5760, 1080]]) {
    window.aspectRatio = width / height;
    tick();
    assert.equal(style.width, `height-percentage(${width / height * 100}%)`);
    assert.equal(style.transform, 'scale3d(1, 1, 1)');
    assert.ok(screen.width / screen.height >= window.aspectRatio);
  }
  background.hide();
  assert.equal(timers.size, 0);
});

test('P2:CE corrects a delayed world texture resize and stops checking when the map unloads', t => {
  const { background, world, window, style, timers, tick } = chamber(t);
  window.aspectRatio = 1.6;
  background.show();
  assert.equal(style.width, 'height-percentage(160%)');
  world.actuallayoutheight = 0;
  tick();
  assert.equal(style.transform, 'scale3d(1, 1, 1)');
  world.actuallayoutwidth = 1280;
  world.actuallayoutheight = 800;
  tick();
  const scale = Number(style.transform.match(/^scale3d\(([^,]+)/)[1]);
  const projectedAspect = scale * screen.width / screen.height;
  assert.ok(Math.abs(projectedAspect - window.aspectRatio) < 1e-6);
  world.IsValid = () => false;
  tick();
  assert.equal(timers.size, 0);
});
