// Test both games' event wiring using their generated scripts and panel IDs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { CONVERTER_MODE_TO_CATEGORY } from '../../scripts/config.js';
import { getSupportedLanguages } from '../../scripts/i18n.js';
import { themePickerRows } from './layout-data.js';

const layout = JSON.parse(readFileSync(0, 'utf8'));

function game(filename, dota) {
  const fields = {};
  const events = {};
  const panels = new Map(layout.map(([id, paneltype]) => [id, {
    id, paneltype,
    Children: () => [],
    SetHasClass(name, on) { fields[id + ':' + name] = !!on; },
    set text(value) { fields[id + ':text'] = String(value); },
    get text() { return fields[id + ':text'] ?? ''; },
    SetPanelEvent(name, handler) { events[id + ':' + name] = handler; },
  }]));
  const root = { Children: () => [...panels.values()], GetParent: () => null, FindChildTraverse: () => null };
  const player = { GetPlayerSlot: () => 0, GetPlayerName: () => 'test', GetPlayerPawn: () => null, IsBot: () => false };
  class CustomHudLayout {
    SetHasClassForPlayer(slot, id, name, on) { panels.get(id).SetHasClass(name, on); }
    SetDialogVariableStringForPlayer(slot, id, key, value) { panels.get(id).text = value; }
    SetInputCaptureEnabled() {}
  }
  const hud = new CustomHudLayout();
  const Instance = {
    FindEntitiesByName: () => [hud], GetAllPlayerControllers: () => [player],
    GetSaveData: () => '{}', SetSaveData() {},
  };
  for (const name of ['Activate', 'PlayerActivate', 'PlayerReset', 'PlayerDisconnect', 'PlayerChat', 'CustomHudClicked']) {
    Instance['On' + name] = handler => { events[name] = handler; };
  }
  const context = {
    Instance, CustomHudLayout, Console: { Log() {}, SetConvar() {} }, CSMoveType: { NONE: 0 },
    GameUI: { CustomUIConfig: () => ({}) },
    GameEvents: { Subscribe(name, handler) { events[name] = handler; } },
    $: { GetContextPanel: () => root, Schedule(delay, fn) { fn(); }, Msg() {} },
  };
  // The CS2 host normally provides this module. Supply its exports in the VM above.
  const script = readFileSync(filename, 'utf8')
    .replace(/^import .*?from "cs_script\/point_script";$/m, '')
    .replaceAll('import.meta', '({})');
  runInNewContext(script, context, { filename });
  if (!dota) events.Activate();
  function press(id) {
    if (id.startsWith('!')) {
      if (dota) events.calculator_command({ text: id });
      else events.PlayerChat({ player, text: id });
    } else if (dota) {
      assert.ok(events[id + ':onactivate'], 'Missing button handler for ' + id);
      events[id + ':onactivate']();
    } else events.CustomHudClicked({ player, layout: hud, buttonId: id });
  }
  return { fields, press };
}

const cs2 = game(process.argv[2], false);
const dota = game(process.argv[3], true);
let checks = 0;
function test(...ids) {
  for (const id of ids) {
    cs2.press(id);
    dota.press(id);
    for (const [key, value] of Object.entries(cs2.fields)) {
      assert.equal(dota.fields[key], value, key + ' after ' + id);
    }
    checks++;
  }
}
function mode(id) {
  test('navigation', 'mode_' + id);
  assert.equal(dota.fields['mode_' + id + ':Selected'], true, id);
}

test('standard_key_17', 'standard_key_19', 'standard_key_18', 'standard_key_23');
assert.equal(dota.fields['standard_display:text'], '5');
test('standard_key_23', '!undo', '!redo', '!paste 456.123', 'standard_memory_4', 'collection_memory',
  'memory_add_0', 'memory_subtract_0', 'collection_item_0', 'clear_history', 'collection_history',
  'collection_item_0', '!hidecalculator', '!calc');
mode('scientific');
test('!paste 30', 'science_2', 'science_option_0', 'science_0', 'science_1', 'scientific_key_0',
  'scientific_key_5', '!undo', '!redo', 'scientific_memory_4');
mode('programmer');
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
mode('settings');
test('settings_repeat', 'settings_link_license', 'document_close', 'settings_link_readme', 'document_close',
  'settings_link_release', 'document_close', 'settings_link_source', 'document_close');
for (let i = 0; i < themePickerRows; i++) test('settings_theme', 'theme_option_' + i);
for (let i = 0; i < getSupportedLanguages().length; i++) test('settings_language', 'scroll_option_' + i);
test('settings_back');
console.log(checks, 'actions matched across', Object.keys(cs2.fields).length, 'shared HUD fields.');
