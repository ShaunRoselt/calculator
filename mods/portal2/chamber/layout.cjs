// Compare the chamber's word wrapping with the actual rendered shared HUD.
// Run with the project's Electron executable after building the map.
const { app } = require('electron');
const { execFileSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { render, work } = require('../renderer.cjs');

async function reset(page) {
  await page.loadFile(path.join(work, 'hud/index.html'));
  await page.executeJavaScript('document.fonts.ready.then(() => true)');
}

function renderedLines() {
  const lines = [];
  const left = document.querySelector('.GraphAnalysisResults').getBoundingClientRect().left;
  const range = document.createRange();
  for (const field of document.querySelectorAll('.GraphAnalysisResults .GraphAnalysisText')) {
    if (!field.clientWidth) continue;
    const walker = document.createTreeWalker(field, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (let i = 0; i < node.length; i++) {
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const { y, right } = range.getBoundingClientRect();
        if (lines.at(-1)?.y !== y) lines.push({ y, text: '' });
        lines.at(-1).text += node.data[i];
        if (node.data[i].trim()) lines.at(-1).width = right - left;
      }
    }
  }
  return lines;
}

function dateNumbers(shift) {
  return [shift ? 'date_edit_baseDate_label' : 'date_edit_from_label',
    'date_result', 'collection_expression_0', 'collection_entry_0'].map(id => {
    const node = document.getElementById(id).firstChild;
    const range = document.createRange();
    return Array.from(node.data.matchAll(/\p{Decimal_Number}+/gu), match => {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const digits = match[0].replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) & 15));
      return { left: range.getBoundingClientRect().left, digits };
    }).sort((a,b) => a.left - b.left).map(number => number.digits).join(' ');
  });
}

async function checkDates(page) {
  const results = execFileSync(process.env.SQUIRREL || 'sq', [path.join(__dirname, 'layout.nut'), '--dates'],
    { cwd: path.resolve(__dirname, '../../..'), encoding: 'utf8' });
  const input = (id, value) => ['date_edit_' + id, ...(value.length === 8 ? ['calendar_enter_date'] : []),
    'editor_clear', ...Array.from(value, c => 'editor_digit_' + c), 'editor_save'];
  const errors = [];
  const languages = new Set();
  let checked = 0;
  for (const line of results.trim().split(/\r?\n/)) {
    const [index, language, kind, ...actual] = line.split('\t');
    const actions = [];
    if (kind === 'difference') {
      await reset(page);
      actions.push('navigation', 'mode_settings', 'settings_language', 'scroll_option_' + index,
        'settings_back', 'navigation', 'mode_date', ...input('from', '20240103'), ...input('to', '20261020'));
    } else if (kind === 'add') {
      actions.push('date_mode_toggle', 'date_mode_shift', ...input('baseDate', '20240103'),
        ...input('years', '1'), ...input('months', '2'), ...input('days', '13'));
    } else {
      assert.equal(kind, 'subtract');
      actions.push('date_mode_subtract');
    }
    await page.executeJavaScript(JSON.stringify(actions) + '.forEach(calculator.press)');
    await page.executeJavaScript('document.fonts.ready.then(() => true)');
    const expected = await page.executeJavaScript('(' + dateNumbers.toString() + ')(' + (kind !== 'difference') + ')');
    assert.equal(actual.length, expected.length);
    expected.forEach((value, i) => {
      if (value !== actual[i]) errors.push({ language, kind, field: i, expected: value, actual: actual[i] });
      checked++;
    });
    languages.add(language);
  }
  assert.ok(languages.size >= 10 && checked === languages.size * 12);
  for (const id of ['fa', 'fa-AF', 'sd', 'th']) assert.ok(languages.has(id), id);
  assert.deepEqual(errors, []);
  console.log(checked, 'date fields matched visual number order in', languages.size, 'RTL or non-Gregorian locales.');
}

