// Render the changing numbers and text at their actual HUD sizes. A label
// remains a sequence of glyphs. No displayed value is stored in the map.
async function rasterFonts({dates, expressions, captions, widths}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const family = getComputedStyle(document.querySelector('.CalculatorRoot')).fontFamily;
  const digits = '0123456789';
  const numbers = [...digits + '.,−-+()…'];
  const latin = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz:;=/×÷%<>°^√π∞∈∪ℝℤ∅∖·≠≤≥±²³¼½¾'];
  const pairs = Array.from({ length: 100 }, (_, n) => String(n).padStart(2, '0'));
  const binary = Array.from({ length: 16 }, (_, n) => n.toString(2).padStart(4, '0'));
  const fractions = Array.from({ length: 100 }, (_, n) => n + '.');
  const history = numbers.concat(latin, pairs, binary);
  const display = [...digits + '.,−-+E'];
  // Measure the line box and glyphs at the sizes used by fitReadout.
  // Selawik digits are tabular, so the values themselves never need baking.
  const probe = document.createElement('span');
  probe.style.cssText = 'position:absolute;white-space:nowrap;font:300 45px ' + family;
  const marker = document.createElement('span');
  marker.style.display = 'inline-block';
  document.body.append(probe);
  const fitted = new Map();
  const baselines = {};
  function measure(sample, width, chars) {
    probe.style.fontSize = '45px';
    probe.textContent = sample;
    const measured = Math.round(probe.getBoundingClientRect().width);
    if (measured <= width) return;
    const size = Math.floor(450 * width / measured) / 10;
    if (!fitted.has(size)) {
      probe.style.fontSize = size + 'px';
      probe.append(marker);
      baselines[Math.round(size * 100)] = marker.getBoundingClientRect().top - probe.getBoundingClientRect().top;
      fitted.set(size, new Set());
    }
    for (const c of chars) fitted.get(size).add(c);
  }
  for (const sign of ['', '-']) {
    for (let n = 1; n <= 64; n++) {
      measure(sign + '1'.repeat(n).replace(/\B(?=(?:\d{4})+$)/g, ' '), widths.programmer, '01' + sign);
    }
    for (let n = 1; n <= 128; n++) {
      for (const point of ['', '.']) {
        measure(sign + '1'.repeat(n) + point, widths.standard, digits + sign + point);
      }
    }
  }
  probe.remove();
  const result = [];
  const labels = numbers.concat(latin);
  for (const [name, size, weight, chars] of [
    ['type', 11, 400, [...digits]],
    ['type', 12, 400, labels],
    ['bold', 12, 600, [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ']],
    ['type', 13, 400, labels],
    ['type', 14, 400, history.concat(dates, expressions)],
    ['type', 15, 400, labels],
    ['bold', 15.2, 600, []],
    ['type', 15.36, 400, labels],
    ['bold', 15.36, 600, labels],
    ['bold', 15.4, 600, labels],
    ['type', 17, 400, labels],
    ['bold', 19.8, 600, labels],
    ['bold', 17, 600, history.concat(dates)],
    ['type', 16, 400, labels],
    ['type', 18, 400, history.concat(fractions, ['(-', '-0.'], expressions)],
    ['bold', 18, 600, labels],
    ['type', 19, 400, labels],
    ['type', 20, 400, []],
    ['type', 22, 400, labels.concat(['!', '*', '|'])],
    ['bold', 26, 600, [...'Calculatorcommands']],
    ['type', 28, 400, labels],
    ['type', 30, 400, labels],
    ['big', 45, 300, display.concat([...'ABCDFex'])],
    ['big', 91, 300, display.concat([...'ABCDFex'])],
    ['big', 104, 300, display],
    ['heavy', 104, 700, display],
    ...Array.from(fitted, ([size, chars]) => ['big', size, 300, [...chars]]),
  ]) {
    const style = weight + ' ' + size + 'px ' + family;
    await document.fonts.load(style, '0123456789');
    const left = 8, base = Math.ceil(size) + 4;
    canvas.width = 256;
    canvas.height = base + Math.ceil(size / 3) + 4;
    ctx.font = style;
    ctx.fillStyle = 'white';
    // Keep mathematical symbols, superscripts, arrows and dropdowns in
    // the same font as their surrounding labels, including shifted keys.
    for (const text of new Set([...chars, ...(captions[name + size] || '')])) {
      if (/^\s+$/.test(text)) continue;
      const masks = [];
      const width = ctx.measureText(text).width;
      if (left + width + 2 >= canvas.width) throw Error('Glyph group too wide ' + text);
      for (let phase = 0; phase < 4; phase++) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.fillText(text, left + phase / 4, base);
        masks.push(canvas.toDataURL().split(',')[1]);
      }
      result.push([name, size, text, left, base, width / size, masks]);
    }
  }
  return { masks: result, baselines };
}

module.exports = async (page, layouts) => {
  const { graph } = require('../../../assets/i18n/en.json');
  // Share word groups with the smaller fallback atlas. Keeping a whole
  // word on one sprite leaves room for plots and long History lists.
  const dates = ('year years month months week weeks day days ' +
    'Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May ' +
    'June July August September October November December').split(' ');
  const words = Object.values(graph.analysis).join(' ') +
    ' Difference between and Add Subtract to from sin cos tan sinh cosh tanh log ln sqrt abs mod root' +
    ' Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec';
  const captions = {};
  for (const { layers } of Object.values(layouts)) {
    for (const row of layers) {
      if (row[6] !== 'type' || row[8] >= 45) continue;
      const key = (row[10] >= 600 ? 'bold' : 'type') + row[8];
      const chars = captions[key] ??= new Set();
      for (const c of row[7]) chars.add(c);
    }
  }
  const widths = {};
  for (const mode of ['standard', 'scientific', 'programmer']) {
    const [, left, , right] = layouts[mode].layers.find(row => row[0] === mode + '_display');
    widths[mode] = right - left;
  }
  if (widths.standard !== widths.scientific) throw Error('Different numeric readout widths');
  const groups = { dates, widths, expressions: [...new Set(words.match(/[a-zA-Z]{2,}/g))],
    captions: Object.fromEntries(Object.entries(captions).map(([key, chars]) => [key, [...chars].join('')])) };
  const inactiveAlpha = await page.executeJavaScript(
    'Math.round(255 * getComputedStyle(document.getElementById("standard_memory_0_label")).opacity)');
  if (!(inactiveAlpha > 0 && inactiveAlpha < 255)) throw Error('Expected inactive memory controls');
  const raster = await page.executeJavaScript('(' + rasterFonts.toString() + ')(' + JSON.stringify(groups) + ')');
  return { dates, expressions: groups.expressions, inactiveAlpha, ...raster };
};
