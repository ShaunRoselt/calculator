// Drive the actual panel IDs and let the shared controllers supply the
// expected readout, expression and History after every individual key.
import { keys } from '../../panorama/layout-data.js';
import { UNIT_CATEGORIES } from '../../../scripts/config.js';
import themes from '../../../assets/themes/data/index.json' with { type: 'json' };

function pressSequence(test, name, sequence) {
  const values = keys[name].flat().map(key => key.value || key.action);
  test(...sequence.split(' ').map(token => {
    if (token.includes('_')) return token;
    const index = values.indexOf(token === '2nd' ? 'noop' : token);
    if (index < 0) throw Error('Unknown ' + name + ' key ' + token);
    return name + '_key_' + index;
  }));
}

// Complement the ordinary replay with the remaining unlock conditions.
// All actions go through actual controls, including the optional menu entry.
export function exerciseAwards(test, mode) {
  const standard = sequence => pressSequence(test, 'standard', 'clear-all ' + sequence);
  const science = sequence => pressSequence(test, 'scientific', 'clear-all clear-all ' + sequence);
  mode('standard');
  standard('6 * 7 equals');
  standard('9 0 0 0 + 1 equals');
  for (const n of ['69','420','1337','80085','1000000','1.618033989']) {
    standard([...n].join(' ') + ' + 0 equals');
  }
  test('!copy', '!paste 0', '!paste', '!undo', '!redo');
  for (let i = 0; i < 100; i++) test('standard_memory_4');
  mode('scientific');
  science('1 + 1 equals');
  science('2 ^ 1 1 equals');
  science('1 ' + '+ 1 '.repeat(10) + 'equals');
  mode('programmer');
  for (const radix of ['BIN', 'OCT', 'DEC']) {
    pressSequence(test, 'programmer', 'base_' + radix + ' clear-entry 1 + 1 equals');
  }
  mode('settings');
  test('settings_theme', 'theme_option_' + (1 + themes.themes.findIndex(t => t.id === 'south-africa')), 'settings_back');
  mode('currency');
  test('unit_from', 'picker_search_toggle', 'picker_letter_Z', 'picker_letter_A', 'picker_letter_R', 'scroll_option_0');
  for (let i = 0; i < 10; i++) test('unit_from', 'scroll_option_' + i);
  for (const [name, category, from, to] of [
    ['length','Length','Kilometers','Miles'], ['temperature','Temperature','Celsius','Kelvin'],
  ]) {
    mode(name);
    const option = unit => 'scroll_option_' + UNIT_CATEGORIES[category].findIndex(item => item.name === unit);
    test('unit_from', option(from), 'converter_key_1', 'converter_key_9', 'unit_to', option(to), 'value_from');
  }
  test(...[1,10,3,11,14,9,7,12].map(i => 'converter_key_' + i));
  mode('date');
  test('date_mode_toggle', 'date_mode_difference');
  for (const [field, date] of [['from','19000101'], ['to','20000101']]) {
    test('date_edit_' + field, 'calendar_enter_date', 'editor_clear',
      ...[...date].map(c => 'editor_digit_' + c), 'editor_save');
  }
  mode('graphing');
  for (let i = 1; i <= 5; i++) test('graph_entry_' + (i - 1), '!plot x+' + (1000 + i));
  for (let i = 6; i <= 100; i++) test('!plot x+' + (1000 + i));
}

