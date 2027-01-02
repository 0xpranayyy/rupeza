/* global __dirname */
/* Photographs the pieces in pieces.html into brand/. Run: node design/brand/make.js */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { serve } = require('./serve');

const ROOT = path.join(__dirname, '../..');

(async () => {
  const { home, close } = await serve(ROOT);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 2420, height: 2600 }, reducedMotion: 'reduce' });
  await page.goto(`${home}/design/brand/pieces.html`);
  await page.evaluate(async () => {
    for (const canvas of document.querySelectorAll('canvas')) canvas.dataset.detail = 1600;
    await document.fonts.ready;
    document.body.style.paddingBottom = '1px';
  });
  await page.waitForTimeout(2500);
  for (const piece of await page.locator('.piece').all()) {
    const name = await piece.getAttribute('data-file');
    await piece.screenshot({ path: path.join(ROOT, 'brand', `${name}.jpg`), type: 'jpeg', quality: 93 });
  }
  for (const light of ['day', 'night', 'moving', 'paid', 'checking', 'unpaid']) {
    await page.evaluate((name) => {
      document.body.innerHTML = `<canvas data-light="${name}" data-seed="1.2" data-detail="2400" style="width:2400px;height:1350px"></canvas>`;
    }, light);
    await page.addScriptTag({ url: `${home}/apps/website/light.js` }).catch(() => {});
    await page.waitForTimeout(500);
    await page
      .locator('canvas')
      .screenshot({ path: path.join(ROOT, 'brand/backgrounds', `${light}.jpg`), type: 'jpeg', quality: 92 });
  }
  // Logos for places that can't take SVG, with nothing behind them.
  await page.goto('about:blank');
  const logos = path.join(ROOT, 'brand/logo');
  for (const file of fs.readdirSync(logos).filter((name) => name.endsWith('.svg'))) {
    const svg = fs.readFileSync(path.join(logos, file), 'utf8');
    const [, width, height] = svg.match(/viewBox="0 \S+ (\S+) (\S+)"/).map(Number);
    await page.setContent(
      `<style>body{margin:0}svg{display:block;height:500px;width:${(500 * width) / height}px}</style>${svg}`,
    );
    await page
      .locator('svg')
      .screenshot({ path: path.join(logos, file.replace('.svg', '.png')), omitBackground: true });
  }
  await browser.close();
  close();
})();
