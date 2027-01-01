// Engraves the pictures a note is built from. All are white, so the app can print them in any note's ink.
// Run from apps/mobile: node ../../design/note/make.js
// Needs Playwright's Chromium, and Python with Pillow for the WebP files.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');

const TURN = Math.PI * 2;
const line = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('');

/** Fine lines that drift apart and together, over a whole screen. */
function waves(width, height) {
  let d = '';
  for (let y = -40, row = 0; y < height + 60; y += 6, row++) {
    const points = [];
    for (let x = -4; x <= width + 6; x += 6) {
      const swell = 0.6 + 0.4 * Math.sin(row * 0.03 + (x / width) * 2);
      points.push([x, y + 26 * swell * Math.sin((x / 150) * TURN + row * 0.09) + 8 * Math.sin(x / 47 + row * 0.2)]);
    }
    d += line(points);
  }
  return `<path d="${d}" stroke-width="0.7"/>`;
}

/** Rings of one curve turned through many steps, as an engraver's lathe would. [middle, reach, waves, flipped] */
const PETALS = 10;
const INNER = [
  [0.68, 0.13, 13, true],
  [0.5, 0.1, 8, false],
];
const OUTER = [[0.86, 0.14, 10, false]];

function rosette(rings) {
  const clear = 0.5;
  const scale = (1 - clear) / 0.6;
  let d = '';
  for (const [middle, reach, waves, flipped] of rings)
    for (let turn = 0; turn < 50; turn++) {
      const points = [];
      for (let step = 0; step <= 480; step++) {
        const angle = (step / 480) * TURN;
        const envelope = 0.66 + 0.34 * Math.cos(PETALS * angle + (flipped ? Math.PI : 0));
        const radius =
          clear +
          (middle - 0.4) * scale +
          reach * scale * envelope * Math.sin(waves * angle + (turn / 50) * TURN) +
          0.03 * Math.cos(PETALS * angle);
        points.push([200 + 192 * radius * Math.cos(angle), 200 + 192 * radius * Math.sin(angle)]);
      }
      d += `${line(points)}Z`;
    }
  return `<path d="${d}" stroke-width="0.7"/>`;
}

const files = [
  ['waves', 430, 932, waves(430, 932)],
  ['rosette-inner', 400, 400, rosette(INNER)],
  ['rosette-outer', 400, 400, rosette(OUTER)],
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  for (const [name, width, height, art] of files) {
    await page.setViewportSize({ width, height });
    await page.setContent(
      `<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" style="display:block"><g fill="none" stroke="#fff">${art}</g></svg>`,
    );
    const file = `assets/note/${name}`;
    await page.screenshot({ path: `${file}.png`, omitBackground: true });
    const save =
      'import sys,os;from PIL import Image;Image.open(sys.argv[1]).save(sys.argv[2],quality=80,alpha_quality=75,method=6);os.remove(sys.argv[1])';
    execFileSync('python3', ['-c', save, `${file}.png`, `${file}.webp`]);
  }
  await browser.close();
})();