// Extended fixture for rounding, operand formatting and repeat equals.
// Start each case clean so one failure cannot affect subsequent results.
export function exercisePrecision(test, mode) {
  const numbers = ['0.1', '0.2', '0.3', '1.25', '2.45', '3.5', '9.999999999999', '999999999999',
    '0.0000001', '1234567890123456', '123.456', '0.625', '99.95', '1.000000001'];
  for (const name of ['standard', 'scientific']) {
    if (name === 'scientific') mode(name);
    const clear = name === 'standard' ? 'clear-all ' : 'clear-all clear-all ';
    const run = expression => pressSequence(test, name, clear + 'clear_history ' + expression);
    for (const [i, number] of numbers.entries()) {
      const a = [...number].join(' ');
      const b = [...numbers[(i + 3) % numbers.length]].join(' ');
      for (const op of ['+', '-', '*', '/']) {
        run([a, op, b, 'equals equals'].join(' '));
        run([b, op, a, 'square equals'].join(' '));
        run([a, op, b, 'equals reciprocal equals'].join(' '));
      }
      if (name === 'scientific') {
        for (const op of ['sqrt', 'square', 'reciprocal', 'ln', 'log',
          'science_2 science_option_0', 'science_2 science_option_1', 'science_2 science_option_2']) {
          run([a, op, 'equals'].join(' '));
        }
      }
    }
    // The number stored for arithmetic and the editable spelling can differ.
    // Copy the exact readout, replace it, and restore it in the same mode.
    for (const raw of ['12.500', '-0,25', '.75', '2.50e-3', '+42', '0012.', '0.1234567890123456']) {
      pressSequence(test, name, clear + 'clear_history');
      test('!paste ' + raw, '!copy', '!paste 0', '!paste', '!undo', '!redo');
      pressSequence(test, name, '+ 1 equals');
    }
    test('!paste 42', '!paste 2e308', '!paste 1.8e308', '!paste 12e307', '!paste 42');
    test('!paste 12.50');
    pressSequence(test, name, 'backspace 6');
    test('!paste 5.00');
    pressSequence(test, name, '7');
    run('1 * 1 equals equals equals');
    run('1 / 1 equals equals equals');
    if (name === 'standard') {
      run('0 . 5 negate backspace backspace 6');
      run('5 '.repeat(128) + 'negate');
      test('!copy', '!paste 0', '!paste');
    }
    // Long keypad entries exercise editing separately from the rounded
    // number used for arithmetic. Keep the original digits until equals.
    for (const raw of ['565656565656565656565656565656', '0.123456789012345678901234567890',
      '0.00000000000000000000000000625', '1234567890'.repeat(6) + '1234',
      '9'.repeat(128), '0.' + '0'.repeat(103) + '12345678901234567890123']) {
      run([...raw].join(' ') + ' backspace 7');
      test('!copy', '!paste 0', '!paste', '!undo', '!redo');
      pressSequence(test, name, '+ 1 equals');
      run([...raw].join(' ') + ' + 1 equals');
    }
    for (const raw of ['1.234567890123456789e+54', '3.141592653589793e+90',
      '8.76543210987654321e-75', '1.23e-96', '1.2e100',
      '1.618033988749895e200', '1.2345678901234567e-180', '1e-308',
      '2.2250738585072014e-308', '5e-324', '1e-325']) {
      pressSequence(test, name, clear + 'clear_history');
      test('!paste ' + raw);
      pressSequence(test, name, '* 3 equals equals / 2 equals');
    }
  }
}