async function checkControls(page) {
  const results = execFileSync(process.env.SQUIRREL || 'sq', [path.join(__dirname, 'layout.nut'), '--controls'],
    { cwd: path.resolve(__dirname, '../../..'), encoding: 'utf8' });
  const languages = new Set();
  let checked = 0;
  async function measure(actions, ids) {
    await page.executeJavaScript(JSON.stringify(actions) + '.forEach(calculator.press)');
    return page.executeJavaScript('document.fonts.ready.then(() => ' + JSON.stringify(ids) + `.map(id => {
      const box = document.getElementById(id).getBoundingClientRect();
      return [id, Math.round(box.left), Math.round(box.right)];
    }))`);
  }
  for (const line of results.trim().split(/\r?\n/)) {
    const [index, language, ...boxes] = line.split('\t');
    await reset(page);
    const enabled = await measure(['navigation', 'mode_settings', 'settings_language', 'scroll_option_' + index],
      ['settings_repeat', 'settings_achievements']);
    const disabled = await measure(['settings_repeat', 'settings_achievements'], ['settings_repeat', 'settings_achievements']);
    const tabs = await measure(['settings_back'], ['collection_history', 'collection_memory']);
    const date = await measure(['navigation', 'mode_date', 'date_mode_toggle', 'date_mode_shift',
      'date_edit_baseDate', 'calendar_enter_date', 'editor_clear', ...Array.from('20240103', c => 'editor_digit_' + c),
      'editor_save'], ['date_edit_baseDate', 'date_mode_add', 'date_mode_subtract']);
    const scientific = await measure(['navigation', 'mode_scientific'], ['science_2', 'science_3']);
    const programmer = await measure(['navigation', 'mode_programmer'], ['programmer_bitwise', 'programmer_shift']);
    const graph = await measure(['navigation', 'mode_graphing'],
      ['graph_group_trig', 'graph_group_inequality', 'graph_group_function']);
    assert.equal(boxes.length, 16);
    enabled.concat(disabled, tabs, date, scientific, programmer, graph).forEach(([id, left, right], i) => {
      const [actual, l, r] = boxes[i].split(' ');
      assert.equal(actual, id);
      const delta = Math.max(Math.abs(l - left), Math.abs(r - right));
      assert.ok(left >= 0 && right <= 1920 && right > left && delta === 0,
        language + ' ' + id + ' differs by ' + delta + ' px');
      checked++;
    });
    languages.add(language);
  }
  assert.ok(languages.size >= 106 && checked === languages.size * 16);
  console.log(checked, 'control widths and horizontal positions matched across', languages.size, 'languages.');
}

// Compare the exported palette to the live Settings page. Theme overrides
// can change the lettering independently of the background underneath it.
function preferenceColors(names) {
  const root = document.querySelector('.CalculatorRoot');
  const saved = root.className;
  const channels = value => value.match(/[\d.]+/g).map(Number);
  const light = rgb => rgb.slice(0, 3).reduce((sum, c, i) =>
    sum + [0.2126, 0.7152, 0.0722][i] * (c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4), 0.05);
  try {
    return names.map(id => {
      const name = id === 'system' ? 'dark' : id;
      root.className = 'CalculatorRoot Theme_' + name + (name === 'light' ? ' Light' : '');
      const row = channels(getComputedStyle(document.querySelector('.PreferenceRow')).backgroundColor);
      return ['.PreferenceSymbol', '.TogglePill'].map(selector => {
        const style = getComputedStyle(document.querySelector(selector));
        const fg = channels(style.color);
        const bg = channels(style.backgroundColor);
        const alpha = bg[3] ?? 1;
        const effective = bg.slice(0, 3).map((v, i) => row[i] + (v - row[i]) * alpha);
        const ratio = light(fg) / light(effective);
        return { contrast: Math.max(ratio, 1 / ratio),
          paint: [bg.slice(0, 3).join(' '), Math.round(255 * alpha), fg.slice(0, 3).join(' ')] };
      });
    });
  } finally {
    root.className = saved;
  }
}

function navigationColors(names) {
  const root = document.querySelector('.CalculatorRoot');
  const saved = root.className;
  const channels = value => value.match(/[\d.]+/g).map(Number);
  const rgb = value => channels(value).slice(0, 3).join(' ');
  const alpha = value => Math.round(255 * (channels(value)[3] ?? 1));
  const css = selector => getComputedStyle(document.querySelector(selector));
  try {
    return names.map(id => {
      const name = id === 'system' ? 'dark' : id;
      root.className = 'CalculatorRoot Theme_' + name + (name === 'light' ? ' Light' : '');
      const item = css('#mode_date.Selected');
      const bg = css('.Navigation').backgroundColor;
      return {
        opacity: alpha(bg), fill: rgb(item.backgroundColor), fillOpacity: alpha(item.backgroundColor),
        edge: rgb(item.borderLeftColor), inset: parseFloat(item.borderLeftWidth),
        heading: rgb(css('#navigation_group_calculator').color),
        normal: rgb(css('#mode_standard_label').color), selected: rgb(css('#mode_date_label').color),
      };
    });
  } finally {
    root.className = saved;
  }
}

