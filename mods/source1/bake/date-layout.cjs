// The HUD lays out a whole line in a left-to-right container. A leading
// number, an embedded date and a parenthesized total can each resolve to
// different directions. Measure the order in Chromium before packing the
// map, leaving actual day, month, year and duration values to VScript.
function visualOrder(rows) {
  const pane = document.createElement('div');
  pane.style.cssText = 'position:fixed;top:0;left:0;white-space:pre;visibility:hidden;direction:ltr;font:16px Selawik,sans-serif';
  const nodes = rows.map(row => {
    const line = document.createElement('span');
    line.style.display = 'block';
    line.textContent = row.map(part => part.value).join('');
    pane.append(line);
    return line.firstChild;
  });
  document.body.append(pane);
  try {
    const range = document.createRange();
    return rows.map((row, i) => {
      let start = 0;
      const measured = row.map(part => {
        range.setStart(nodes[i], start);
        start += part.value.length;
        range.setEnd(nodes[i], start);
        return { ...part, left: range.getBoundingClientRect().left };
      }).sort((a, b) => a.left - b.left);
      const mirrored = measured.find(p => p.value === ')' || p.value === '(')?.value === ')';
      return measured.map(({ field, value }) => field ? { field } :
        { value: mirrored && value === '(' ? ')' : mirrored && value === ')' ? '(' : value });
    });
  } finally {
    pane.remove();
  }
}

function dateTemplates(styles, t) {
  const text = value => value.split(/(\s+|[(),])/u).filter(Boolean).map(value => ({ value }));
  const field = (name, value) => ({ field: name, value });
  const date = (style, prefix = '') => styles[style].pattern.flatMap(({ type, value }) =>
    type === 'literal' ? text(value) : field(prefix + type, value));
  const expand = (key, fields) => t('date.' + key).split(/(\{\w+\})/).filter(Boolean)
    .flatMap(part => part.startsWith('{') ? fields[part.slice(1, -1)] : text(part));
  const rows = { long: date('long'), short: date('short'), month: date('month') };
  const parts = date('weekday').filter(p => p.field);
  rows.result = [parts.find(p => p.field === 'weekday'), ...text(', ')];
  for (const part of parts.filter(p => p.field !== 'weekday')) rows.result.push(part, ...text(' '));
  rows.result.pop();
  rows.differenceBetween = expand('history.differenceBetween', { from: date('short', 'a'), to: date('short', 'b') });
  const duration = (unit, digit, name) => expand('duration.' + unit + (digit === 1 ? '.one' : '.other'),
    { count: [field(name, digit === 1 ? '1' : '23')] });
  // One ternary digit per duration component (absent, singular, plural).
  // A shift never contains weeks. The extra total only accompanies a
  // difference of at least one week.
  for (let index = 0; index < 81; index++) {
    const values = ['year', 'month', 'week', 'day'].map((_, i) => Math.floor(index / (3 ** i)) % 3);
    const runs = [];
    for (const [i, unit] of ['year', 'month', 'week', 'day'].entries()) {
      if (!values[i] && (index || i !== 3)) continue;
      if (runs.length) runs.push(...text(', '));
      runs.push(...duration(unit, values[i], 'n' + i));
    }
    rows['duration' + index] = runs;
    if (values[0] || values[1] || values[2]) {
      rows['detail' + index] = [...runs, ...text(' ('), ...duration('day', 2, 'total'), ...text(')')];
    }
    if (!values[2]) {
      for (const key of ['addTo', 'subtractFrom']) {
        rows[key + index] = expand('history.' + key, { date: date('short'), duration: runs });
      }
    }
  }
  return rows;
}

async function compileDateLayouts(page, groups, ref) {
  for (const { calendar, rows } of groups) {
    const results = await page.executeJavaScript('(' + visualOrder.toString() + ')(' +
      JSON.stringify(Object.values(rows)) + ')');
    for (const [i, key] of Object.keys(rows).entries()) {
      calendar.patterns[key] = results[i].map(part => part.field ?? ref(part.value));
    }
  }
}

// ICU can return a suffix as a separate literal. In Central Kurdish
// that changes the final letter of the month when the run is shaped.
function joinMonthSuffix(style) {
  const i = style.pattern.findIndex(part => part.type === 'month');
  const next = style.pattern[i + 1];
  const suffix = next?.type === 'literal' && next.value.match(/^[\p{L}\p{M}]+/u)?.[0];
  if (!suffix) return style;
  const pattern = style.pattern.map(part => ({ ...part }));
  pattern[i].value += suffix;
  pattern[i + 1].value = next.value.slice(suffix.length);
  if (!pattern[i + 1].value) pattern.splice(i + 1, 1);
  return { ...style, pattern, months: style.months.map(month => month + suffix) };
}

// Measure the date field at its final font size. Scaling an already
// rounded 16px text run changes the edge of some 17px date controls.
function dateAdvances(pieces) {
  const label = document.getElementById('date_edit_baseDate_label');
  const font = getComputedStyle(label);
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = font.fontSize + ' ' + font.fontFamily;
  return Object.fromEntries(pieces.map(([id, text]) => [id, ctx.measureText(text).width]));
}

async function measureDates(page, tables, labels) {
  const ids = new Set();
  for (const [, , words, , , calendar] of tables) {
    ids.add(words.date_mode_add_label);
    ids.add(words.date_mode_subtract_label);
    for (const id of [...calendar.digits, ...calendar.months.long, ...calendar.patterns.long, calendar.minus]) {
      if (Number.isInteger(id)) ids.add(id);
    }
  }
  const pieces = Array.from(ids, id => [id, labels[id]]);
  return page.executeJavaScript('(' + dateAdvances.toString() + ')(' + JSON.stringify(pieces) + ')');
}

module.exports = { dateTemplates, compileDateLayouts, measureDates, joinMonthSuffix };
