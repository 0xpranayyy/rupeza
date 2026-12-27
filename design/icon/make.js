// Draws every app icon and splash logo from the one mark. Run from apps/mobile: node ../../design/icon/make.js
// Needs Playwright's Chromium, and Python with Pillow for the WebP files.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path');

const MARIGOLD = '#FFB000';
const INK = '#17150F';
const mark = (size, share, color) => {
  const side = size * share;
  // The mark's box is off centre in its grid: it spans 20 to 94 across and 18 to 89 down.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="7 3.5 100 100"
    style="position:absolute;left:${(size - side) / 2}px;top:${(size - side) / 2}px"><g stroke="${color}" stroke-width="12" fill="none">
    <path d="M20 24H94"/><path d="M26 24V86M26 31H47a14.5 14.5 0 0 1 0 29H26M48 60L67 86"/></g></svg>`;
};
const RES = 'android/app/src/main/res';
const IOS = 'ios/Rupeza/Images.xcassets';
const files = [
  ['assets/icon.png', 1024, 0.72, INK, MARIGOLD],
  [`${IOS}/AppIcon.appiconset/App-Icon-1024x1024@1x.png`, 1024, 0.72, INK, MARIGOLD],
  ['assets/icon-foreground.png', 1024, 0.46, INK],
  ['assets/icon-monochrome.png', 1024, 0.46, INK],
  ['assets/splash.png', 512, 1, INK],
  ['assets/favicon.png', 64, 0.8, INK, MARIGOLD, 14],
  ['image.png', 'image@2x.png', 'image@3x.png'].map((name, i) => [
    `${IOS}/SplashScreenLogo.imageset/${name}`,
    120 * (i + 1),
    1,
    INK,
  ]),
  Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }).flatMap(([dpi, scale]) => [
    // Android draws the splash logo at 288dp and masks it to a circle, so it stays well inside.
    [`${RES}/drawable-${dpi}/splashscreen_logo.png`, 288 * scale, 120 / 288, INK],
    [`${RES}/mipmap-${dpi}/ic_launcher.webp`, 48 * scale, 0.72, INK, MARIGOLD, 10 * scale],
    [`${RES}/mipmap-${dpi}/ic_launcher_round.webp`, 48 * scale, 0.62, INK, MARIGOLD, 24 * scale],
    [`${RES}/mipmap-${dpi}/ic_launcher_foreground.webp`, 108 * scale, 0.46, INK],
    [`${RES}/mipmap-${dpi}/ic_launcher_monochrome.webp`, 108 * scale, 0.46, INK],
  ]),
].flatMap((entry) => (Array.isArray(entry[0]) ? entry : [entry]));

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [file, size, share, color, ground, radius = 0] of files) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<body style="margin:0"><div style="position:relative;width:${size}px;height:${size}px;border-radius:${radius}px;background:${ground ?? 'transparent'}">${mark(size, share, color)}</div>`,
    );
    const png = file.replace(/webp$/, 'png');
    await page.screenshot({ path: png, omitBackground: true });
    if (png !== file)
      execFileSync('python3', [
        '-c',
        'import sys,os;from PIL import Image;Image.open(sys.argv[1]).save(sys.argv[2],lossless=True);os.remove(sys.argv[1])',
        png,
        file,
      ]);
    // App Store icons may not carry transparency.
    if (path.basename(file).startsWith('App-Icon') || file === 'assets/icon.png')
      execFileSync('python3', [
        '-c',
        'import sys;from PIL import Image;Image.open(sys.argv[1]).convert("RGB").save(sys.argv[1])',
        file,
      ]);
  }
  await browser.close();
})();
