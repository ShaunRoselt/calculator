import { dateFormatsForLocale } from './date-formats.js';
import { documents, documentLineCount } from './documents.js';
import { pathToFileURL } from 'node:url';
import { readdir, readFile } from 'node:fs/promises';
import * as currencies from '../../scripts/currencyData.js';
import { getCurrentLocale, getSupportedLanguages, useLoadedTranslations } from '../../scripts/i18n.js';
import { getSettingsLanguageOptions } from '../../scripts/Views/Settings.js';

const [esbuildPath, output, game] = process.argv.slice(2);
const { build } = await import(pathToFileURL(esbuildPath));

const currencyConstants = Object.entries(currencies)
  .filter(([, value]) => typeof value !== 'function')
  .map(([name, value]) => `export const ${name} = ${JSON.stringify(value)};`);
const currencyOptions = currencies.getCurrencyOptions();
const currencyDetails = Object.fromEntries(currencyOptions.flatMap(({ code, name }) => {
  const details = currencies.getCurrencyDetails(name);
  return [[code, details], [name, details]];
}));
const currencyModule = `
${currencyConstants.join('\n')}
const sortedOptions = ${JSON.stringify(currencyOptions)};
const detailsByName = ${JSON.stringify(currencyDetails)};
export function getCurrencyOptions({ includeCryptocurrencies = true } = {}) {
  return sortedOptions.filter((currency) => includeCryptocurrencies || currency.type !== 'crypto');
}
export function getCurrencyDetails(name) {
  if (Object.hasOwn(detailsByName, name)) return detailsByName[name];
  const label = String(name || '').trim();
  const code = label.toUpperCase() || 'CUR';
  return { label: label || 'Unknown Currency', symbol: code, code, type: 'fiat' };
}
`;

const languageDirectory = new URL('../../assets/i18n/', import.meta.url);
const nativeSections = ['common', 'converter', 'errors', 'date', 'graph', 'history', 'memory',
  'navigation', 'programmer', 'calculator', 'settings', 'modes', 'categories', 'units', 'currencies'];
const languageFiles = (await readdir(languageDirectory)).filter((name) => name.endsWith('.json'));
const languages = Object.fromEntries(await Promise.all(languageFiles.map(async (name) => {
  const source = JSON.parse(await readFile(new URL(name, languageDirectory), 'utf8'));
  const game = Object.fromEntries(nativeSections.map((key) => [key, source[key]]));
  game.landingPage = { menus: { noMatches: source.landingPage?.menus?.noMatches } };
  return [name.slice(0, -5), game];
})));
const dateFormats = {};
const dateLocales = new Set(['en-US']);
const languageOptions = {};
for (const { value } of getSupportedLanguages()) {
  useLoadedTranslations(value, {}, {});
  const locale = getCurrentLocale();
  dateLocales.add(locale);
  if (Object.hasOwn(languages, value)) {
    languageOptions[value] = getSettingsLanguageOptions(locale)
      .filter((option) => Object.hasOwn(languages, option.value));
  }
}
for (const locale of dateLocales) dateFormats[locale] = dateFormatsForLocale(locale);
const nerdamerDirectory = new URL('../../assets/vendor/nerdamer/', import.meta.url);
const [nerdamerSource, nerdamerLicense, decimalLicense] = await Promise.all(
  ['bundle.js', 'LICENSE.txt', 'Decimal.js.LICENSE.txt'].map((name) => readFile(new URL(name, nerdamerDirectory), 'utf8')),
);

await build({
  entryPoints: [`mods/${game}/controller.js`],
  bundle: true,
  format: ['dota2', 'p2ce'].includes(game) ? 'iife' : 'esm',
  platform: 'neutral',
  target: 'es2022',
  external: ['cs_script/*'],
  define: { 'import.meta.url': '"file:///calculator/scripts/controller.js"' },
  inject: ['mods/panorama/browser-compat.js'],
  charset: 'utf8',
  outfile: output,
  plugins: [{
    name: 'calculator-native-assets',
    setup(builder) {
      // Resolve the original English currency names and symbols before running
      // the map, where Intl and locale-aware sorting may depend on missing ICU.
      builder.onLoad({ filter: /[\\/]scripts[\\/]currencyData\.js$/ }, () => ({
        contents: currencyModule,
        loader: 'js',
      }));
      builder.onResolve({ filter: /^calculator-native-(languages|language-options|nerdamer|documents|dates)$/ }, ({ path }) => ({
        path,
        namespace: 'calculator-native',
      }));
      builder.onLoad({ filter: /languages$/, namespace: 'calculator-native' }, () => ({
        contents: JSON.stringify(languages),
        loader: 'json',
      }));
      builder.onLoad({ filter: /language-options$/, namespace: 'calculator-native' }, () => ({
        contents: JSON.stringify(languageOptions),
        loader: 'json',
      }));
      builder.onLoad({ filter: /documents$/, namespace: 'calculator-native' }, () => ({
        contents: JSON.stringify({ documents, documentLineCount }),
        loader: 'json',
      }));
      builder.onLoad({ filter: /dates$/, namespace: 'calculator-native' }, () => ({
        contents: JSON.stringify(dateFormats),
        loader: 'json',
      }));
      builder.onLoad({ filter: /nerdamer$/, namespace: 'calculator-native' }, () => ({
        contents: `/*! Nerdamer\n${nerdamerLicense}\nDecimal.js\n${decimalLicense}\n*/
          const module = { exports: {} };
          const exports = module.exports;
          ${nerdamerSource}
          export default module.exports;`,
        loader: 'js',
      }));
    },
  }],
});
