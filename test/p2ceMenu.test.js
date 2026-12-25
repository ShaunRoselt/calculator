import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const boot = readFileSync(new URL('../mods/p2ce/boot.js', import.meta.url), 'utf8');

function chamber() {
  const handlers = {};
  const timers = [];
  const cache = {};
  const calls = [];
  const game = { map: 'roselt_calculator', state: 2 };
  const context = {
    GameInterfaceAPI: {
      GetCurrentMap: () => game.map,
      GetGameUIState: () => game.state,
      ConsoleCommand: command => calls.push(command),
    },
    UiToolkitAPI: { GetGlobalObject: () => cache },
    $: {
      RegisterForUnhandledEvent(name, fn) { handlers[name] = fn; },
      Schedule(delay, fn) { timers.push({ delay, fn }); },
      DispatchEvent(name, page) {
        calls.push([name, page]);
        // The new calculator page consumes the previous page's snapshot.
        if (page === 'RoseltCalculator') delete cache.roseltCalculatorPause;
      },
    },
  };
  runInNewContext(boot, context);
  function next() {
    timers.sort((a, b) => a.delay - b.delay).shift().fn();
  }
  function flush() {
    while (timers.length) next();
  }
  function pause() {
    game.state = 4;
    handlers.ShowPauseMenu();
  }
  function resume() {
    game.state = 2;
    handlers.HidePauseMenu();
  }
  return { game, calls, cache, handlers, pause, resume, next, flush };
}

const open = ['gameui_activate', ['MainMenuOpenNestedPage', 'RoseltCalculator']];

test('P2:CE waits for the pause menu to close, including trips to Settings', () => {
  const { calls, cache, handlers, pause, resume, next, flush } = chamber();
  next();
  pause();
  flush();
  assert.deepEqual(calls, open);
  cache.roseltCalculatorPause = { state: {} };
  handlers.MainMenuOpenNestedPage('Settings');
  flush();
  assert.deepEqual(calls, open);
  resume();
  pause();
  flush();
  assert.deepEqual(calls, [...open, ...open]);

  // A late snapshot after HidePauseMenu must not hijack a later manual pause.
  resume();
  cache.roseltCalculatorPause = { state: {} };
  pause();
  resume();
  flush();
  assert.deepEqual(calls, [...open, ...open]);
});

test('P2:CE reopens once per console close without requiring a manual pause', () => {
  const { calls, cache, game, pause, resume, next, flush } = chamber();
  next();
  pause();
  flush();
  for (let i = 0; i < 3; i++) {
    // Closing the console switches to gameplay before the page saves its state.
    game.state = 2;
    const calculation = { state: { standard: { display: '7', accumulator: 6 } } };
    cache.roseltCalculatorPause = calculation;
    resume();
    assert.equal(cache.roseltCalculatorPause, calculation);
    pause();
    flush();
    assert.equal(cache.roseltCalculatorPause, undefined);
    assert.equal(calls.length, (i + 2) * open.length);
    assert.deepEqual(calls.slice(-2), open);
  }
});

test('P2:CE keeps a calculation through rapid console closes before the page can reopen', () => {
  const { calls, cache, pause, resume, next, flush } = chamber();
  next();
  pause();
  flush();
  const calculation = { state: { standard: { display: '7', accumulator: 6 } } };
  cache.roseltCalculatorPause = calculation;
  for (let i = 0; i < 10; i++) {
    resume();
    pause();
    // Another console close interrupts the pending ShowPauseMenu callback.
    assert.equal(cache.roseltCalculatorPause, calculation);
    assert.equal(calls.length, open.length + i + 1);
  }
  // Stale callbacks must not consume the saved calculation or open extra pages.
  for (let i = 0; i < 9; i++) {
    next();
    assert.equal(cache.roseltCalculatorPause, calculation);
  }
  flush();
  assert.equal(cache.roseltCalculatorPause, undefined);
  assert.deepEqual(calls, [...open, ...Array(10).fill('gameui_activate'), open[1]]);
});

test('P2:CE cancels a console return if the map unloads before the page opens', () => {
  const { cache, calls, handlers, pause, resume, next, flush } = chamber();
  next();
  pause();
  flush();
  cache.roseltCalculatorPause = { state: {} };
  resume();
  pause();
  handlers.MapUnloaded();
  flush();
  assert.equal(cache.roseltCalculatorPause, undefined);
  assert.deepEqual(calls, [...open, 'gameui_activate']);
});

test('P2:CE drops an unanswered request before a later manual pause', () => {
  const { calls, pause, resume, flush } = chamber();
  flush();
  pause();
  resume();
  flush();
  assert.deepEqual(calls, ['gameui_activate']);
});

test('P2:CE cancels delayed navigation if another page or map takes over', () => {
  for (const event of ['HidePauseMenu', 'MainMenuOpenNestedPage', 'ShowMainMenu', 'MapUnloaded']) {
    const { handlers, calls, pause, next, flush } = chamber();
    next();
    pause();
    handlers[event]();
    flush();
    assert.deepEqual(calls, ['gameui_activate'], event);
  }
});

test('P2:CE releases a paused calculation on disconnect', () => {
  const { handlers, calls, cache, pause, resume, next, flush, game } = chamber();
  next();
  pause();
  flush();
  cache.roseltCalculatorPause = {};
  handlers.MapUnloaded();
  assert.equal(cache.roseltCalculatorPause, undefined);
  resume();
  game.map = 'sp_a2_bridge_intro';
  pause();
  resume();
  flush();
  assert.equal(calls.length, 2);
});

test('P2:CE leaves a manual pause during startup and other maps alone', () => {
  const { calls, pause, resume, flush } = chamber();
  pause();
  resume();
  flush();
  assert.deepEqual(calls, []);
  const other = chamber();
  other.game.map = 'sp_a2_bridge_intro';
  other.flush();
  assert.deepEqual(other.calls, []);
});
