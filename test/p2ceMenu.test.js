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
      DispatchEvent(name, page) { calls.push([name, page]); },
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

test('P2:CE returns to the calculator only after its own pause menu closes', () => {
  const { calls, handlers, pause, resume, next, flush } = chamber();
  const open = ['gameui_activate', ['MainMenuOpenNestedPage', 'RoseltCalculator']];
  next();
  pause();
  flush();
  assert.deepEqual(calls, open);
  handlers.MainMenuPagePreClose('RoseltCalculator');
  handlers.MainMenuOpenNestedPage('Settings');
  handlers.MainMenuPagePreClose('Settings');
  flush();
  assert.deepEqual(calls, open);
  resume();
  pause();
  flush();
  assert.deepEqual(calls, [...open, ...open]);

  // Hiding the entire UI directly used to re-pause the game indefinitely.
  resume();
  handlers.MainMenuPagePreClose('RoseltCalculator');
  resume();
  flush();
  assert.deepEqual(calls, [...open, ...open]);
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
  handlers.MainMenuPagePreClose('RoseltCalculator');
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
