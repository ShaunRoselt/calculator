// Author local calendar patterns and digits once for all game engines.
const makeDate = (month, day) => new Date(Date.UTC(2024, month, day));
const referenceDate = makeDate(0, 22);
let persianStarts;

// One printable byte per year. Each byte is the zero-based day of the
// Gregorian year on which the Persian year starts. Include year zero so
// we can display January and February of Gregorian year 1.
function newYearOffsets() {
  if (persianStarts) return persianStarts;
  const format = new Intl.DateTimeFormat('en', {
    calendar: 'persian', timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric',
  });
  const date = new Date(0);
  persianStarts = Array.from({ length: 10000 }, (_, y) => {
    const jan = date.setUTCFullYear(y, 0, 1);
    const apr = date.setUTCFullYear(y, 3, 1);
    const parts = Object.fromEntries(format.formatToParts(date).map(p => [p.type, Number(p.value)]));
    const ordinal = (apr - jan) / 86400000 + 1 - parts.day;
    if (parts.month !== 1 || parts.year !== y - 621 || ordinal < 65 || ordinal > 90) {
      throw new Error('Unexpected Persian year boundary for ' + y);
    }
    return String.fromCharCode(ordinal);
  }).join('');
  return persianStarts;
}

export function dateFormatsForLocale(locale) {
  const digits = Array.from({ length: 10 }, (_, digit) => new Intl.NumberFormat(locale).format(digit));
  const { calendar } = new Intl.DateTimeFormat(locale).resolvedOptions();
  const starts = calendar === 'persian' ? newYearOffsets() : undefined;
  // Sample inside the month being named, including months crossing December.
  const sample = m => starts ? makeDate(0, starts.charCodeAt(2024) + Math.min(m, 6) * 31 +
    Math.max(m - 6, 0) * 30 + 10) : makeDate(m, 22);
  const styles = {};
  for (const [style, option] of Object.entries({
    month: { month: 'long' },
    short: { day: '2-digit', month: 'short' },
    long: { day: '2-digit', month: 'long' },
    weekday: { weekday: 'long', day: '2-digit', month: 'long' },
  })) {
    const format = new Intl.DateTimeFormat(locale, {
      ...option, year: 'numeric', timeZone: 'UTC',
    });
    const part = (date, type) => format.formatToParts(date).find((item) => item.type === type)?.value ?? '';
    styles[style] = {
      pattern: format.formatToParts(referenceDate),
      months: Array.from({ length: 12 }, (_, month) => part(sample(month), 'month')),
      weekdays: option.weekday ? Array.from({ length: 7 }, (_, day) => part(makeDate(0, day + 7), 'weekday')) : [],
    };
  }
  const minus = starts ? new Intl.NumberFormat(locale).format(-1).slice(0, -1) : undefined;
  return { digits, styles, calendar, starts, minus };
}

// Only presentation changes. The calculator edits and computes Gregorian days.
export function calendarParts(date, { calendar, starts }) {
  let year = date.getUTCFullYear();
  if (calendar === 'persian') {
    const jan = new Date(0);
    const offset = () => Math.floor((date - jan.setUTCFullYear(year, 0, 1)) / 86400000) - starts.charCodeAt(year);
    let n = offset();
    if (n < 0) {
      year--;
      n = offset();
    }
    return { year: year - 621, month: n < 186 ? Math.floor(n / 31) : 6 + Math.floor((n - 186) / 30),
      day: 1 + (n < 186 ? n % 31 : (n - 186) % 30) };
  }
  // ICU's Buddhist calendar uses Julian days before the Gregorian cutover.
  if (calendar === 'buddhist' && date < Date.UTC(1582, 9, 15)) {
    const days = Math.floor(date / 86400000) + 719164;
    year = Math.floor((4 * days + 3) / 1461) + 1;
    let day = days - Math.floor((year - 1) * 1461 / 4) + 1;
    const lengths = [31, year % 4 ? 28 : 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    let month = 0;
    while (day > lengths[month]) day -= lengths[month++];
    return { year: year + 543, month, day };
  }
  return { year: calendar === 'buddhist' ? year + 543 : year, month: date.getUTCMonth(), day: date.getUTCDate() };
}
