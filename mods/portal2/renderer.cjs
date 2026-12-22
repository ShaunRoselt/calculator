const { app } = require('electron');
const path = require('node:path');
const { createRenderer } = require('../source1/preview/renderer.cjs');

const renderer = createRenderer(path.resolve(__dirname, '../../.build-tools/portal2'));
module.exports = renderer;
if (process.argv.includes('--snapshots')) {
  renderer.render().then(renderer.snapshots).then(() => app.quit()).catch(e => {
    console.error(e);
    app.exit(1);
  });
}