async function checkPreferences(page) {
  await reset(page);
  await page.executeJavaScript('calculator.press("navigation"); calculator.press("mode_settings")');
  const { themes } = JSON.parse(readFileSync(path.join(work, 'chamber/controls.json'), 'utf8'));
  const names = JSON.stringify(themes.map(theme => theme.id));
  const rows = await page.executeJavaScript('(' + preferenceColors.toString() + ')(' + names + ')');
  rows.forEach((row, i) => {
    assert.deepEqual(row.map(item => item.paint), themes[i].palette.preferences, themes[i].id);
    assert.ok(row[0].contrast >= 3 && row[1].contrast >= 4.5, 'Settings contrast in ' + themes[i].id);
  });
  console.log(rows.length, 'Settings palettes matched the HUD and passed the contrast checks.');
  await reset(page);
  await page.executeJavaScript("['navigation', 'mode_date', 'navigation'].forEach(calculator.press)");
  const menu = await page.executeJavaScript('(' + navigationColors.toString() + ')(' + names + ')');
  const luminance = rgb => rgb.reduce((sum, c, i) =>
    sum + [0.2126, 0.7152, 0.0722][i] * (c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4), 0.05);
  menu.forEach((row, i) => {
    const { palette, id } = themes[i];
    assert.deepEqual(row, palette.menu, id);
    const bg = palette.navigation.split(' ').map(Number);
    const active = row.fill.split(' ').map((c, j) => bg[j] + (c - bg[j]) * row.fillOpacity / 255);
    for (const field of ['heading', 'normal', 'selected']) {
      const ratio = luminance(row[field].split(' ').map(Number)) / luminance(field === 'selected' ? active : bg);
      assert.ok(Math.max(ratio, 1 / ratio) >= 4.5, 'Menu contrast in ' + id + ' for ' + field);
    }
  });
  console.log(menu.length, 'navigation palettes matched the HUD and passed the contrast checks.');
}

function renderedCollection(tab) {
  const panel = document.querySelector('.CollectionBody');
  const { top, bottom } = panel.getBoundingClientRect();
  const buttons = Array.from(panel.querySelectorAll('button')).filter(button =>
    /^(collection_item|memory_(clear|add|subtract))_\d+$/.test(button.id));
  const rows = [];
  for (let offset = 0; offset <= panel.scrollHeight - panel.clientHeight; offset++) {
    panel.scrollTop = offset;
    const boxes = [tab, String(offset)];
    for (const button of buttons) {
      const r = button.getBoundingClientRect();
      if (!r.height || r.bottom <= top || r.top >= bottom) continue;
      // The map only enables MC/M+/M− when their entire button is visible.
      if (button.id.startsWith('memory_') && (r.top < top || r.bottom > bottom)) continue;
      boxes.push([button.id, ...[r.left, Math.max(r.top, top), r.right, Math.min(r.bottom, bottom)]
        .map(Math.round)].join(' '));
    }
    rows.push(boxes);
  }
  return rows;
}

async function checkGraphOptions(page) {
  await reset(page);
  const expected = await page.executeJavaScript(`(async () => {
    ['navigation', 'mode_graphing', 'graph_options'].forEach(calculator.press);
    await document.fonts.ready;
    return ['graph_bound_xMin', 'graph_bound_xMax', 'graph_bound_yMin', 'graph_bound_yMax',
      'graph_angle', 'graph_thickness', 'graph_theme'].map(id => {
        const rect = document.getElementById(id).getBoundingClientRect();
        return [id, ...[rect.left, rect.top, rect.right, rect.bottom].map(Math.round)].join(' ');
    }).sort();
  })()`);
  const output = execFileSync(process.env.SQUIRREL || 'sq', [path.join(__dirname, 'layout.nut'), '--graph-options'],
    { cwd: path.resolve(__dirname, '../../..'), encoding: 'utf8' });
  assert.deepEqual(output.trim().split(/\r?\n/).sort(), expected);
  console.log('Seven graph settings controls matched the shared HUD.');
}

