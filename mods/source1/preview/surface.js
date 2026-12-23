import { connect } from './controller.mjs';

const press = connect(document);
let hovered;
let hoveredRow;

// Panorama shrinks the value to show the entire number. The generic CSS
// translation uses an ellipsis, which hides the low bits of a binary QWORD.
function fitReadout(label) {
  label.style.removeProperty('font-size');
  const width = label.clientWidth;
  if (!width || label.scrollWidth <= width) return;
  const size = parseFloat(getComputedStyle(label).fontSize);
  label.style.fontSize = Math.floor(size * width / label.scrollWidth * 10) / 10 + 'px';
}

const resized = new ResizeObserver(entries => {
  for (const entry of entries) fitReadout(entry.target);
});
const changed = new MutationObserver(records => {
  for (const label of new Set(records.map(record => record.target))) fitReadout(label);
});
for (const label of document.querySelectorAll('.Display, .Expression')) {
  resized.observe(label);
  changed.observe(label, { childList: true, attributeFilter: ['class'] });
}

function input(kind, x, y, value) {
  const target = document.elementFromPoint(x * innerWidth / 1920, y * innerHeight / 1080);
  const button = target?.closest('button');
  if (kind === 'move') {
    const row = target?.closest('.CollectionRow');
    if (hovered === button && hoveredRow === row) return false;
    hovered?.classList.remove('Hovered');
    hoveredRow?.classList.remove('Hovered');
    button?.classList.add('Hovered');
    row?.classList.add('Hovered');
    hovered = button;
    hoveredRow = row;
  } else if (kind === 'click') {
    if (!button) return false;
    press(button.id);
  } else if (kind === 'scroll') {
    let panel = target;
    while (panel && !(panel.scrollHeight > panel.clientHeight && getComputedStyle(panel).overflowY === 'auto')) {
      panel = panel.parentElement;
    }
    if (!panel) return false;
    panel.scrollTop += value;
  } else if (kind === 'menu') {
    const id = ['editor_close', 'document_close', 'calendar_scrim', 'picker_dismiss_scrim', 'navigation_close', 'settings_back', 'navigation']
      .find(id => document.getElementById(id)?.getClientRects().length);
    if (id) press(id);
    else press('!calc');
  } else if (kind === 'command') {
    press(value);
  } else {
    return false;
  }
  return kind === 'click' ? button.id : kind === 'command' ? value : kind === 'scroll' ? (value < 0 ? 'up' : 'down') : true;
}

await document.fonts.ready;
globalThis.calculator = { press, input };
