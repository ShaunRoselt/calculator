import { achievements, achievementSets, progress, record } from '../achievements.js';
import { renderNavIcon } from './ViewIcons.js';

const bridge = globalThis.window?.appWindow?.achievements;
export const steamAchievements = Boolean(bridge?.profile);
const storageKey = 'calculator-achievements-v1' + (steamAchievements ? '-' + bridge.profile : '');
const preferenceKey = 'calculator-achievements-enabled';
const filters = ['All', 'Unlocked', 'Locked'];
const icons = ['achievements', 'standard', 'scientific', 'graphing', 'programmer', 'date', 'settings', 'secret'];
let filter = 'All';
export let showAchievementsInMenu = steamAchievements || readPreference();
let data = load();

function readPreference() {
  try { return localStorage.getItem(preferenceKey) === 'true'; }
  catch { return false; }
}

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.values && saved.unlocked &&
        typeof saved.values === 'object' && typeof saved.unlocked === 'object') {
      return { values: saved.values, unlocked: saved.unlocked };
    }
  } catch { /* Private browsing can disable storage. */ }
  return { unlocked: {}, values: {} };
}

function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(data)); }
  catch { /* Keep achievements for this session. */ }
}

function syncSteam() {
  if (!steamAchievements) return;
  const earned = achievements.filter(item => data.unlocked[item.id]).map(item => item.api);
  bridge.sync(earned).then(remote => {
    if (!Array.isArray(remote)) return;
    for (const item of achievements) {
      if (remote.includes(item.api)) data.unlocked[item.id] ??= true;
    }
    const extra = record(data, 'sync');
    save();
    if (extra.length) syncSteam();
    refresh();
  }).catch(() => { /* Retry from the durable local list on next launch. */ });
}

export function track(type, event) {
  try {
    const previous = JSON.stringify(data);
    const earned = record(data, type, event);
    if (JSON.stringify(data) === previous) return;
    save();
    if (earned.length) syncSteam();
  } catch (error) {
    console.warn('Unable to record calculator achievement', error);
  }
}

function achievementCount() {
  return Object.keys(data.unlocked).length;
}

export function toggleAchievementMenu() {
  if (steamAchievements) return;
  showAchievementsInMenu = !showAchievementsInMenu;
  filter = 'All';
  try { localStorage.setItem(preferenceKey, String(showAchievementsInMenu)); }
  catch { /* The switch still works for this session. */ }
}

export function startAchievements(onPreferenceChange) {
  window.addEventListener('storage', event => {
    if (!steamAchievements && (event.key === preferenceKey || event.key === null)) {
      showAchievementsInMenu = readPreference();
      filter = 'All';
      onPreferenceChange();
    }
    if (event.key === storageKey || event.key === null) {
      data = load();
      refresh();
    }
  });
  syncSteam();
}

function refresh(focusTab = false) {
  const root = document.querySelector('.awards');
  if (!root) return;
  const scroll = root.scrollTop;
  root.outerHTML = renderAchievements();
  const next = document.querySelector('.awards');
  next.scrollTop = focusTab ? 0 : scroll;
  if (focusTab) next.querySelector('[aria-selected="true"]').focus({ preventScroll: true });
}

export function handleAchievementClick(button) {
  if (!button.dataset.awardFilter) return false;
  filter = button.dataset.awardFilter;
  refresh(true);
  return true;
}

export function handleAchievementKey(event) {
  if (!event.target?.dataset?.awardFilter) return;
  const i = filters.indexOf(filter);
  const direction = document.dir === 'rtl' ? -1 : 1;
  const next = {
    ArrowLeft: i - direction, ArrowRight: i + direction, Home: 0, End: filters.length - 1
  }[event.key];
  if (next == null) return;
  event.preventDefault();
  filter = filters[(next + filters.length) % filters.length];
  refresh(true);
}

function meter(label, value, max) {
  return `<progress aria-label="${label}" value="${value}" max="${max}"></progress>`;
}

function card(item) {
  const stamp = data.unlocked[item.id];
  const hidden = item.secret && !stamp;
  const value = progress(data, item);
  const date = typeof stamp === 'number' ? new Date(stamp).toLocaleDateString() : '';
  const status = stamp ? '✓ Unlocked' : item.goal > 1 ? value.toLocaleString() + ' / ' + item.goal.toLocaleString() : 'Locked';
  return `<li class="award ${stamp ? 'earned' : ''}">
    ${hidden ? '<span class="mystery" aria-hidden="true">?</span>' : `<img src="assets/achievements/${item.api}_ACHIEVED.png" alt="" width="48" height="48" loading="lazy">`}
    <div class="settings-preference-copy">
      <span class="settings-preference-title">${hidden ? 'Secret achievement' : item.name}</span>
      <span class="settings-preference-description">${hidden ? 'Unlock to reveal the details.' : item.description}</span>
    </div>
    <div class="award-status">${status}
      ${date ? `<span>${date}</span>` : ''}
      ${!stamp && item.goal > 1 ? meter(item.name, value, item.goal) : ''}
    </div></li>`;
}

function renderSet(set) {
  const members = set.members.map(id => achievements[id - 1]);
  const count = members.filter(item => data.unlocked[item.id]).length;
  const items = members.filter(item => filter === 'All' || Boolean(data.unlocked[item.id]) === (filter === 'Unlocked'));
  if (!items.length) return '';
  const open = document.querySelector(`.awards [data-set-id="${set.id}"]`)?.open;
  return `<details class="settings-expander" data-set-id="${set.id}" ${open ? 'open' : ''}>
    <summary class="settings-expander-summary">
      <span class="settings-expander-icon" aria-hidden="true">${renderNavIcon(icons[set.id - 1])}</span>
      <span class="settings-expander-copy"><span class="settings-expander-title">${set.name}</span></span>
      <span class="set-progress">${count} / ${members.length}${meter(set.name, count, members.length)}</span>
      <span class="settings-expander-arrow" aria-hidden="true"></span>
    </summary>
    <ul class="award-list">${items.map(card).join('')}</ul>
  </details>`;
}

export function renderAchievements() {
  const count = achievementCount();
  const total = achievements.length;
  const sets = achievementSets.map(renderSet).join('');
  return `<section class="settings-scroll awards" aria-label="Achievements" lang="en">
    <div class="award-overview">
      <span>${count} of ${total} unlocked</span>
      ${meter('Achievements unlocked', count, total)}
    </div>
    <div class="award-tabs" role="tablist" aria-label="Filter achievements">
      ${filters.map((name,i) => `<button role="tab" id="award-${name}" data-award-filter="${name}"
        aria-controls="award-sets" aria-selected="${filter === name}" tabindex="${filter === name ? 0 : -1}">
        ${name} <span>${[total,count,total-count][i]}</span></button>`).join('')}
    </div>
    <div id="award-sets" role="tabpanel" aria-labelledby="award-${filter}">
      ${sets || `<p class="settings-expander-description">${count ? 'All achievements unlocked!' : 'Complete your first calculation to get started.'}</p>`}
    </div>
  </section>`;
}
