// Draws people's seals, the engraving on the account card, and every app icon and splash logo.
// Run from apps/mobile: node ../../design/mint/make.js
// Needs Playwright's Chromium, and Python with Pillow for the WebP files.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path');
const { bigRings, smallRings, strands, RAINBOW } = require('./geometry');

const GROUND = '#101110';
const PAPER = '#F6F4EC';
const channel = (hex, at) => parseInt(hex.slice(at, at + 2), 16);
const blend = (a, b, t) =>
  `rgb(${[1, 3, 5].map((at) => Math.round(channel(a, at) + (channel(b, at) - channel(a, at)) * t)).join()})`;

/** The Rupeza seal: every ink in turn round the circle, as rainbow printing does on a banknote. */
function rosette(size, weight, { shade = 0, only } = {}) {
  const WEDGES = 48;
  const rings = bigRings(6).filter((_, index) => !only || only.includes(index));
  let paths = '';
  for (let wedge = 0; wedge < WEDGES; wedge++) {
    const at = (wedge / WEDGES) * (RAINBOW.length - 1);
    const color = blend(RAINBOW[Math.floor(at)], RAINBOW[Math.floor(at) + 1], at % 1);
    for (const ring of rings)
      for (const { d } of strands(ring, wedge / WEDGES, (wedge + 1) / WEDGES))
        paths += `<path d="${d}" stroke="${color}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"
    style="position:absolute;filter:brightness(${1 - shade})"><g fill="none" stroke-width="${(weight * 100) / size}">${paths}</g></svg>`;
}
/** How much of a seal is drawn before the money arrives. The other piece completes it. */
const PART = 0.58;
/**
 * One of a seal's masks, in white. Each line is in both masks, stronger in one the nearer it is to that ink, so
 * tinting them and laying one over the other blends the two.
 */
const mask = (rings, weight, ink, from, to) => (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100" style="position:absolute">
    <g fill="none" stroke="#fff" stroke-width="${weight}">${rings
      .flatMap((ring) => strands(ring, from, to))
      .map(({ d, tone }) => `<path d="${d}" stroke-opacity="${(ink ? tone : 1 - tone) * 0.9}"/>`)
      .join('')}</g></svg>`;
const mark = (side, color) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="7 3.5 100 100" style="position:absolute">
    <g stroke="${color}" stroke-width="12" fill="none"><path d="M20 24H94"/><path d="M26 24V86M26 31H47a14.5 14.5 0 0 1 0 29H26M48 60L67 86"/></g></svg>`;

/** The mark in the clear middle of the seal. `share` is the seal's width as a share of the icon's. */
const icon = (size, share) =>
  rosette(size * share, Math.max(size * 0.0021, 0.5), { only: size < 120 ? [1] : undefined }) +
  mark(size * share * 0.4, PAPER);
const plain = (color) => (size, share) => mark(size * share, color);

const RES = 'android/app/src/main/res';
const IOS = 'ios/Rupeza/Images.xcassets';
const files = [
  ['assets/icon.png', 1024, icon, 0.9, GROUND],
  [`${IOS}/AppIcon.appiconset/App-Icon-1024x1024@1x.png`, 1024, icon, 0.9, GROUND],
  ['assets/icon-foreground.png', 1024, icon, 0.64],
  ['assets/icon-monochrome.png', 1024, plain(PAPER), 0.46],
  ['assets/splash.png', 512, plain(PAPER), 1],
  ['assets/favicon.png', 64, plain(PAPER), 0.8, GROUND, 14],
  ...['image.png', 'image@2x.png', 'image@3x.png'].map((name, i) => [
    `${IOS}/SplashScreenLogo.imageset/${name}`,
    120 * (i + 1),
    plain(PAPER),
    1,
  ]),
  ...Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }).flatMap(([dpi, scale]) => [
    // Android draws the splash logo at 288dp and masks it to a circle, so it stays well inside.
    [`${RES}/drawable-${dpi}/splashscreen_logo.png`, 288 * scale, plain(PAPER), 120 / 288],
    [`${RES}/mipmap-${dpi}/ic_launcher.webp`, 48 * scale, icon, 0.92, GROUND, 10 * scale],
    [`${RES}/mipmap-${dpi}/ic_launcher_round.webp`, 48 * scale, icon, 0.92, GROUND, 24 * scale],
    [`${RES}/mipmap-${dpi}/ic_launcher_foreground.webp`, 108 * scale, icon, 0.62],
    [`${RES}/mipmap-${dpi}/ic_launcher_monochrome.webp`, 108 * scale, plain(PAPER), 0.46],
  ]),
  ...[5, 6, 7, 8, 9, 10, 12].flatMap((petals) =>
    [0, 1].flatMap((ink) => [
      [`assets/mint/big-${petals}-part-${ink}.webp`, 744, mask(bigRings(petals), 0.19, ink, 0, PART)],
      [`assets/mint/big-${petals}-rest-${ink}.webp`, 744, mask(bigRings(petals), 0.19, ink, PART, 1)],
      ...['loose', 'tight'].map((weave) => [
        `assets/mint/small-${petals}-${weave}-${ink}.webp`,
        186,
        mask(smallRings(petals, weave === 'tight'), 1.35, ink, 0, 1),
      ]),
    ]),
  ),
  ['assets/mint/card-dark.webp', 780, (size) => rosette(size, 1.9)],
  ['assets/mint/card-light.webp', 780, (size) => rosette(size, 1.9, { shade: 0.1 })],
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [file, size, draw, share, ground, radius = 0] of files) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<body style="margin:0"><div style="position:relative;display:grid;place-items:center;width:${size}px;height:${size}px;border-radius:${radius}px;background:${ground ?? 'transparent'}">${draw(size, share)}</div>`,
    );
    const png = file.replace(/webp$/, 'png');
    await page.screenshot({ path: png, omitBackground: true });
    if (png !== file) {
      const how = file.includes('mint/') ? 'quality=82,alpha_quality=70,method=6' : 'lossless=True';
      const save = `import sys,os;from PIL import Image;Image.open(sys.argv[1]).save(sys.argv[2],${how});os.remove(sys.argv[1])`;
      execFileSync('python3', ['-c', save, png, file]);
    }
    // App Store icons may not carry transparency.
    if (path.basename(file).startsWith('App-Icon') || file === 'assets/icon.png')
      execFileSync('python3', [
        '-c',
        'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[1])',
        file,
      ]);
  }
  await browser.close();
  // React Native needs every picture named in full, so the table is written out too.
  const table = (name, key, file) =>
    `export const ${name} = {\n${[5, 6, 7, 8, 9, 10, 12]
      .map(
        (petals) =>
          `  ${petals}: {\n${key.map((k) => `    ${k}: [require('../../assets/mint/${file}-${petals}-${k}-0.webp') as number, require('../../assets/mint/${file}-${petals}-${k}-1.webp') as number],`).join('\n')}\n  },`,
      )
      .join('\n')}\n} as const;\n`;
  require('fs').writeFileSync(
    'src/ui/sealMasks.ts',
    `// Written by design/mint/make.js. Do not edit by hand.\n${table('BIG', ['part', 'rest'], 'big')}${table('SMALL', ['loose', 'tight'], 'small')}`,
  );
})();
