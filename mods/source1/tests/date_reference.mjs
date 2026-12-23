// Test the shared date model independently of today's date and the HUD.
import { readFileSync } from 'node:fs';
import { useLoadedTranslations } from '../../../scripts/i18n.js';
import { state, getHistoryCollection, replaceHistoryCollection } from '../../../scripts/state.js';
import { commitDateHistory, computeDateResults } from '../../../scripts/logic.js';

const english = JSON.parse(readFileSync(new URL('../../../assets/i18n/en.json', import.meta.url), 'utf8'));
useLoadedTranslations('en', english, english);
Object.defineProperty(globalThis, 'localStorage', { value: { setItem() {} } });
const cases = [];

function date(year, month, day) {
  // Date.UTC treats 0–99 as years in the 1900s. Set the full year explicitly.
  const value = new Date(0);
  value.setUTCFullYear(year, month - 1, day);
  return value.toISOString().slice(0, 10);
}

function record(from, to, operation = '', years = 0, months = 0, days = 0) {
  Object.assign(state.date, {
    mode: operation ? 'shift' : 'difference', from, to, operation, baseDate: from, years, months, days,
  });
  computeDateResults();
  replaceHistoryCollection([], 'date');
  commitDateHistory();
  const { expression, result } = getHistoryCollection('date')[0];
  cases.push([from.replaceAll('-', ''), to.replaceAll('-', ''), operation, String(years), String(months),
    String(days), state.date.result.summary, result, expression]);
}

for (const year of [1, 4, 100, 400, 1500, 1600, 1700, 1800, 1899, 1900, 1904, 1969, 1998, 1999, 2000, 2004,
  2020, 2024, 2026, 2038, 2096, 2099, 2100, 2199, 2299, 2399, 2400, 8888, 9997]) {
  for (let month = 1; month <= 12; month++) {
    for (const from of [date(year, month, 1), date(year, month, 27), date(year, month + 1, 0)]) {
      for (const to of [from, date(year + 1, month, 1), date(year + 2, 2, 28), '0001-01-01', '2000-02-29', '9999-12-31']) {
        record(from, to);
      }
      // Keep each group of shifts within the chamber's four-digit date range.
      for (const offset of [[0, 1, 0], [0, 0, 9], [1, 0, 0], [1, 7, 13], [4, 13, 38], [100, 0, 1]]) {
        if (year + 101 <= 9999) record(from, from, 'add', ...offset);
        if (year - 101 >= 1) record(from, from, 'subtract', ...offset);
      }
    }
  }
}
process.stdout.write(JSON.stringify(cases));
