// Test all games' event wiring using their generated scripts and panel IDs.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';
import { CONVERTER_MODE_TO_CATEGORY, MODE_META } from '../../scripts/config.js';
import { achievements, achievementStorageKey, progress } from '../../scripts/achievements.js';
import { getSupportedLanguages } from '../../scripts/i18n.js';
import { getSettingsLanguageOptions } from '../../scripts/Views/Settings.js';
import { collectionSize, pickerRows, themePickerRows } from './layout-data.js';
import { documents, documentLineCount } from './documents.js';

const layout = JSON.parse(readFileSync(0, 'utf8'));

// A web mode needs a navigation entry in the mods, including optional pages.
for (const mode of Object.keys(MODE_META)) {
  assert.ok(layout.some(([id]) => id === 'mode_' + mode), 'Missing web mode in game layout: ' + mode);
}

function panelTree(fields, events) {
  return new Map(layout.map(([id, paneltype]) => [id, {
    id, paneltype, style: {},
    Children: () => [], SetDisableFocusOnMouseDown() {},
    SetHasClass(name, on) { fields[id + ':' + name] = !!on; },
    set text(value) { fields[id + ':text'] = String(value); },
    get text() { return fields[id + ':text'] ?? ''; },
    SetPanelEvent(name, handler) {
      assert.ok(events, 'The world screen must never accept input');
      events[id + ':' + name] = handler;
    },
  }]));
}

function game(filename, local, intl, storage = {}) {
  const p2ce = filename === process.argv[5];
  const fields = {};
  const events = {};
  const panels = panelTree(fields, events);
  const root = {
    id: p2ce ? 'RoseltCalculator' : undefined,
    SetAcceptsFocus() {}, SetFocus() {}, DeleteAsync() { this.removed = true; },
    HasClass: () => false, Children: () => [...panels.values()],
    GetParent: () => null, FindChildTraverse: id => panels.get(id),
  };
  const mirrored = {};
  const background = p2ce && panelTree(mirrored);
  const world = {
    IsValid: () => true,
    actuallayoutwidth: 4096, actuallayoutheight: 540,
    Children: () => [...background.values()], FindChildTraverse: id => background.get(id),
  };
  const scheduled = new Map();
  let timer = 0;
  let input;
  function popup() {
    assert.ok(!input, 'Only one input popup may be active');
    input = { IsValid: () => true };
    return input;
  }
  const globals = p2ce ? { roseltHudStart: { world, host: popup() } } : {};
  const state = { ui: 2, consoleEnabled: true, commands: [] };
  const player = { GetPlayerSlot: () => 0, GetPlayerName: () => 'test', GetPlayerPawn: () => null, IsBot: () => false };
  class CustomHudLayout {
    SetHasClassForPlayer(slot, id, name, on) { panels.get(id).SetHasClass(name, on); }
    SetDialogVariableStringForPlayer(slot, id, key, value) { panels.get(id).text = value; }
    SetInputCaptureEnabled() {}
  }
  const hud = new CustomHudLayout();
  const Instance = {
    FindEntitiesByName: () => [hud], GetAllPlayerControllers: () => [player],
    GetSaveData: () => storage.saved || '{}', SetSaveData(value) { storage.saved = value; },
  };
  for (const name of ['Activate', 'PlayerActivate', 'PlayerReset', 'PlayerDisconnect', 'PlayerChat', 'CustomHudClicked']) {
    Instance['On' + name] = handler => { events[name] = handler; };
  }
  const context = {
    Instance, CustomHudLayout, Console: { Log() {}, SetConvar() {} }, CSMoveType: { NONE: 0 },
    GameInterfaceAPI: {
      GetCurrentMap: () => 'roselt_calculator', GetGameUIState: () => state.ui,
      GetWindowDimensions: () => ({ aspectRatio: 16 / 9 }),
      GetSettingBool: name => name === 'con_enable' && state.consoleEnabled,
      ConsoleCommand(command) {
        assert.equal(input, undefined, 'Release input before opening the game UI');
        state.commands.push(command);
        state.ui = 4;
        events.ShowPauseMenu();
      },
    },
    UiToolkitAPI: { GetGlobalObject: () => globals, ShowGlobalCustomLayoutPopup: popup },
    GameUI: { CustomUIConfig: () => storage },
    GameEvents: { Subscribe(name, handler) { events[name] = handler; } },
    $: {
      GetContextPanel: () => root, Msg() {},
      Schedule(delay, fn) {
        scheduled.set(++timer, { delay, fn });
        return timer;
      },
      CancelScheduled(id) { scheduled.delete(id); },
      persistentStorage: {
        getItem: () => storage.calculator,
        setItem(key, record) { storage.calculator = JSON.parse(JSON.stringify(record)); },
      },
      RegisterKeyBind(panel, key, fn) { events[key] = fn; },
      DefineEvent() {},
      DispatchEvent(name, panel) {
        assert.equal(name, 'Cancelled');
        assert.equal(panel, input);
        input = undefined;
      },
      RegisterForUnhandledEvent(name, fn) { events[name] = fn; },
    },
  };
  if (intl) context.Intl = intl;
  // The CS2 host normally provides this module. Supply its exports in the VM above.
  const script = readFileSync(filename, 'utf8')
    .replace(/^import .*?from "cs_script\/point_script";$/m, '')
    .replaceAll('import.meta', '({})');
  runInNewContext(script, context, { filename });
  function frame() {
    // Only run work already scheduled for this frame. The background may
    // request a new size check while the game UI is open.
    const tasks = [...scheduled].sort((a, b) => a[1].delay - b[1].delay);
    for (const [id, task] of tasks) {
      if (scheduled.delete(id)) task.fn();
    }
  }
  frame();
  if (p2ce) {
    assert.equal(world.hittest, false);
    assert.equal(world.hittestchildren, false);
    assert.equal(root.visible, true);
  }
  function resume() {
    state.ui = 2;
    events.HidePauseMenu();
    frame();
    assert.ok(root.visible && input);
    assert.equal(scheduled.size, 0);
  }
  if (!local) events.Activate();
  function press(id) {
    if (id.startsWith('!')) {
      if (p2ce) events.RoseltCalculatorCommand(id);
      else if (local) events.calculator_command({ text: id });
      else events.PlayerChat({ player, text: id });
    } else if (local) {
      assert.ok(events[id + ':onactivate'], 'Missing button handler for ' + id);
      events[id + ':onactivate']();
    } else events.CustomHudClicked({ player, layout: hud, buttonId: id });
  }
  function awards() {
    const record = local ? storage.calculator : JSON.parse(JSON.parse(storage.saved)['player:test']);
    return JSON.parse(new Map(record.storage).get(achievementStorageKey));
  }
  return {
    fields, press, awards, storage, key: name => events[name](),
    hud: { state, root, mirrored, events, frame, resume },
  };
}

