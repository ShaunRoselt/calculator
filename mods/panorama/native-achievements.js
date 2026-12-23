// The player owns this progress. Neither a Workshop map nor a custom game
// should attempt to unlock achievements in the host game's Steam profile.
import {
  achievements, achievementSets, achievementFilters, achievementMenuKey, achievementStorageKey,
  progress, record,
} from '../../scripts/achievements.js';

export function initAwards(session) {
  let data;
  try { data = JSON.parse(session.storage.get(achievementStorageKey) || 'null'); } catch { /* Fresh profile. */ }
  if (!data?.values || !data.unlocked) data = { values: {}, unlocked: {} };
  session.awards = {
    data, visible: session.storage.get(achievementMenuKey) === 'true',
    filter: 'All', expanded: new Set(), meters: new Map(),
  };
  session.track = (type, payload) => {
    record(data, type, payload);
    session.storage.set(achievementStorageKey, JSON.stringify(data));
  };
}

export function clickAwards(session, id) {
  const awards = session.awards;
  if (id === 'settings_achievements') {
    awards.visible = !awards.visible;
    awards.filter = 'All';
    awards.expanded.clear();
    session.storage.set(achievementMenuKey, String(awards.visible));
    return true;
  }
  if (session.state.mode !== 'achievements') return false;
  const filter = achievementFilters.find(name => id === 'award_filter_' + name);
  if (filter) {
    awards.filter = filter;
    return true;
  }
  const set = achievementSets.find(group => id === 'award_set_' + group.id);
  if (!set) return false;
  if (!awards.expanded.delete(set.id)) awards.expanded.add(set.id);
  return true;
}

function meter(session, id, value, total) {
  const percent = Math.round(value / total * 100);
  const meters = session.awards.meters;
  if (meters.get(id) === percent) return;
  if (meters.has(id)) session.port.cls(id, 'Percent' + meters.get(id), false);
  session.port.cls(id, 'Percent' + percent, true);
  meters.set(id, percent);
}

export function showAwards(session) {
  const { text, cls } = session.port;
  const { data, filter, expanded } = session.awards;
  const count = Object.keys(data.unlocked).length;
  const total = achievements.length;
  text('award_total', count + ' of ' + total + ' unlocked');
  meter(session, 'award_overall', count, total);
  achievementFilters.forEach((name, i) => {
    text('award_filter_' + name + '_label', name + '  ' + [total, count, total - count][i]);
    cls('award_filter_' + name, 'Selected', filter === name);
  });
  let any = false;
  for (const set of achievementSets) {
    const earned = set.members.filter(id => data.unlocked[id]).length;
    const shown = filter === 'All' || (filter === 'Unlocked' ? earned > 0 : earned < set.members.length);
    const open = expanded.has(set.id);
    cls('award_group_' + set.id, 'Hidden', !shown);
    if (!shown) continue;
    any = true;
    text('award_count_' + set.id, earned + ' / ' + set.members.length);
    text('award_caret_' + set.id, open ? '⌃' : '⌄');
    meter(session, 'award_meter_' + set.id, earned, set.members.length);
    cls('award_body_' + set.id, 'Hidden', !open);
    if (!open) continue;
    for (const id of set.members) {
      const item = achievements[id - 1];
      const unlocked = !!data.unlocked[id];
      const hide = filter !== 'All' && (filter === 'Unlocked') !== unlocked;
      cls('award_item_' + id, 'Hidden', hide);
      if (hide) continue;
      cls('award_item_' + id, 'Earned', unlocked);
      const value = progress(data, item);
      const status = item.goal === 1 ? 'Locked' : value + ' / ' + item.goal;
      text('award_status_' + id, unlocked ? '✓ Unlocked' : status);
      if (item.goal > 1) meter(session, 'award_partial_' + id, value, item.goal);
    }
  }
  cls('award_empty', 'Hidden', any);
  if (!any) text('award_empty', count ? 'All achievements unlocked!' : 'Complete your first calculation to get started.');
}
