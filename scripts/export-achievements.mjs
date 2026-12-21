// Run from the project root. Files stay local until imported in Steamworks.
import { mkdir, writeFile, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { achievements } from './achievements.js';

const folder = process.argv[2] ?? '.build-tools/steam-achievements';
await mkdir(folder, { recursive: true });
const definitions = [['api_name', 'setid', 'permission', 'spoiler', 'archived', 'progress_stat_name', 'progress_stat_min', 'progress_stat_max']];
const localization = [['api_name', 'field', 'english']];
for (const {api, setId, secret, name, description} of achievements) {
  definitions.push([api, String(setId), 'Client', String(secret), 'false', '', '', '']);
  localization.push([api, 'name', name], [api, 'description', description]);
  const image = api + '_ACHIEVED.png';
  await copyFile(join('assets', 'achievements', image), join(folder, image));
}
for (const [type, rows] of Object.entries({definitions, localization})) {
  const csv = rows.map(row => row.map(field => '"' + field.replaceAll('"', '""') + '"').join(',')).join('\r\n');
  await writeFile(join(folder, '4597760-achievements-' + type + '.csv'), csv + '\r\n');
}