async function checkReadouts(page) {
  await reset(page);
  const binary = '1'.repeat(63);
  for (const [steps, expected, size] of [
    [['navigation', 'mode_programmer', 'base_BIN', '!paste ' + binary], binary, null],
    [['base_HEX'], '7FFFFFFFFFFFFFFF', 91],
    [['base_BIN'], binary, null],
    [['!paste 1'], '1', 91],
  ]) {
    await page.executeJavaScript(JSON.stringify(steps) + '.forEach(calculator.press)');
    const result = await page.executeJavaScript(`(() => {
      const field = document.getElementById('programmer_display');
      return [field.textContent.replace(/\\s/g, ''), field.clientWidth, field.scrollWidth,
        parseFloat(getComputedStyle(field).fontSize)];
    })()`);
    assert.equal(result[0], expected);
    assert.ok(result[1] > 0 && result[2] <= result[1], 'Clipped readout ' + result);
    if (size) assert.equal(result[3], size);
    else assert.ok(result[3] > 0 && result[3] < 45);
  }
  console.log('Full binary QWORD and restored readout sizes matched.');
  for (const [name, five, six] of [['standard', 13, 14], ['scientific', 22, 23]]) {
    await reset(page);
    if (name === 'scientific') await page.executeJavaScript("['navigation','mode_scientific'].forEach(calculator.press)");
    let length = 0;
    for (const target of [22, 23, 24, 32, 64, 128]) {
      const steps = [];
      while (length < target) steps.push(name + '_key_' + (length++ % 2 ? six : five));
      await page.executeJavaScript(JSON.stringify(steps) + '.forEach(calculator.press)');
      const [text, width, full, long] = await page.executeJavaScript(`(() => {
        const field = document.getElementById('${name}_display');
        return [field.textContent, field.clientWidth, field.scrollWidth, field.classList.contains('Long')];
      })()`);
      assert.equal(text, '56'.repeat(64).slice(0, target));
      assert.equal(long, target > 22);
      assert.ok(width > 0 && full <= width, 'Clipped ' + name + ' readout at ' + target);
    }
  }
  console.log('Standard and Scientific readouts fit through 128 digits.');
}

async function checkCollections(page) {
  const results = execFileSync(process.env.SQUIRREL || 'sq', [path.join(__dirname, 'layout.nut'), '--collections'],
    { cwd: path.resolve(__dirname, '../../..'), encoding: 'utf8' });
  const actual = results.trim().split(/\r?\n/);
  await reset(page);
  const entries = ['standard_key_16', 'standard_key_19', 'standard_key_16',
    ...Array(16).fill('standard_key_23'), ...Array(16).fill('standard_memory_4')];
  await page.executeJavaScript(JSON.stringify(entries) + '.forEach(calculator.press)');
  let i = 0, checked = 0;
  for (const tab of ['history', 'memory']) {
    await page.executeJavaScript("calculator.press('collection_" + tab + "')");
    const rows = await page.executeJavaScript('(' + renderedCollection.toString() + ')(' + JSON.stringify(tab) + ')');
    assert.ok(rows.length > 1);
    for (const row of rows) {
      assert.deepEqual(actual[i++].split('\t'), row, tab + ' at scroll position ' + row[1]);
      checked += row.length - 2;
    }
  }
  assert.equal(i, actual.length);
  console.log(checked, 'row and fully visible Memory action targets matched at', i, 'scroll positions.');
}

function renderedEditor(actions) {
  actions.forEach(calculator.press);
  return ['', 'editor_clear', 'editor_save', 'editor_digit_2'].map(id => {
    if (id) calculator.press(id);
    const boxes = [...document.querySelectorAll('#number_editor button')].map(button => {
      const b = button.getBoundingClientRect();
      return [button.id, ...[b.left, b.top, b.right, b.bottom].map(Math.round)].join(' ');
    });
    return [document.querySelector('#editor_title').textContent,
      document.querySelector('#editor_error').textContent, ...boxes];
  });
}

