const { app } = require('electron');
const { render, width, height, work } = require('./renderer.cjs');
const path = require('node:path');
const fs = require('node:fs');
const { setTimeout: delay } = require('node:timers/promises');

const game = process.env.ROSELT_GAME;
const materials = path.join(game, 'materials/roselt_calculator');
const status = path.join(game, 'scripts/vscripts/roselt_calculator/frame.nut');
const log = path.join(game, 'roselt_calculator.log');
const trace = process.env.ROSELT_SMOKE === '1' ? path.join(work, 'events.log') : null;
if (trace) fs.writeFileSync(trace, '');
let generation = 0;
let pointerX = width / 2;
let pointerY = height / 2;
let page;
let offset = 0;
let partial = '';
let connected = false;
let pending = [];

// VTF 7.2, BGRA8888 (nativeImage layout), one level, no thumbnail.
function texture(image) {
  const header = Buffer.alloc(80);
  header.write('VTF');
  header.writeUInt32LE(7, 4);
  header.writeUInt32LE(2, 8);
  header.writeUInt32LE(header.length, 12);
  header.writeUInt16LE(width, 16);
  header.writeUInt16LE(height, 18);
  header.writeUInt32LE(0x30c, 20);
  header.writeUInt16LE(1, 24);
  header.writeFloatLE(1, 48);
  header.writeUInt32LE(12, 52);
  header[56] = 1;
  header.writeUInt32LE(13, 57);
  header.writeUInt16LE(1, 63);
  const size = image.getSize();
  // Some window managers reserve one pixel around even a frameless window.
  const pixels = (size.width === width && size.height === height
    ? image : image.resize({ width, height })).toBitmap();
  if (pixels.length !== width * height * 4) throw Error('Unexpected frame size ' + JSON.stringify(image.getSize()));
  return Buffer.concat([header, pixels]);
}

function replace(file, contents) {
  fs.writeFileSync(file + '.tmp', contents);
  fs.renameSync(file + '.tmp', file);
}

function publish(image) {
  const name = 'screen' + (generation % 2);
  const data = texture(image);
  replace(path.join(materials, name + '.vtf'), data);
  replace(path.join(materials, 'screen.vmt'), 'UnlitGeneric\n{\n"$basetexture" "roselt_calculator/' + name +
    '"\n"$ignorez" "1"\n"$nofog" "1"\n}\n');
  // Only a frame number and a contrast bit cross back into VScript.
  // Sample a small area so a single bright label doesn't mask a dark key.
  let luminance = 0;
  for (const dx of [-6, 0, 6]) {
    for (const dy of [-6, 0, 6]) {
      const x = Math.max(0, Math.min(width - 1, pointerX + dx));
      const y = Math.max(0, Math.min(height - 1, pointerY + dy));
      const offset = 80 + 4 * (x + y * width);
      luminance += data[offset] + 6 * data[offset + 1] + 3 * data[offset + 2];
    }
  }
  replace(status, 'frame = ' + generation++ + '\ndarkPointer = ' + (luminance > 9 * 10 * 140) + '\n');
}

function receive(line) {
  if (line === 'ROSELT ready') {
    connected = true;
    return;
  }
  if (!connected) return;
  const match = /^ROSELT (move|click|menu|undo|redo|up|down) (\d{1,4}) (\d{1,4})$/.exec(line);
  if (!match) {
    if (/^!(?:(?:calc|calculator|hidecalculator|undo|redo)|(?:plot|paste) [^\r\n]{1,256})$/i.test(line)) {
      pending.push(['command', 0, 0, line]);
    }
    return;
  }
  const [, action, a, b] = match;
  const x = Number(a), y = Number(b);
  if (x >= width || y >= height) return;
  pointerX = x;
  pointerY = y;
  if (action === 'move' && pending.at(-1)?.[0] === 'move') pending.pop();
  if (action === 'up' || action === 'down') pending.push(['scroll', x, y, action === 'up' ? -110 : 110]);
  else if (action === 'undo' || action === 'redo') pending.push(['command', x, y, '!' + action]);
  else pending.push([action, x, y]);
}

function readEvents() {
  if (!fs.existsSync(log)) return;
  const size = fs.statSync(log).size;
  if (size < offset) { offset = 0; partial = ''; }
  if (size === offset) return;
  const fd = fs.openSync(log, 'r');
  const buffer = Buffer.alloc(Math.min(size - offset, 65536));
  try {
    const count = fs.readSync(fd, buffer, 0, buffer.length, offset);
    offset += count;
    const lines = (partial + buffer.toString('utf8', 0, count)).split(/\r?\n/);
    partial = lines.pop().slice(-512);
    for (const line of lines) receive(line.trim());
  } finally {
    fs.closeSync(fd);
  }
}

async function pump() {
  readEvents();
  if (pending.length) {
    const events = JSON.stringify(pending);
    pending = [];
    const results = await page.executeJavaScript(events + '.map(args => [args[0], calculator.input(...args)])');
    if (trace) {
      for (const [type, result] of results) {
        if (type !== 'move') fs.appendFileSync(trace, result + '\n');
      }
    }
  }
  setTimeout(() => pump().catch(fail), 12);
}

function fail(error) {
  console.error(error);
  app.exit(1);
}

async function main() {
  process.stdin.resume();
  process.stdin.on('end', () => app.quit());
  page = await render();
  // Loading the module can finish before the compositor has produced its first
  // frame, particularly on a newly started Gamescope display.
  let image;
  for (let i = 0; i < 60; i++) {
    await delay(40);
    image = await page.capturePage();
    if (!image.isEmpty()) break;
  }
  publish(image);
  page.on('paint', (_, dirty, image) => {
    if (connected) publish(image);
  });
  console.log('READY');
  await pump();
}
main().catch(fail);
