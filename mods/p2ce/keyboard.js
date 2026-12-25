import { converterKeypad, currencyKeypad, graphKeypad, keys } from '../panorama/layout-data.js';
import { CONVERTER_MODE_TO_CATEGORY } from '../../scripts/config.js';

const grids = { ...keys, graph: graphKeypad, converter: converterKeypad, currency: currencyKeypad };
const buttons = Object.fromEntries(Object.entries(grids).map(([name, grid]) => {
  const ids = new Map();
  grid.flat().forEach((key, index) => {
    if (key) ids.set(key.value || key.action, name + '_key_' + index);
  });
  return [name, ids];
}));

function button(session, value) {
  if (session.navigation || session.calendar || session.document) return;
  if (session.editor) {
    if (/^[0-9]$/.test(value)) return 'editor_digit_' + value;
    return { '-': 'editor_digit_minus', '.': 'editor_digit_decimal', enter: 'editor_save',
      backspace: 'editor_erase', clear: 'editor_clear' }[value];
  }
  if (session.picker) {
    if (/^[a-z]$/.test(value)) return 'picker_letter_' + value.toUpperCase();
    return { backspace: 'picker_backspace', clear: 'picker_reset', space: 'picker_space' }[value];
  }
  const mode = session.state.mode;
  let grid = mode;
  if (mode === 'graphing') grid = 'graph';
  else if (mode !== 'currency' && CONVERTER_MODE_TO_CATEGORY[mode]) grid = 'converter';
  const ids = buttons[grid];
  if (!ids) return;
  if (value === 'enter') return ids.get(grid === 'graph' ? 'plot' : 'equals');
  if (value === 'clear') return ids.get('clear-all') || ids.get('clear-entry') || ids.get('clear');
  if (value === '.') return ids.get('.') || ids.get('decimal') || ids.get(',');
  if (mode === 'programmer' && /^[a-f]$/.test(value)) value = value.toUpperCase();
  return ids.get(value);
}

// Bind only on the interactive HUD. The controller handles Esc and the console.
export function keyboard(surface, { session, press, send }) {
  const bindings = {
    enter: 'enter', pad_enter: 'enter', equal: 'enter', backspace: 'backspace', delete: 'clear',
    minus: '-', period: '.', comma: '.', pad_decimal: '.', pad_plus: '+', pad_minus: '-',
    pad_multiply: '*', pad_divide: '/', slash: '/', space: 'space',
  };
  for (const char of '0123456789abcdefghijklmnopqrstuvwxyz') bindings[char] = char;
  for (const digit of '0123456789') bindings['pad_' + digit] = digit;
  function bind(key, value) {
    $.RegisterKeyBind(surface, key, () => {
      const id = button(session, value);
      if (id) press(id);
    });
  }
  for (const [key, value] of Object.entries(bindings)) bind('key_' + key, value);
  for (const [key, value] of Object.entries({ equal: '+', 8: '*', 9: '(', 0: ')', 6: '^', 5: 'percent' })) {
    bind('mod_shift+key_' + key, value);
  }
  for (const [key, action] of Object.entries({ z: 'undo', y: 'redo', c: 'copy', v: 'paste' })) {
    $.RegisterKeyBind(surface, 'mod_ctrl+key_' + key, () => {
      if (!session.navigation && !session.editor && !session.picker && !session.document) send('!' + action);
    });
  }
}