// Some games have working Intl APIs but silently return English for missing locales.
{
  class EnglishOnly extends Intl.DateTimeFormat {
    constructor(locale, options) { super('en-US', options); }
    static supportedLocalesOf(locale) { return locale === 'en-US' ? [locale] : []; }
  }
  class RootOnly extends Intl.DateTimeFormat {
    formatToParts(date) {
      return super.formatToParts(date).map(p => p.type === 'month' ? { ...p, value: 'M01' } : p);
    }
  }
  for (const language of ['eu', 'fa', 'fa-AF', 'th', 'sd']) {
    const complete = game(process.argv[2], false);
    const partial = game(process.argv[2], false, {
      DateTimeFormat: language === 'sd' ? RootOnly : EnglishOnly, Collator: Intl.Collator,
    });
    const index = getSettingsLanguageOptions('en-US').findIndex(item => item.value === language);
    assert.ok(index >= 0);
    for (const id of ['navigation', 'mode_settings', 'settings_language', 'scroll_option_' + index,
      'settings_back', 'navigation', 'mode_date', 'date_edit_from', 'calendar_cell_11',
      'date_mode_toggle', 'date_mode_shift', 'date_edit_days', 'editor_clear', 'editor_digit_5', 'editor_save']) {
      complete.press(id);
      partial.press(id);
    }
    if (language === 'eu') assert.equal(complete.fields['mode_title:text'], 'Data kalkulatzea');
    assert.ok(complete.fields['date_result:text']);
    assert.ok(complete.fields['collection_expression_0:text']);
    for (const id of ['calendar_month:text', 'date_result:text', 'collection_expression_0:text']) {
      assert.equal(partial.fields[id], complete.fields[id], language + ' ' + id + ' with partial language support');
    }
  }
}

