// Exercise the same in-app conversions and visible rounding as the shared
// HUD. Check names and ordering independently of the numeric conversion.
import { readFileSync } from 'node:fs';
import { CONVERTER_MODE_TO_CATEGORY, getCurrencyOptions } from '../../../scripts/config.js';
import { state } from '../../../scripts/state.js';
import { getConverterDisplayValue, getUnitsForCategory, syncConverterValues } from '../../../scripts/logic.js';
import { formatNumber } from '../../../scripts/utils.js';
import { getConverterReferenceEntries } from '../../../scripts/Views/UnitConverter.js';

const baked = JSON.parse(readFileSync(process.argv[2], 'utf8')).units;
for (const [index, c] of getCurrencyOptions().entries()) {
  const row = baked.currency[index];
  if (row[0] !== c.name || row[2] !== c.unitsPerUsd || row[3] !== (c.type === 'crypto')
      || row[4] !== c.code || row[5] !== c.symbol) {
    throw Error('Currency catalog mismatch at ' + index + ' for ' + c.code);
  }
}
const exhaustive = process.argv.includes('--all-units');
const cases = [];
state.converter.includeCryptocurrencies = true;
for (const [mode, category] of Object.entries(CONVERTER_MODE_TO_CATEGORY)) {
  state.converter.category = category;
  const units = getUnitsForCategory(category);
  const indices = units.map(unit => baked[mode].findIndex(row =>
    mode === 'currency' ? row[4] === unit.symbol : row[0] === unit.name));
  if (indices.includes(-1) || new Set(indices).size !== baked[mode].length) throw Error('Mismatched units in ' + mode);

  function record(from, to, value) {
    const a = units[from], b = units[to];
    Object.assign(state.converter, {fromUnit: a.name, toUnit: b.name, fromValue: value, lastEdited: 'from'});
    syncConverterValues('from');
    const reference = mode === 'currency'
      ? '1 ' + a.symbol + ' = ' + formatNumber(b.fromBase(a.toBase(1))).replace('.', ',') + ' ' + b.symbol
      : getConverterReferenceEntries(units).map(row => row.value + ' ' + row.symbol).join('   ');
    cases.push([mode, indices[from], indices[to], value, getConverterDisplayValue('to'), reference]);
  }
  for (let from = 0; from < units.length; from++) {
    if (!exhaustive) {
      record(from, from ? 0 : 1, '0.0125');
      continue;
    }
    for (let to = 0; to < units.length; to++) {
      if (from === to) continue;
      for (const value of ['1', '118.6', '0.0125']) record(from, to, value);
    }
  }
  if (!exhaustive && mode === 'data') {
    const index = symbol => units.findIndex(unit => unit.symbol === symbol);
    record(index('B'), index('Yi'), '1');
    record(index('YiB'), index('nybl'), '118.6');
    record(index('b'), index('nybl'), '118.6');
  }
}
process.stdout.write(JSON.stringify(cases));