async function checkEditors(page) {
  const cases = ['from', 'to', 'baseDate', 'years', 'months', 'days'].map(field => [
    'navigation', 'mode_date', ...(['from', 'to'].includes(field) ? [] : ['date_mode_toggle', 'date_mode_shift']),
    'date_edit_' + field, ...(['from', 'to', 'baseDate'].includes(field) ? ['calendar_enter_date'] : []),
  ]);
  for (const bound of ['xMin', 'xMax', 'yMin', 'yMax']) {
    cases.push(['navigation', 'mode_graphing', 'graph_options', 'graph_bound_' + bound]);
  }
  const output = execFileSync(process.env.SQUIRREL || 'sq', [path.join(__dirname, 'layout.nut'), '--editors',
    ...cases.map(actions => actions.join(' '))], { cwd: path.resolve(__dirname, '../../..'), encoding: 'utf8' });
  const actual = output.trim().split(/\r?\n/);
  let i = 0, checked = 0;
  for (const actions of cases) {
    await reset(page);
    const rows = await page.executeJavaScript('(' + renderedEditor.toString() + ')(' + JSON.stringify(actions) + ')');
    assert.ok(rows[2][1] && !rows[3][1], 'Expected a validation message and a correction');
    for (const row of rows) {
      assert.deepEqual(actual[i++].split('\t'), row, actions.join(' ') + ' at step ' + i);
      checked += row.length - 2;
    }
  }
  assert.equal(i, actual.length);
  console.log(checked, 'editor controls matched through errors and corrections in', cases.length, 'fields.');
}

function renderedAwards(actions) {
  actions.forEach(calculator.press);
  const list = document.querySelector('#award_scroll');
  list.scrollTop = 0;
  const { top, bottom } = list.getBoundingClientRect();
  const visible = selector => [...list.querySelectorAll(selector)].filter(e => e.clientWidth)
    .map(e => ({ id: e.id, ...e.getBoundingClientRect().toJSON() }));
  const headers = visible('.AwardHeader'), items = visible('.AwardRow');
  const rows = [];
  // Measure once, then intersect the content boxes with the viewport for
  // every pixel of travel. This skips thousands of browser layout passes.
  for (let offset = 0; offset <= list.scrollHeight - list.clientHeight; offset++) {
    const within = r => r.bottom - offset > top && r.top - offset < bottom;
    const boxes = headers.filter(within).map(r => [r.id, r.left, Math.max(r.top - offset, top),
      r.right, Math.min(r.bottom - offset, bottom)].join(' '));
    rows.push([String(offset), ...boxes, ...items.filter(within).map(r => String(r.top - offset))]);
  }
  return rows;
}

