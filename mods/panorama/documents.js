// Build-time input for the Settings reader in all three games. Keep markup
// out of game labels, but retain link destinations that a player can use.
import { readFileSync } from 'node:fs';

function documentLines(file) {
  const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
  if (file === 'LICENSE') return source.trim().split(/\r?\n/);
  const lines = [];
  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim();
    if (/^<(?:img\b|\/?(?:p|h[1-6])\b)/i.test(line) || /^!\[.*?\]\(.*\)$/.test(line)) continue;
    if (!line && !lines.at(-1)) continue;
    lines.push(line.replace(/^#+ /, '')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, title, url) =>
        title === url || url.startsWith('#') ? title : title + ' (' + url + ')'));
  }
  if (!lines.at(-1)) lines.pop();
  return lines;
}

const repository = 'https://github.com/ShaunRoselt/calculator';
export const documents = {
  readme: documentLines('README.md'),
  release: documentLines('RELEASE-NOTES.md'),
  license: documentLines('LICENSE'),
  source: [repository],
  feedback: [repository + '/issues'],
};
export const documentLineCount = Math.max(...Object.values(documents).map(lines => lines.length));