export function exerciseKeypads(test, mode) {
  function run(name, cases, clear) {
    for (const sequence of cases) {
      pressSequence(test, name, [clear, sequence, clear, 'clear_history'].join(' '));
    }
  }

  run('standard', [
    '8 + 6 * 3 equals', '9 sqrt + 2 equals', '2 + 3 square equals', '4 * 9 sqrt equals',
    '3 negate square equals', '5 percent', '2 + + 3 equals equals equals', '4 + * 2 equals',
    '2 + equals', '2 + 3 clear-entry equals', '2 + 3 backspace equals', '2 + 3 negate equals equals',
    '4 * 2 percent equals equals', '1 0 0 - 2 0 percent equals equals', '0 / 0 equals',
    'negate 1 2 3 backspace', '2 . 0 0 * 0 . 5 equals', '9 sqrt sqrt reciprocal equals negate equals',
    '4 . 5 reciprocal', '1 / 7 equals * 7 equals'
  ], 'clear-all');

  // Standard keeps the accumulator at binary64 precision but reads the
  // second operand back from the display after a unary operation.
  const standard = [];
  for (const op of ['+', '-', '*', '/']) {
    for (const rhs of ['3 . 6', '4 negate', '1 0 percent', '2 sqrt', '6 reciprocal',
      '9 . 0 0', '2 square', '0 negate', '9 backspace 7']) {
      standard.push('6 . 2 5 ' + op + ' ' + rhs + ' equals equals');
    }
    for (const suffix of ['4 clear-entry 1', 'clear-entry 1', 'negate 1', 'backspace 6',
      '3 standard_memory_4 1 standard_memory_1', '9 sqrt percent', '3 0 percent percent',
      '4 negate backspace', 'sqrt', 'negate', '4 negate negate', '3 percent 4',
      '5 equals 6', '3 equals backspace', '3 equals negate', '3 equals square', '4 equals clear-entry']) {
      standard.push('5 ' + op + ' ' + suffix + ' equals');
    }
  }
  for (const value of ['9999999999999999', '1234567890123456', '0.0000001', '9.999999999999',
    '7 negate', '0.1', '0.3', '0.4', '9.5', '100', '999999', '1000000000']) {
    const entry = value.includes(' ') ? value : value.split('').join(' ');
    for (const key of ['sqrt', 'reciprocal', 'square']) standard.push(entry + ' ' + key + ' + 1 equals');
  }
  run('standard', standard, 'clear-all');
  test('standard_memory_0');

  mode('scientific');
  const scientific = cases => run('scientific', cases, 'clear-all clear-all');
  scientific([
    'pi * 2 equals', 'e ^ 2 equals', '2 ^ 3 ^ 2 equals', '1 . 5 factorial', '4 1 factorial',
    '3 negate factorial', '3 exp 2 equals', '3 exp negate 2 equals', '1 ( 3 + 2 ) equals',
    '2 + 3 * 4 equals equals', '2 - 3 square equals', '2 * pi equals', '2 + ( 3 * 4 ) sqrt equals',
    '1 0 log', '1 0 ln', '2 ^ negate 3 equals', '1 / 3 equals * 3 equals', '2 + 3 backspace 4 equals',
    '2 ^ 3 equals equals', '2 0 factorial equals', '4 mod 3 equals', '0 log', '0 ln', '0 reciprocal',
    '9 negate sqrt', '8 2nd sqrt', '2nd 3 2nd square', '- 3 * 2 equals', '3 - - 2 equals',
    '3 * - 2 equals', '2 ^ - 3 equals', '1 . 4 negate * 2 equals', '1 0 + 2 negate equals',
    '( 2 + 3 ) - 2 equals', '1 / ( 3 + 2 ) equals', '1 + 2 ( 3 + 4 ) equals',
    '( 1 + 2 ) ( 3 + 4 ) equals', '1 + ( 2 * ( 3 + 4 ) ) sqrt equals',
    '1 + 2 sqrt equals', '1 + 2 ln equals', '1 + 2 exp equals', '1 + 2 ^ 3 equals',
    '1 + 3 negate * 2 equals', '1 + 3 sqrt * 2 equals', '2 negate ^ 2 equals', '2 negate 2nd square',
    '2 - 3 equals ^ 2 equals', '1 + 1 / 8 equals equals', '1 7 1 factorial', '1 7 0 factorial',
    '0 + 3 equals', '1 * 2 * 3 equals equals', '4 * ( 1 + 2 ) equals equals', '2 * pi + e equals',
    '4 / 3 equals * 3 equals', '3 + 3 backspace backspace + 1 equals',
    '2 + 3 backspace backspace backspace equals', '2 + equals', '( 1 equals', '. 1 . 3 equals',
    '3 sqrt equals equals', '1 0 pow10', '1 0 exp', '9 0 science_2 science_option_1',
    '9 0 science_2 science_option_2', '1 8 0 science_2 science_option_0',
    '1 . 2 5 + 0 . 1 square equals equals', '0 . 1 + 0 . 2 - 0 . 3 equals',
    '2 . 4 5 / 9 9 9 9 9 9 9 9 9 9 9 9 equals equals', '3 . 5 + 0 . 0 0 0 0 0 0 1 equals equals',
    '1 . 0 0 0 0 0 0 0 0 1 ln', '1 . 0 0 0 0 0 0 0 0 1 log',
    '0 . 0 0 0 0 0 0 1 science_2 science_option_0',
    '1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 science_2 science_option_2',
    '9 0 science_2 science_option_3', '0 science_2 science_option_4',
    '1 8 0 science_2 science_option_5', '1 2 3 4 5 6 7 8 . 5 science_3 science_option_1',
    '1 2 3 4 5 6 7 8 . 5 negate science_3 science_option_2', '2 . 0 0 0 0 0 0 0 0 1 factorial',
    '1 . 2 science_3 science_option_4', '2 . 3 science_3 science_option_5',
    '9 . 2 negate science_3 science_option_5', '2 . 3 0 6 science_3 science_option_5',
    '2 . 3 0 5 9 5 science_3 science_option_5'
  ]);

  // Circular, inverse, hyperbolic, inverse hyperbolic, then the functions menu.
  // The random number key cannot give matching outputs in independent VMs.
  for (const prefix of ['3 0 science_2', '0 . 5 science_2 science_shift', '1 science_2 science_hyp',
    '0 . 5 science_2 science_shift science_hyp', '1 . 2 5 science_3']) {
    for (let i = 0; i < 6; i++) {
      if (prefix.endsWith('science_3') && i === 3) continue;
      scientific([prefix + ' science_option_' + i]);
    }
  }

  mode('programmer');
  run('programmer', [
    '2 + 3 * 4 equals', '1 - 2 equals', '1 / 0 equals', '2 lsh 3 equals', '2 negate rsh 1 equals',
    '3 mod 2 equals', '2 + 3 negate equals', '1 2 3 backspace backspace', '1 2 3 equals equals',
    'base_HEX A B D E F backspace base_DEC'
  ], 'clear-entry');
  // Check signed results, expression labels, history, and repeated equals
  // after every bitwise operation, including at the sign bit of each word.
  for (const width of [64, 32, 16, 8]) {
    const cases = [];
    for (let index = 0; index < 6; index++) {
      for (const left of ['5', '5 negate']) {
        cases.push(left + ' programmer_bitwise bitwise_' + index + (index === 5 ? '' : ' 3 equals equals'));
      }
    }
    for (const op of ['lsh', 'rsh', '+', '-', '*', '/', 'mod']) {
      for (const right of ['0', '3', '2 negate', '6 4']) cases.push('9 negate ' + op + ' ' + right + ' equals');
    }
    cases.push('1 2 7 + 1 equals', '2 5 5 + 1 equals', '1 2 8 negate', '1 2 8 * 4 1 equals',
      'base_HEX A F + F F equals base_BIN base_OCT base_DEC',
      '1 programmer_bits_open bit_0 bit_' + (width - 1) + ' programmer_keys_open backspace',
      '9 negate base_HEX backspace base_BIN backspace base_OCT backspace base_DEC',
      '1 negate base_HEX F base_DEC', '2 5 6 backspace', '1 2 8 / 1 negate equals');
    run('programmer', cases, 'clear-entry');
    test('programmer_word');
  }
  mode('standard');
}
