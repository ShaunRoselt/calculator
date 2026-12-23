import english from '../../assets/i18n/en.json';
import dateFormats from 'calculator-native-dates';
import { calendarParts } from './date-formats.js';

// The native calculator shares the web model, with narrow adapters for the
// browser services used while calculating: translations and collection storage.
let collections = new Map();

export function useCollections(storage) {
  collections = storage;
}

export const localStorage = {
  getItem: (key) => collections.get(key) ?? null,
  setItem: (key, value) => collections.set(key, value),
};

export const document = { documentElement: {}, getElementById: () => null };
export const window = { innerWidth: 1280, innerHeight: 720 };
export const HTMLCanvasElement = class {};

// URL values only identify embedded translations in the native runtime.
export const URL = class {
  constructor(path, base) {
    this.href = String(base) + String(path);
  }
};

export async function fetch(url) {
  if (String(url.href ?? url).endsWith('/assets/i18n/en.json')) {
    return { ok: true, json: async () => english };
  }
  return { ok: false };
}

class EmbeddedDateFormat {
  constructor(locale = 'en-US', options = {}) {
    this.locale = Object.hasOwn(dateFormats, locale) ? locale : 'en-US';
    this.data = dateFormats[this.locale];
    const { styles, digits } = this.data;
    this.pattern = styles[options.weekday ? 'weekday' : options.month === 'short' ? 'short' : options.day ? 'long' : 'month'];
    this.digits = digits;
  }

  resolvedOptions() {
    return { locale: this.locale };
  }

  formatToParts(date) {
    const { pattern, months, weekdays } = this.pattern;
    const localize = (value) => value.replace(/\d/g, (digit) => this.digits[Number(digit)]);
    const { year, month, day } = calendarParts(date, this.data);
    const values = {
      year: (year < 0 ? this.data.minus : '') + localize(String(Math.abs(year))),
      month: months[month],
      day: localize(String(day).padStart(2, '0')),
      weekday: weekdays[date.getUTCDay()],
    };
    return pattern.map(({ type, value }) => ({ type, value: values[type] ?? value }));
  }

  format(date) {
    return this.formatToParts(date).map(({ value }) => value).join('');
  }
}

function supportedIntl() {
  try {
    const intl = globalThis.Intl;
    new intl.Collator('en').compare('a', 'b');
    new intl.DateTimeFormat('en').format(new Date(0));
    // A runtime may implement Intl but only ship some of the game's
    // locales. Avoid silently falling back to the machine's language.
    const NativeDateFormat = intl.DateTimeFormat;
    if (typeof NativeDateFormat.supportedLocalesOf !== 'function') return intl;
    class GameDateFormat extends NativeDateFormat {
      constructor(locale, options) {
        if (typeof locale === 'string' && Object.hasOwn(dateFormats, locale)
            && !NativeDateFormat.supportedLocalesOf(locale).length) {
          return new EmbeddedDateFormat(locale, options);
        }
        super(locale, options);
        // Partial ICU builds can advertise support while supplying only
        // root placeholders such as "M01" for a requested month name.
        if (Object.hasOwn(dateFormats, locale) && options?.month &&
            this.formatToParts(new Date(0)).some(p => p.type === 'month' && /^M\d\d$/.test(p.value))) {
          return new EmbeddedDateFormat(locale, options);
        }
      }
    }
    return Object.create(intl, { DateTimeFormat: { value: GameDateFormat } });
  } catch {
    // Some CS2 builds expose Intl but lack ICU data in map scripts.
    return {
      Collator: class { compare(a, b) { return a < b ? -1 : Number(a > b); } },
      DateTimeFormat: EmbeddedDateFormat,
    };
  }
}

export const Intl = supportedIntl();