const cs2 = game(process.argv[2], false);
const dota = game(process.argv[3], true);
const p2ce = game(process.argv[5], true);
{
  const { fields, key, hud } = game(process.argv[5], true);
  ['key_4', 'key_2', 'key_escape'].forEach(key);
  assert.deepEqual(hud.state.commands, ['gameui_activate']);
  assert.equal(hud.root.visible, false);
  assert.equal(hud.mirrored['standard_display:text'], '42');
  hud.frame();
  assert.equal(hud.root.visible, false, 'Keep the pause menu in control');
  hud.resume();
  key('key_5');
  assert.equal(fields['standard_display:text'], '425');
}
{
  const { fields, key, hud } = game(process.argv[5], true);
  ['key_6', 'key_pad_multiply', 'key_7'].forEach(key);
  hud.state.consoleEnabled = false;
  key('key_backquote');
  assert.deepEqual(hud.state.commands, []);
  assert.equal(hud.root.visible, true);
  hud.state.consoleEnabled = true;
  for (let i = 0; i < 100; i++) {
    key('key_backquote');
    assert.equal(hud.root.visible, false);
    hud.resume();
  }
  assert.deepEqual(hud.state.commands, Array(100).fill('toggleconsole'));
  key('key_enter');
  assert.equal(fields['standard_display:text'], '42');
  key('mod_ctrl+key_z');
  assert.equal(fields['standard_display:text'], '7');
  assert.deepEqual(hud.mirrored, fields);
  key('key_escape');
  hud.events.MapUnloaded();
  hud.state.ui = 2;
  hud.events.HidePauseMenu();
  hud.frame();
  assert.equal(hud.root.removed, true);
  assert.equal(hud.root.visible, false, 'A delayed resume cannot outlive the map');
}
{
  const { fields, key, press } = game(process.argv[5], true);
  ['key_2', 'mod_shift+key_equal', 'key_pad_3', 'key_pad_enter'].forEach(key);
  assert.equal(fields['standard_display:text'], '5');
  key('mod_ctrl+key_z');
  assert.equal(fields['standard_display:text'], '3');
  key('mod_ctrl+key_y');
  assert.equal(fields['standard_display:text'], '5');
  ['navigation', 'mode_programmer', 'base_HEX'].forEach(press);
  ['key_a', 'key_b', 'key_backspace'].forEach(key);
  assert.equal(fields['programmer_display:text'], 'A');
  ['navigation', 'mode_length'].forEach(press);
  ['key_delete', 'key_4', 'key_2'].forEach(key);
  assert.equal(fields['value_from_label:text'], '42');
  ['navigation', 'mode_date', 'date_mode_toggle', 'date_mode_shift', 'date_edit_days'].forEach(press);
  ['key_delete', 'key_7', 'key_enter'].forEach(key);
  assert.equal(fields['date_edit_days_label:text'], '7');
  ['navigation', 'mode_graphing'].forEach(press);
  ['key_x', 'mod_shift+key_6', 'key_2', 'key_enter'].forEach(key);
  assert.equal(fields['graph_entry_0_label:text'], 'x^2');
}
// Supply only the DOM properties used by the Source 1 surface adapter.
const previewFields = {};
const previewPanels = new Map(layout.map(([id]) => [id, {
  set textContent(value) { previewFields[id + ':text'] = value; },
  classList: { toggle(name, flag) { previewFields[id + ':' + name] = flag; } },
}]));
const { connect } = await import(pathToFileURL(process.argv[4]));
const preview = connect({ getElementById: id => previewPanels.get(id) });
const actions = [];
const reference = [];
// Send only changes to the map so the in-game fixture stays small.
const amounts = new Map();
function awardChanges() {
  const data = dota.awards(), changes = [Object.keys(data.unlocked).length];
  for (const item of achievements) {
    const value = progress(data, item);
    if (value !== (amounts.get(item.id) || 0)) {
      amounts.set(item.id, value);
      changes.push(item.id, value);
    }
  }
  return changes;
}
// Capture controls which can change independently of the numeric readout.
// Use a compact string to keep the test fixture small in Source's script VM.
function viewState(mode, field) {
  const flag = (id, name = 'Selected') => cs2.fields[id + ':' + name] ? '1' : '0';
  const open = id => cs2.fields[id + ':Hidden'] ? '0' : '1';
  const memory = flag('collection_memory');
  if (mode === 'standard') return memory;
  if (mode === 'scientific') return memory + field('science_0_label') + flag('science_1') +
    flag('scientific_key_0') + flag('science_hyp') + open('science_options') +
    (open('science_options') === '1' ? flag('science_options', 'FunctionMenu') : '') + field('scientific_key_3_label');
  if (mode === 'programmer') return memory + field('programmer_word_label') +
    ['BIN', 'OCT', 'DEC', 'HEX'].find(key => flag('base_' + key) === '1') +
    open('programmer_bits') + open('programmer_bitwise_menu') + open('programmer_shift_menu') +
    field('programmer_key_3_label');
  if (mode === 'graphing') return flag('graph_key_0') + flag('graph_hyp') + open('graph_menu') +
    (open('graph_menu') === '1' ? field('graph_function_0_label') : '') + flag('graph_trace_toggle');
  if (mode === 'date') return open('date_mode_menu') + flag('date_mode_shift') + flag('date_mode_subtract', 'Checked');
  if (Object.hasOwn(CONVERTER_MODE_TO_CATEGORY, mode)) return flag('value_to', 'ActiveAmount') +
    (mode === 'currency' ? flag('currency_crypto', 'On') : '');
  return '';
}
function test(...ids) {
  for (const id of ids) {
    cs2.press(id);
    dota.press(id);
    p2ce.press(id);
    preview(id);
    for (const [key, value] of Object.entries(cs2.fields)) {
      assert.equal(dota.fields[key], value, 'Dota 2 ' + key + ' after ' + id);
      assert.equal(p2ce.fields[key], value, 'P2:CE ' + key + ' after ' + id);
      assert.equal(previewFields[key], value, 'Source 1 preview ' + key + ' after ' + id);
    }
    actions.push(id);
    if (process.env.ROSELT_CHAMBER_REFERENCE) {
      const field = name => cs2.fields[name + ':text'] ?? '';
      const mode = Object.keys(cs2.fields).find(key => /^mode_\w+:Selected$/.test(key) && cs2.fields[key])?.slice(5, -9);
      let count = 0;
      while (count < collectionSize && !cs2.fields['collection_row_' + count + ':Hidden']) count++;
      reference.push([id, mode, field(mode + '_display'), field(mode + '_expression'),
        field('value_from_label'), field('value_to_label'), field('date_result'),
        cs2.fields['collection_row_0:Hidden'] ? '' : field('collection_expression_0'),
        cs2.fields['collection_row_0:Hidden'] ? '' : field('collection_entry_0'),
        field('graph_angle_label'), field('graph_thickness_label'), field('graph_entry_0_label'),
        field('graph_bound_xMin_label'), field('graph_bound_xMax_label'), field('graph_bound_yMin_label'),
        field('graph_bound_yMax_label'), field('settings_theme_label'), field('settings_language_label'),
        field('graph_analysis_title'), field('graph_analysis_error'), field('graph_trace'),
        field('converter_reference'), !cs2.fields['number_editor:Hidden'], field('editor_title'),
        field('editor_value'), field('editor_error'), !cs2.fields['graph_options_panel:Hidden'],
        mode === 'graphing' ? Object.keys(cs2.fields).find(key =>
          key.startsWith('graph_canvas:PlotTheme_') && cs2.fields[key])?.split('PlotTheme_')[1] : null,
        mode === 'graphing' && !cs2.fields['option_picker:Hidden']
          ? [field('picker_page'), ...Array.from({ length: pickerRows }, (_, i) => field('picker_option_' + i + '_label'))]
          : null, viewState(mode, field), count, awardChanges()]);
    }
  }
}
function mode(id) {
  test('navigation', 'mode_' + id);
  assert.equal(dota.fields['mode_' + id + ':Selected'], true, id);
}

