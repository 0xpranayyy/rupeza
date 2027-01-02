/* global __dirname */
/* Photographs film.html frame by frame, then joins the frames with the app's own sounds. Run: node design/brand/film.js */
const { spawn } = require('child_process');
const path = require('path');
const { chromium } = require('playwright');
const { serve } = require('./serve');

const ROOT = path.join(__dirname, '../..');
const SOUND = path.join(ROOT, 'apps/mobile/assets/sound');
const SECONDS = 11;
const RATE = 30;

async function film(browser, home, name, width, height) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`${home}/design/brand/film.html`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  const sounds = [
    ['sent', 1300],
    ['waiting', 3500],
    ['paid', 6100],
  ];
  const join = spawn(
    'ffmpeg',
    [
      ...['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', RATE, '-c:v', 'mjpeg', '-i', '-'].map(String),
      ...sounds.flatMap(([sound]) => ['-i', path.join(SOUND, `${sound}.wav`)]),
      '-filter_complex',
      `${sounds.map(([, at], i) => `[${i + 1}]adelay=${at}:all=1[s${i}]`).join(';')};[s0][s1][s2]amix=3:normalize=0,apad[a]`,
      ...[
        '-map',
        '0:v',
        '-map',
        '[a]',
        '-t',
        SECONDS,
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-crf',
        19,
        '-preset',
        'fast',
      ].map(String),
      ...['-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', path.join(ROOT, `brand/film/${name}.mp4`)],
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const done = new Promise((resolve, reject) =>
    join.on('close', (code) => (code ? reject(new Error(`ffmpeg: ${code}`)) : resolve())),
  );
  for (let i = 0; i < SECONDS * RATE; i++) {
    await page.evaluate((time) => window.frame(time), (i * 1000) / RATE);
    join.stdin.write(await page.screenshot({ type: 'jpeg', quality: 94 }));
  }
  join.stdin.end();
  await done;
}

(async () => {
  const { home, close } = await serve(ROOT);
  const open = () => chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const browsers = await Promise.all([open(), open()]);
  await Promise.all([
    film(browsers[0], home, 'rupeza-film-story', 1080, 1920),
    film(browsers[1], home, 'rupeza-film-square', 1080, 1080),
  ]);
  await Promise.all(browsers.map((browser) => browser.close()));
  close();
})();
