// Renders og.html to ../../og.png at 1200x630. Run: node tools/og/render.js (needs playwright).
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await p.goto('file://' + path.join(__dirname, 'og.html'));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(__dirname, '..', '..', 'og.png'), clip: { x: 0, y: 0, width: 1200, height: 630 } });
  await b.close();
})();