if (process.env.ROSELT_CHAMBER_REFERENCE && process.env.ROSELT_CHAMBER_PRECISION === '1') {
  const { exercisePrecision } = await import('../source1/tests/keypad-cases.mjs');
  exercisePrecision(test, mode);
  writeFileSync(process.env.ROSELT_CHAMBER_REFERENCE, JSON.stringify(reference));
  assert.deepEqual(p2ce.hud.mirrored, p2ce.fields, 'The paused HUD mirrors every control');
console.log(actions.length, 'precision actions matched across all three game controllers.');
  process.exit(0);
}

// Also exercise arithmetic from the actual keypads, without command input.
if (process.env.ROSELT_CHAMBER_REFERENCE) {
  const { exerciseKeypads } = await import("../source1/tests/keypad-cases.mjs");
  exerciseKeypads(test, mode);
  const keypad = (name, ...keys) => test(...keys.map(index => name + '_key_' + index));
  const standard = (...keys) => keypad('standard', ...keys);
  const scientific = (...keys) => keypad('scientific', ...keys);
  standard(17,21,21,19,16,21,0,23,23,2,12,19,18,5,11,17,23,2);
  standard(16,7,18,23,2,17,6,2,13,16,21,21,19,17,21,23,2);
  standard(18,7,21,23,14,2,16,22,17,19,16,22,18,23,2);
  test('clear_history');
  mode('scientific');
  scientific(27,29,28,19,21,34,34,4,3,27,11,28,29,21,12,34,3);
  scientific(1,14,27,34,3,27,10,3,28,0,15,27,16,34,3,27,0,25,17,34,3);
  scientific(17,13,3,28,10,3,27,30,3,26,8,3,28,15,21,34,3);
  scientific(21,22);
  test('science_2','science_option_0');
  scientific(3,23,32);
  test('science_2','science_option_1');
  scientific(3,21,22);
  test('science_2','science_option_2');
  scientific(3);
  test('clear_history');
  mode('programmer');
  keypad('programmer',21,22,24,18,29,29,3,22,1,23,29,3);
  test('base_HEX');
  keypad('programmer',0,25,24,21,29,3);
  test('base_DEC','clear_history');
  mode('standard');
}
test('standard_key_17', 'standard_key_19', 'standard_key_18', 'standard_key_23');
assert.equal(dota.fields['standard_display:text'], '5');
test('standard_key_23', '!undo', '!redo', '!paste 456.123', 'standard_memory_4', 'collection_memory',
  'memory_add_0', 'memory_subtract_0', 'collection_item_0', 'clear_history', 'collection_history',
  'collection_item_0', '!hidecalculator', '!calc');
test('!paste -12,75', '!undo', '!redo', '!paste 12', 'standard_key_18', '!hidecalculator', '!calculator');
mode('scientific');
test('!paste 30', 'science_2', 'science_option_0', 'science_0', 'science_1', 'scientific_key_0',
  'scientific_key_5', '!undo', '!redo', 'scientific_memory_4');
