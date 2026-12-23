import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calendarParts, dateFormatsForLocale } from '../mods/panorama/date-formats.js';

test('Persian year transitions use the calendar boundaries the engine build measured', () => {
  const info = dateFormatsForLocale('fa-IR');
  const date = new Date(0);
  for (let y = 1; y <= 9999; y++) {
    const offset = info.starts.charCodeAt(y);
    date.setUTCFullYear(y, 0, offset + 1);
    assert.deepEqual(calendarParts(date, info), { year: y - 621, month: 0, day: 1 });
    date.setUTCDate(date.getUTCDate() - 1);
    const previous = calendarParts(date, info);
    assert.equal(previous.year, y - 622);
    assert.equal(previous.month, 11);
    assert.ok(previous.day === 29 || previous.day === 30);
  }
});

test('Embedded date fields match the localized calendar including History and month headings', () => {
  const formats = {
    month: { month: 'long' },
    short: { day: '2-digit', month: 'short' },
    long: { day: '2-digit', month: 'long' },
    weekday: { day: '2-digit', month: 'long', weekday: 'long' },
  };
  for (const locale of ['fa-AF', 'fa-IR', 'th-TH', 'sd-Arab-PK', 'en-US']) {
    const info = dateFormatsForLocale(locale);
    const digits = value => String(value).replace(/\d/g, d => info.digits[Number(d)]);
    for (const [key, options] of Object.entries(formats)) {
      const fmt = new Intl.DateTimeFormat(locale, { ...options, year: 'numeric', timeZone: 'UTC' });
      const { months, weekdays, pattern } = info.styles[key];
      for (const iso of ['0001-01-01', '0100-12-31', '0621-03-22', '1582-10-14', '1582-10-15',
        '2024-02-29', '2024-03-19', '2024-03-20', '2024-09-22', '2025-03-20', '9999-12-31']) {
        const date = new Date(iso);
        const { year, month, day } = calendarParts(date, info);
        const values = {
          year: (year < 0 ? info.minus : '') + digits(Math.abs(year)),
          month: months[month],
          day: digits(String(day).padStart(2, '0')),
          weekday: weekdays[date.getUTCDay()],
        };
        const actual = pattern.map(({ type, value }) => values[type] ?? value).join('');
        assert.equal(actual, fmt.format(date), locale + ' ' + key + ' ' + iso);
      }
    }
  }
});
