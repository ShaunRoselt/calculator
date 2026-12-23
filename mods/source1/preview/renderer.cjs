// The renderer never opens a desktop window or connects to the network.
const { app, BrowserWindow } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { setTimeout: delay } = require('node:timers/promises');
const width = 1920;
const height = 1080;

function createRenderer(work) {
  app.setPath('userData', path.join(work, 'electron'));
  app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('force-device-scale-factor', '1');

  async function render() {
    await app.whenReady();
    const window = new BrowserWindow({
      width, height, show: false, useContentSize: true, enableLargerThanScreen: true,
      frame: false,
      webPreferences: { offscreen: true, sandbox: true, backgroundThrottling: false },
    });
    const page = window.webContents;
    page.setWindowOpenHandler(() => ({ action: 'deny' }));
    page.on('will-navigate', event => event.preventDefault());
    page.on('console-message', details => {
      if (details.level === 'error') console.error(details.message);
    });
    page.setFrameRate(30);
    await window.loadFile(path.join(work, 'hud/index.html'));
    for (let i = 0; i < 100; i++) {
      if (await page.executeJavaScript('!!globalThis.calculator')) {
        const bounds = window.getContentBounds();
        if (bounds.width !== width || bounds.height !== height) window.setContentSize(width, height);
        return page;
      }
      await delay(50);
    }
    throw Error('Calculator HUD failed to start');
  }

  async function snapshots(page) {
    for (const [name, steps] of Object.entries({
      standard: [], drawer: ['navigation'], scientific: ['mode_scientific'],
      programmer: ['navigation', 'mode_programmer'], bits: ['programmer_bits_open'],
      date: ['navigation', 'mode_date', 'date_edit_from'],
      currency: ['calendar_today', 'navigation', 'mode_currency', 'unit_from'],
      graph: ['!plot sin(x)'], settings: ['navigation', 'mode_settings'],
      themes: ['settings_theme'],
    })) {
      await page.executeJavaScript(JSON.stringify(steps) + '.forEach(calculator.press)');
      await delay(140);
      const image = await page.capturePage();
      fs.writeFileSync(path.join(work, name+'.png'), image.toPNG());
      console.log(name, image.getSize());
    }
  }
  return { render, snapshots, work, width, height };
}

module.exports = { createRenderer };