async function checkAwards(page) {
  const output = execFileSync(process.env.SQUIRREL || 'sq', [path.join(__dirname, 'layout.nut'), '--awards'],
    { cwd: path.resolve(__dirname, '../../..'), encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  const actual = output.trim().split(/\r?\n/);
  await reset(page);
  const enter = ['standard_key_17', 'standard_key_19', 'standard_key_18', 'standard_key_23',
    'navigation', 'mode_settings', 'settings_achievements', 'settings_back', 'navigation', 'mode_achievements'];
  let i = 0, checked = 0;
  for (const actions of [enter, ['award_set_1'], ['award_filter_Unlocked'],
    ['award_filter_Locked', 'award_set_1', 'award_set_8'],
    ['award_filter_All', ...Array.from({ length: 7 }, (_, n) => 'award_set_' + (n + 1))]]) {
    const rows = await page.executeJavaScript('(' + renderedAwards.toString() + ')(' + JSON.stringify(actions) + ')');
    for (const row of rows) {
      assert.deepEqual(actual[i++].split('\t'), row, actions.join(' ') + ' at pixel ' + row[0]);
      checked += row.length - 1;
    }
  }
  assert.equal(i, actual.length);
  console.log(checked, 'achievement headers and rows matched at', i, 'scroll positions.');
}

function pickerBoxes(actions, offsets) {
  actions.forEach(calculator.press);
  const root = document.querySelector('#option_picker');
  const card = root.querySelector('.OverlayCard');
  const list = root.querySelector(actions.includes('settings_theme') ? '#picker_gallery' : '#picker_scroll_list');
  const empty = root.querySelector('#picker_empty');
  if (empty.clientWidth && empty.textContent !== 'No matches') throw Error(empty.textContent);
  const controls = [card, ...root.querySelectorAll('button')].filter(button =>
    button.clientWidth && button.id !== 'picker_dismiss_scrim');
  return offsets.map(offset => {
    list.scrollTop = offset;
    if (offset !== list.scrollTop) throw Error('Unexpected offset ' + offset);
    const boxes = [];
    for (const button of controls) {
      const r = button.getBoundingClientRect();
      const clip = button.closest('#picker_gallery,#picker_scroll_list')?.getBoundingClientRect() ?? r;
      const top = Math.max(r.top, clip.top), bottom = Math.min(r.bottom, clip.bottom);
      if (top >= bottom) continue;
      boxes.push([button === card ? 'picker_background' : button.id,
        ...[r.left, top, r.right, bottom].map(Math.round)].join(' '));
    }
    return boxes.sort();
  });
}

async function checkPickers(page) {
  const output = execFileSync(process.env.SQUIRREL || 'sq', [path.join(__dirname, 'layout.nut'), '--pickers'],
    { cwd: path.resolve(__dirname, '../../..'), encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  const groups = new Map();
  for (const line of output.trim().split(/\r?\n/)) {
    const [commands, offset, ...boxes] = line.split('\t');
    if (!groups.has(commands)) groups.set(commands, []);
    groups.get(commands).push({ offset: Number(offset), boxes: boxes.sort() });
  }
  let checked = 0, states = 0;
  const errors = new Set();
  for (const [commands, rows] of groups) {
    await reset(page);
    const args = JSON.stringify([commands.split(' '), rows.map(row => row.offset)]);
    const expected = await page.executeJavaScript('(' + pickerBoxes.toString() + ')(...' + args + ')');
    for (const [index, row] of rows.entries()) {
      const reference = expected[index];
      for (const box of reference) {
        if (!row.boxes.includes(box)) errors.add(commands + ' at ' + row.offset + ' expected ' + box);
      }
      for (const box of row.boxes) {
        if (!reference.includes(box)) errors.add(commands + ' at ' + row.offset + ' got ' + box);
      }
      checked += reference.length;
      states++;
    }
  }
  assert.ok(states > 1400);
  assert.equal(errors.size, 0, [...errors].slice(0, 15).join('\n'));
  console.log(checked, 'picker panels and controls matched in', states, 'states.');
}

async function main() {
  const page = await render();
  if (process.argv.includes('--controls')) return checkControls(page);
  if (process.argv.includes('--readouts')) return checkReadouts(page);
  if (process.argv.includes('--graph-options')) return checkGraphOptions(page);
  if (process.argv.includes('--editors')) return checkEditors(page);
  await checkPickers(page);
  if (process.argv.includes('--pickers')) return;
  await checkGraphOptions(page);
  await checkReadouts(page);
  let total = 0;
  for (const formula of [
    'sin(x)/x', 'x*cos(x)', 'cos(x)/x', 'x^2*sin(x)', 'sin(x)^3', 'sin(x)+cos(2*x)',
    'abs(x^2-2)', 'ln(x^2+1)', 'e^(-x^2)', 'x*sin(x)', '1/(x^2+1)', 'sin(x)', 'x^2', 'x^3-3*x'
  ]) {
    await reset(page);
    const actions = ['navigation', 'mode_graphing', '!plot ' + formula, 'graph_analyze_0'];
    await page.executeJavaScript(JSON.stringify(actions) + '.forEach(calculator.press)');
    await page.executeJavaScript('document.fonts.ready.then(() => true)');
    const expected = await page.executeJavaScript('(' + renderedLines.toString() + ')()');
    assert.ok(expected.length, 'Missing HUD result for ' + formula);
    const output = execFileSync(process.env.SQUIRREL || 'sq', [path.join(__dirname, 'layout.nut'), formula],
      { cwd: path.resolve(__dirname, '../../..'), encoding: 'utf8' });
    const rows = output.trimEnd().split(/\r?\n/);
    assert.equal(rows.length, expected.length, formula);
    rows.forEach((row, i) => {
      const [top, width, text] = row.split('\t');
      const location = formula + ' line ' + (i + 1);
      assert.equal(text, expected[i].text.trim().replace(/\s+/g, ' '), location);
      assert.ok(Math.abs(Number(width) - expected[i].width) < 0.1,
        location + ' width ' + width + ', expected ' + expected[i].width);
      // The browser's fallback font can shift the ink inside a line by one pixel.
      assert.ok(Math.abs(Number(top) - expected[i].y) <= 1, location + ' vertical position');
    });
    total += rows.length;
  }
  console.log(total, 'graph analysis lines matched the shared HUD.');
  await checkDates(page);
  await checkControls(page);
  await checkPreferences(page);
  await checkCollections(page);
  await checkEditors(page);
  await checkAwards(page);
}

main().then(() => app.quit()).catch(error => {
  console.error(error);
  app.exit(1);
});
