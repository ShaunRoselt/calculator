import test from 'node:test';
import assert from 'node:assert/strict';
import { MODE_META } from '../scripts/config.js';
import { renderSettingsView } from '../scripts/Views/Settings.js';
import { modes, navigationGroups, preferences } from '../mods/panorama/layout-data.js';

test('the game menu covers the web calculator modes and optional pages', () => {
  const pages = Object.keys(MODE_META).sort();
  assert.deepEqual([...modes, 'achievements'].sort(), pages);
  assert.deepEqual([...navigationGroups.flatMap(group => group.modes), 'settings', 'achievements'].sort(), pages);
});

test('the game preferences cover the web selectors and toggles', () => {
  // Render as a browser without the desktop zoom or Steam bridges.
  const previous = globalThis.window;
  try {
    globalThis.window = { location: { href: 'http://localhost/app.html' } };
    const markup = renderSettingsView();
    const settings = [...markup.matchAll(/data-settings-(?:menu-toggle|toggle)="([^"]+)"/g)];
    assert.deepEqual(preferences.map(row => row.setting), settings.map(match => match[1]));
  } finally {
    if (previous === undefined) delete globalThis.window;
    else globalThis.window = previous;
  }
});