mode('programmer');
test('base_HEX', '!paste 2a', '!undo', '!redo', 'base_BIN', '!paste 10001', 'base_DEC', '!paste 0');
test('base_HEX', 'programmer_key_0', 'programmer_key_25', 'programmer_bits_open');
for (let i = 0; i < 64; i++) test('bit_' + i);
test('programmer_keys_open', 'programmer_word', 'programmer_word', 'base_BIN', 'base_DEC',
  'programmer_bitwise', 'bitwise_5', 'programmer_shift', 'programmer_shift_left');
mode('date');
test('date_edit_from', 'calendar_next', 'calendar_prev', 'calendar_today', 'date_edit_to', 'calendar_cell_11',
  'date_mode_toggle', 'date_mode_shift', 'date_edit_days', 'editor_clear', 'editor_digit_5', 'editor_save',
  'date_mode_subtract', 'date_mode_add');
for (const id of Object.keys(CONVERTER_MODE_TO_CATEGORY)) {
  mode(id);
  const key = (id === 'currency' ? 'currency' : 'converter') + '_key_';
  test('unit_from', 'scroll_option_0', 'unit_to', 'scroll_option_1', key + 9, key + 4, key + 14,
    key + 8, 'value_to', key + 1, key + 5);
  if (id === 'currency') test('currency_crypto', 'unit_from', 'picker_search_toggle', 'picker_letter_U',
    'picker_letter_S', 'picker_letter_D', 'scroll_option_0');
}
mode('graphing');
test('!plot x^2', 'graph_entry_0', 'graph_trace_toggle', 'graph_trace_zone_20', 'graph_style_0',
  'graph_color_0', 'graph_line_0', 'graph_options', 'graph_bound_xMax', 'editor_clear', 'editor_digit_8',
  'editor_save', 'graph_left', 'graph_angle', 'graph_thickness', 'graph_reset', 'graph_options',
  'graph_analyze_0', 'graph_analysis_close', 'graph_remove_0', '!plot sin(x)', 'graph_zoom_in', 'graph_zoom_out');
test('graph_reset', 'graph_zoom_in', 'graph_zoom_in', 'graph_options', 'graph_bound_yMax');
assert.equal(dota.fields['editor_value:text'], '6.4');
test('editor_close', 'graph_options');
test('graph_reset', 'graph_angle', 'graph_angle', '!plot x^2', 'graph_trace_zone_25');
assert.equal(cs2.fields['graph_trace:text'], 'x = 2.5    y = 6.25');
test('graph_visibility_0', 'graph_visibility_0', 'graph_trace_zone_0', 'graph_trace_zone_40',
  '!plot x=y^2', 'graph_trace_zone_18');
assert.equal(cs2.fields['graph_trace:text'], 'x = 1    y = -1');
test('graph_analyze_0', 'graph_analysis_close', '!plot y', 'graph_analyze_0', 'graph_analysis_close',
  '!plot 1/x', 'graph_trace_zone_20');
assert.equal(cs2.fields['graph_trace:text'], '');
test('graph_trace_toggle', 'graph_key_3', 'graph_key_6', 'graph_key_8', 'graph_key_5', 'graph_key_24',
  'graph_key_26', 'graph_key_12', 'graph_key_34', 'graph_style_0', 'graph_cursor_left_0',
  'graph_key_29', 'graph_key_27', 'graph_cursor_right_0', 'graph_key_34', 'graph_style_0');
for (const key of [7, 10, 11, 25, 30]) {
  test('graph_key_3', 'graph_key_' + key, 'graph_key_8', 'graph_key_12', 'graph_key_34');
}
test('graph_key_3', 'graph_key_0', 'graph_group_trig', 'graph_function_0', 'graph_key_8',
  'graph_key_12', 'graph_key_34', 'graph_key_0', 'graph_key_3', 'graph_key_26', 'graph_key_33',
  'graph_key_22', 'graph_key_19', 'graph_key_8', 'graph_key_34', 'graph_trace_toggle',
  'graph_trace_zone_30', 'graph_trace_toggle', '!plot sin(x)');
test('graph_trace_toggle', 'graph_trace_zone_24', '!plot 1e-3x', '!plot exp(x)', '!plot 3 root (x-10)',
  '!plot 2 logbase (x^3)', '!plot (x-9) mod 3', '!plot dms(x+0.5)', '!plot degrees(x+0.3)',
  '!plot x=exp(y)', '!plot 2x^2-3(x+1)', 'graph_trace_toggle', '!plot sin(x)');
