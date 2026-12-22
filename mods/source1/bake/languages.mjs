// Run with the authoring Node runtime, as in mods/panorama/bundle.js.
// Electron's bundled ICU also lacks date formats for several languages.
import { getSupportedLanguages, getCurrentLocale, useLoadedTranslations } from '../../../scripts/i18n.js';
import { getSettingsLanguageOptions } from '../../../scripts/Views/Settings.js';
import { dateFormatsForLocale } from '../../panorama/date-formats.js';
import { getCurrencyOptions } from '../../../scripts/currencyData.js';

const options = {}, calendars = {};
for (const {value} of getSupportedLanguages()) {
  useLoadedTranslations(value, {}, {});
  const locale = getCurrentLocale();
  options[value] = getSettingsLanguageOptions(locale);
  calendars[value] = {
    ...dateFormatsForLocale(locale),
    rtl: new Intl.Locale(locale).getTextInfo().direction === 'rtl',
  };
}
// Build currency names, symbols and ordering with the same ICU data as
// the Panorama bundles. Electron's ICU can return only a code for a name.
process.stdout.write(JSON.stringify({ options, calendars, currencies: getCurrencyOptions() }));