if (process.env.ROSELT_CHAMBER_REFERENCE) {
  const enter = value => test('editor_clear', ...[...value].map(c =>
    'editor_digit_' + (c === '-' ? 'minus' : c === '.' ? 'decimal' : c)), 'editor_save');
  const bound = (name, value) => {
    test('graph_bound_' + name);
    enter(value);
    assert.equal(cs2.fields['number_editor:Hidden'], true);
  };
  test('graph_reset', '!plot x', 'graph_options', 'graph_bound_xMin');
  for (const value of ['', '-', '-.', '10', '9.9999', '-1000000.00001', '9999999999999999']) {
    enter(value);
    assert.ok(cs2.fields['editor_error:text']);
  }
  test('editor_digit_minus', 'editor_digit_decimal', 'editor_digit_2', 'editor_close');
  bound('xMin', '-.375');
  bound('xMax', '3.14159265358979');
  bound('yMin', '-18.85');
  bound('yMax', '4.');
  test('graph_up', 'graph_left', 'graph_zoom_in', 'graph_zoom_in', 'graph_down', 'graph_right',
    'graph_zoom_out', 'graph_trace_toggle', 'graph_trace_zone_9', 'graph_trace_zone_31');
  for (const key of ['xMin', 'xMax', 'yMin', 'yMax']) test('graph_bound_' + key, 'editor_close');
  test('graph_trace_toggle', 'graph_reset', 'graph_options', '!plot x-999999');
  test('graph_options');
  bound('xMax', '999999.002');
  bound('xMin', '999999');
  test('graph_trace_toggle', 'graph_trace_zone_20', 'graph_right', 'graph_trace_zone_30',
    ...Array(5).fill('graph_zoom_in'), 'graph_trace_zone_7', 'graph_bound_xMin', 'editor_close',
    '!plot sin(x-999999)', '!plot abs(x-999999)', '!plot sqrt(x-999999)',
    'graph_trace_toggle', 'graph_reset', '!plot x');
  bound('xMin', '-500000');
  bound('xMax', '499999');
  test('graph_zoom_out', 'graph_zoom_out', 'graph_bound_xMax', 'editor_close', 'graph_reset');
  for (let i = 1; i < themePickerRows; ++i) {
    test('graph_theme', ...Array(Math.floor(i / pickerRows)).fill('picker_next'), 'picker_option_' + (i % pickerRows));
  }
  test('graph_theme');
  assert.equal(cs2.fields['picker_filter:text'], 'Search themes');
  test('picker_next', 'picker_prev', 'picker_close', 'graph_theme', 'picker_letter_S',
    'picker_letter_O', 'picker_letter_U', 'picker_option_0', 'graph_theme', 'picker_letter_M',
    'picker_letter_A', 'picker_backspace', 'picker_reset', 'picker_option_0', 'graph_options', '!plot sin(x)');
  test('graph_trace_toggle');
  for (const formula of ['sin(x)', 'cos(x)', 'tan(x)', '1/x', 'sqrt(x)', 'ln(x)', '2^x', 'x^3-2*x+0.125',
    'sin(pi*x)', 'cos(x*pi/2)', 'exp(x/100000)-1', 'ln(1+x/100000)', 'degrees(x+0.3)',
    'dms(x+0.2)', 'floor(999999+0.001*x)', 'x=sin(pi*y)']) {
    test('!plot ' + formula, ...[0, 1, 8, 17, 19, 20, 21, 23, 30, 39, 40].map(i => 'graph_trace_zone_' + i));
  }
  test('graph_trace_toggle', '!plot sin(x)');
  // Switch through Settings, change modes with panels open, and test the
  // calculator timeline while viewing another mode or a collection.
  mode('standard');
  test('clear_history', 'standard_memory_0');
  for (let i = 1; i <= 22; i++) test('!paste ' + i, 'standard_memory_4');
  test('collection_memory');
  assert.equal(cs2.fields['collection_row_20:Hidden'], true);
  test('collection_item_19', 'memory_clear_1', 'memory_subtract_0', 'collection_history',
    '!paste 0', 'standard_key_19', 'standard_key_16', ...Array(62).fill('standard_key_23'));
  assert.equal(cs2.fields['collection_row_59:Hidden'], false);
  test('collection_item_59', 'clear_history');
  for (let i = 0; i < 2; i++) test('!paste 3', 'standard_key_19', 'standard_key_17', 'standard_key_23');
  assert.equal(cs2.fields['collection_row_1:Hidden'], true);
  test('!paste 34', 'standard_key_19', 'standard_key_18', 'standard_key_23', 'standard_memory_4',
    'collection_memory', 'memory_add_0', '!undo', '!redo', 'collection_memory', 'collection_history');
  mode('scientific');
  test('!paste 4', 'scientific_key_0', 'science_2', 'science_hyp');
  mode('settings');
  test('settings_back', 'science_2', 'navigation', 'navigation_close', 'scientific_key_5',
    'science_2', 'science_shift', 'science_hyp', 'science_3', 'science_3', 'science_2',
    'science_0', 'science_2', 'scientific_key_0', 'scientific_key_3', 'scientific_key_3', '!paste 9');
  mode('programmer');
  test('base_DEC', '!paste 5', 'programmer_bits_open', 'bit_1', 'programmer_bitwise', 'programmer_bitwise',
    'programmer_shift', 'programmer_shift', 'navigation', 'navigation_close');
  mode('standard');
  test('!undo', '!redo');
  mode('programmer');
  test('bit_3', '!undo', '!redo', 'programmer_keys_open', '!undo', '!redo', 'programmer_bits_open');
  mode('settings');
  test('settings_back', 'bit_0', 'programmer_keys_open');
  mode('length');
  test('converter_key_9', 'unit_to', 'scroll_option_3', 'value_to', 'converter_key_5');
  mode('length');
  mode('time');
  mode('length');
  test('collection_item_0', 'value_from');
  mode('currency');
  test('currency_crypto', 'currency_key_9');
  mode('settings');
  test('settings_back', 'collection_item_0');
  mode('date');
  test('date_mode_toggle');
  mode('standard');
  test('!undo', '!redo');
  mode('date');
  test('date_mode_toggle');
  mode('graphing');
  test('graph_options', 'graph_group_trig', 'graph_key_0', 'graph_hyp');
  mode('settings');
  test('settings_back', 'graph_group_trig', 'graph_group_function', 'graph_group_function',
    'graph_key_0', 'graph_options');
  // Stored numbers use the displayed precision. Programmer memory keeps
  // the full signed integer until it is recalled at a specific word size.
  mode('standard');
  test('standard_key_2', 'standard_memory_0', 'collection_memory', 'standard_key_16', 'standard_key_7',
    'standard_key_18', 'standard_key_23', 'standard_memory_4', 'standard_key_2', 'standard_memory_1',
    'standard_key_11', 'standard_key_18', 'standard_key_23', 'memory_add_0',
    'memory_subtract_0', 'standard_key_2', 'collection_item_0', 'standard_key_3', 'standard_key_2');
  test('!paste 1234567.89123', 'standard_memory_4', 'standard_key_2', 'standard_key_16', 'standard_key_7',
    'standard_key_21', 'standard_key_23', 'memory_add_0', 'standard_memory_1', 'collection_item_0',
    'standard_key_2', 'standard_memory_0');
  mode('scientific');
  test('scientific_memory_0', 'collection_memory', '!paste -3', 'scientific_memory_4', 'scientific_key_3',
    'scientific_memory_1', 'scientific_key_5', 'scientific_key_3', 'scientific_key_27', 'scientific_key_29',
    'collection_item_0', 'scientific_key_34', 'scientific_key_3', 'scientific_key_27', 'scientific_key_10',
    'scientific_memory_4', 'scientific_key_3', 'collection_item_0', 'scientific_key_5',
    'scientific_key_3', 'scientific_memory_0');
  mode('programmer');
  test('programmer_keys_open', 'base_DEC', 'collection_memory', 'clear_history', '!paste 5000',
    'programmer_memory_4', 'memory_add_0', 'base_HEX', 'collection_item_0', 'base_DEC',
    'programmer_word');
  assert.equal(cs2.fields['programmer_word_label:text'], 'BYTE');
  test('!paste 127', 'programmer_memory_4',
    'memory_add_0', 'collection_item_0', 'programmer_word', 'collection_item_0',
    'memory_subtract_0', 'memory_clear_0', 'collection_item_0', 'clear_history');
}
mode('settings');
for (const picker of ['settings_theme', 'settings_language']) {
  test(picker, 'picker_search_toggle', 'picker_letter_Z', 'picker_letter_Z', 'picker_letter_Z');
  assert.equal(cs2.fields['picker_empty:Hidden'], false);
  assert.equal(cs2.fields['picker_empty:text'], 'No matches');
  test('picker_reset', 'picker_dismiss_scrim');
}
test('settings_repeat');
assert.equal(layout.filter(([key]) => key.startsWith('document_line_')).length, documentLineCount);
for (const link of ['license', 'readme', 'release', 'source', 'feedback']) {
  test('settings_link_' + link);
  const lines = documents[link];
  for (let i = 0; i < documentLineCount; i++) {
    const key = 'document_line_' + i;
    assert.equal(cs2.fields[key + ':Hidden'], i >= lines.length, link + ' visibility ' + i);
    if (i < lines.length) assert.equal(cs2.fields[key + ':text'].trim(), lines[i], link + ' line ' + i);
  }
  test('document_close');
}
assert.equal(documents.license.join('\n'), readFileSync('LICENSE', 'utf8').trim().replaceAll('\r\n', '\n'));
assert.equal(documents.release.at(-1), readFileSync('RELEASE-NOTES.md', 'utf8').trim().split('\n').at(-1));
for (let i = 0; i < themePickerRows; i++) test('settings_theme', 'theme_option_' + i);
for (let i = 0; i < getSupportedLanguages().length; i++) test('settings_language', 'scroll_option_' + i);
test('settings_back');
if (process.env.ROSELT_CHAMBER_REFERENCE) {
  const { exerciseAwards } = await import('../source1/tests/keypad-cases.mjs');
  mode('settings');
  // Language names and their ordering change with the current locale.
  test('settings_language', 'picker_search_toggle', ...[...'ENGLISH'].map(c => 'picker_letter_' + c),
    'scroll_option_0', 'settings_back');
  exerciseAwards(test, mode);
  for (const [host, filename, local] of [[cs2, process.argv[2], false], [dota, process.argv[3], true], [p2ce, process.argv[5], true]]) {
    let data = host.awards();
    assert.deepEqual(achievements.filter(a => !data.unlocked[a.id]).map(a => a.id), [4,5,6,50]);
    // Restore each host's own progress one calculation before the threshold.
    for (const id of [4,5,6]) {
      const profile = local ? host.storage.calculator : JSON.parse(JSON.parse(host.storage.saved)['player:test']);
      const entries = new Map(profile.storage);
      data.values.calculations = achievements[id - 1].goal - 1;
      entries.set(achievementStorageKey, JSON.stringify(data));
      const saved = { storage: [...entries] };
      const store = local ? { calculator: saved } : { saved: JSON.stringify({ 'player:test': JSON.stringify(saved) }) };
      const trial = game(filename, local, null, store);
      assert.ok(!trial.awards().unlocked[id] && !trial.awards().unlocked[50]);
      ['navigation','mode_standard','standard_key_17','standard_key_19','standard_key_18','standard_key_23'].forEach(trial.press);
      data = trial.awards();
      assert.ok(data.unlocked[id]);
      assert.equal(!!data.unlocked[50], id === 6);
    }
    assert.equal(Object.keys(data.unlocked).length, achievements.length);
  }
  console.log('All achievements earned in all three Panorama controllers, with staged calculation milestones.');
}
for (const [filename, local] of [[process.argv[2], false], [process.argv[3], true], [process.argv[5], true]]) {
  const store = {};
  const { fields, press, awards } = game(filename, local, null, store);
  assert.equal(fields['mode_achievements:Hidden'], true);
  ['standard_key_17','standard_key_19','standard_key_18','standard_key_23'].forEach(press);
  assert.ok(awards().unlocked[1]);
  assert.equal(fields['mode_achievements:Hidden'], true);
  ['navigation','mode_settings','settings_achievements','settings_back','navigation','mode_achievements','award_set_1'].forEach(press);
  assert.equal(fields['settings_achievements:On'], true);
  assert.equal(fields['award_total:text'], '1 of 100 unlocked');
  assert.equal(fields['award_status_2:text'], '1 / 10');
  assert.equal(fields['award_item_1:Earned'], true);
  press('award_filter_Locked');
  assert.equal(fields['award_item_1:Hidden'], true);
  assert.equal(fields['award_item_2:Hidden'], false);
  press('award_filter_Unlocked');
  assert.equal(fields['award_item_1:Hidden'], false);
  assert.equal(fields['award_item_2:Hidden'], true);
  assert.equal(fields['award_group_8:Hidden'], true);
  ['settings_back','navigation','mode_settings','settings_achievements','settings_back',
    '!copy','!paste 0','!paste'].forEach(press);
  assert.equal(fields['standard_display:text'], '5');
  assert.equal(fields['mode_achievements:Hidden'], true);
  assert.ok(awards().unlocked[76] && awards().unlocked[77]);
  const reload = game(filename, local, null, store);
  assert.equal(reload.fields['mode_achievements:Hidden'], true);
  ['navigation','mode_settings','settings_achievements','settings_back'].forEach(reload.press);
  const visible = game(filename, local, null, store);
  assert.equal(visible.fields['mode_achievements:Hidden'], false);
  ['navigation','mode_achievements','award_set_8'].forEach(visible.press);
  assert.equal(visible.fields['award_total:text'], '3 of 100 unlocked');
  assert.equal(visible.fields['award_item_91:Earned'], false);
  ['settings_back','standard_key_14','standard_key_11','standard_key_8','standard_key_23',
    'navigation','mode_achievements','award_set_8'].forEach(visible.press);
  assert.equal(visible.fields['award_item_91:Earned'], true);
}
if (process.env.ROSELT_CHAMBER_REFERENCE) writeFileSync(process.env.ROSELT_CHAMBER_REFERENCE, JSON.stringify(reference));
if (process.env.ROSELT_TEST_ACTIONS) writeFileSync(process.env.ROSELT_TEST_ACTIONS, JSON.stringify(actions));
assert.deepEqual(p2ce.hud.mirrored, p2ce.fields, 'The paused HUD mirrors every control');
console.log(actions.length, 'actions matched in CS2, Dota 2, P2:CE and the Source 1 JS preview across', Object.keys(cs2.fields).length, 'shared HUD fields.');
