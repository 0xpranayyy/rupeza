/*
 * Rupeza's light. The same colours and wave as the iPhone app (apps/ios/Rupeza/Design/Tide.metal), plus a slower
 * drifting version for large panels. A <canvas data-light="paid"> lights itself; nothing else is needed.
 *
 *   data-light   day, night, moving, paid, checking, unpaid, and
 *                pale, returned, paleblue, palegrey for words anywhere on them
 *   data-kind    drift (default), tide with a pale heart to read on, rise from below, or aura around something
 *   data-level   how far down a tide reaches, 1 by default
 *   data-page    the colour a tide fades into
 *   data-detail  most pixels along the longer side, 620 by default
 *   data-clip    "wave" cuts the light to the shape of a month's spending
 */
{
  const LIGHTS = {
    // cap, band, side, body, heart, glow: from Tide.swift and Sky.swift
    day: ['#3A0D05', '#C9381A', '#E8502A', '#FF8B2B', '#FFF3D2', '#FFC93A'],
    night: ['#1B0A26', '#5E2170', '#BC62B4', '#E2558C', '#FFEEF2', '#FF9FA4'],
    moving: ['#4A0A1E', '#C92A52', '#EE4F70', '#FF9A4A', '#FFF6DE', '#FFD65C'],
    paid: ['#04332C', '#0B7650', '#1FA873', '#6CCB5F', '#F4FBD6', '#C6E94F'],
    checking: ['#101D3B', '#2F56A3', '#5B8AD6', '#86B4EA', '#EFF6FF', '#B7D3F5'],
    // Paler, for words anywhere on them
    pale: ['#FFE9B8', '#FFC04A', '#FF9F52', '#FFB04A', '#FFF3D2', '#FFC93A'],
    returned: ['#EFF7C4', '#B9E07A', '#86D69C', '#9ADE7C', '#F4FBD6', '#C6E94F'],
    paleblue: ['#E2EEFD', '#B7D3F5', '#9CC0EE', '#A9CBF2', '#EFF6FF', '#C9DFF8'],
    palegrey: ['#EDE9E1', '#C9C4BA', '#BDB7AC', '#C4BEB3', '#E6E1D8', '#D3CDC2'],
    unpaid: ['#2A2826', '#55514C', '#8E887E', '#A39D93', '#E6E1D8', '#B9B3A8'],
  };
  const LIT = `precision highp float;
uniform vec2 size; uniform float time, progress, level, drift, seed; uniform vec3 a[6], b[6], page;
float s(float x, float y, float v) { return smoothstep(x, y, v); }
vec3 tide(vec2 at, vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec3 c4, vec3 c5) {
  float x = at.x, y = at.y / level, breath = sin(time * .7) * .012, top = y + .03 * x * x;
  vec3 k = mix(c0, c1, s(.03, .2, top)); k = mix(k, c3, s(.155, .25, top));
  float gx = x / .85, gy = (y - .235) / .04; k = mix(k, c5, exp(-gx * gx - gy * gy) * .85);
  float sy = (y - .36 - breath) / .14; k = mix(k, c2, s(.45, 1.05, abs(x)) * exp(-sy * sy));
  k = mix(k, c4, 1. - s(.5, 1.3, length(vec2(x / (.8 + breath), (y - .39) / .155))));
  return mix(page, k, 1. - s(.48, .76, y - .05 * x * x + breath));
}
vec3 flow(vec2 at, vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec3 c4, vec3 c5) {
  vec2 q = vec2(at.x * .62 * min(size.x / size.y, 1.9), at.y * 1.9) + seed;
  q += .42 * vec2(sin(q.y * 2.1 + time * .22), cos(q.x * 1.9 - time * .18));
  q += .24 * vec2(sin(q.y * 3.9 - time * .15), cos(q.x * 3.3 + time * .2));
  float n = .5 + .5 * sin(q.x * 1.7 + q.y * 2.2), m = .5 + .5 * sin(q.y * 2.6 - q.x * 1.3 + time * .12);
  vec3 k = mix(c1, c2, s(.05, .38, n)); k = mix(k, c3, s(.3, .68, n)); k = mix(k, c5, .75 * s(.72, 1., n));
  k = mix(k, c4, .62 * s(.62, 1., m) * s(.5, .95, n)); return mix(k, c0, .5 * s(.72, 1., m) * s(.4, .0, n));
}
// Light coming up from below, for the top of a dark page.
vec3 rise(vec2 at, vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec3 c4, vec3 c5) {
  float x = at.x, y = (1. - at.y) + .16 * x * x + sin(time * .5 + x * 2.) * .012;
  vec3 k = mix(c4, c5, s(.0, .2, y)); k = mix(k, c3, s(.12, .32, y)); k = mix(k, c2, s(.27, .44, y));
  k = mix(k, c1, s(.38, .54, y)); k = mix(k, c0, s(.48, .64, y)); return mix(k, page, s(.56, .76, y));
}
// Light around something standing in front of it. The level says how far to the right.
vec3 aura(vec2 at, vec3 c0, vec3 c1, vec3 c2, vec3 c3, vec3 c4, vec3 c5) {
  vec2 d = vec2((at.x - level) * .5 * size.x / size.y * 1.1, (at.y - .5) * .82);
  if (size.x < size.y) d = vec2(at.x * .85 * size.x / size.y, (at.y - .64) * 1.3);
  float turn = atan(d.y, d.x), r = length(d) + .022 * sin(turn * 3. + time * .6) + .016 * sin(turn * 5. - time * .4);
  vec3 k = mix(c4, c5, s(.16, .3, r)); k = mix(k, c3, s(.26, .38, r)); k = mix(k, c2, s(.34, .48, r));
  k = mix(k, c1, s(.42, .58, r)); k = mix(k, c0, s(.5, .7, r)); return mix(k, page, s(.58, .9, r));
}
vec3 look(vec2 at, float second) {
  if (drift > 2.5) return second < .5 ? aura(at, a[0], a[1], a[2], a[3], a[4], a[5]) : aura(at, b[0], b[1], b[2], b[3], b[4], b[5]);
  if (drift > 1.5) return second < .5 ? rise(at, a[0], a[1], a[2], a[3], a[4], a[5]) : rise(at, b[0], b[1], b[2], b[3], b[4], b[5]);
  if (drift > .5) return second < .5 ? flow(at, a[0], a[1], a[2], a[3], a[4], a[5]) : flow(at, b[0], b[1], b[2], b[3], b[4], b[5]);
  return second < .5 ? tide(at, a[0], a[1], a[2], a[3], a[4], a[5]) : tide(at, b[0], b[1], b[2], b[3], b[4], b[5]);
}
void main() {
  vec2 at = vec2(gl_FragCoord.x / size.x * 2. - 1., 1. - gl_FragCoord.y / size.y); vec3 k;
  if (progress >= 1.) k = look(at, 1.);
  else {
    float past = at.y - .15 * at.x * at.x - (1.2 - progress * 1.62), l = past / .13, h = (past - .1) / .1;
    vec3 was = look(at + vec2(-at.x * .12, .085) * exp(-l * l), 0.), now = look(at - vec2(0., .06 * exp(-h * h)), 1.);
    k = mix(was, now, s(.03, .27, past));
    float crest = s(0., .12, progress) * s(1., .82, progress), p0 = past / .045, p1 = (past - .055) / .035, p2 = (past - .135) / .05;
    k = mix(k, b[3], .85 * crest * exp(-p0 * p0)); k = mix(k, b[4], .95 * crest * exp(-p1 * p1)); k = mix(k, b[5], .8 * crest * exp(-p2 * p2));
  }
  k += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 42.;
  gl_FragColor = vec4(k, 1.);
}`;

  /** How high the month's spending stands at five even steps. play.js reads it too. */
  window.MONTH = [0.03, 0.12, 0.36, 0.46, 0.82];

  window.Light = (() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)');
    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const flat = (name) => new Float32Array(LIGHTS[name].flatMap(rgb));
    const shared = document.createElement('canvas');
    const gl = shared.getContext('webgl', { antialias: false, preserveDrawingBuffer: true });
    const all = new Map();
    let at = {};

    const compile = () => {
      const program = gl.createProgram();
      const parts = [
        [gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'],
        [gl.FRAGMENT_SHADER, LIT],
      ];
      for (const [type, source] of parts) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const p = gl.getAttribLocation(program, 'p');
      gl.enableVertexAttribArray(p);
      gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
      at = Object.fromEntries(
        ['size', 'time', 'progress', 'level', 'drift', 'seed', 'a', 'b', 'page'].map((n) => [
          n,
          gl.getUniformLocation(program, n),
        ]),
      );
      return true;
    };

    /** This month so far, as a line from left to right. */
    const clipToWave = (pen, w, h) => {
      const days = window.MONTH;
      const x = (i) => (i / (days.length - 1)) * w;
      const y = (i) => h * (1 - days[i]);
      pen.globalCompositeOperation = 'destination-in';
      pen.beginPath();
      pen.moveTo(0, h);
      pen.lineTo(0, y(0));
      for (let i = 1; i < days.length; i++) {
        const middle = (x(i - 1) + x(i)) / 2;
        pen.bezierCurveTo(middle, y(i - 1), middle, y(i), x(i), y(i));
      }
      pen.lineTo(w, h);
      pen.fill();
      pen.globalCompositeOperation = 'source-over';
    };

    const draw = (canvas, state, now) => {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      // The light is soft, so it needs few pixels. A cut edge needs them all.
      const clip = canvas.dataset.clip;
      const scale = clip
        ? Math.min(devicePixelRatio, 2)
        : Math.min(1, (+canvas.dataset.detail || 620) / Math.max(width, height));
      const w = Math.round(width * scale);
      const h = Math.round(height * scale);
      if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
      const pen = canvas.getContext('2d');
      if (!gl || !at.size) {
        const fade = pen.createLinearGradient(0, 0, 0, h);
        const [, band, , body, heart, glow] = LIGHTS[state.to];
        [band, body, glow, heart].forEach((color, i) => fade.addColorStop(i * 0.14, color));
        if (canvas.dataset.kind === 'tide') fade.addColorStop(0.75, canvas.dataset.page || '#0b0a09');
        pen.fillStyle = fade;
        pen.fillRect(0, 0, w, h);
      } else {
        if (shared.width < w || shared.height < h)
          Object.assign(shared, { width: Math.max(shared.width, w), height: Math.max(shared.height, h) });
        gl.viewport(0, 0, w, h);
        gl.uniform2f(at.size, w, h);
        gl.uniform1f(at.time, still.matches ? 3 : now / 1000);
        gl.uniform1f(at.progress, state.progress);
        gl.uniform1f(at.level, +canvas.dataset.level || 1);
        gl.uniform1f(at.drift, { tide: 0, rise: 2, aura: 3 }[canvas.dataset.kind] ?? 1);
        gl.uniform1f(at.seed, +canvas.dataset.seed || 0);
        gl.uniform3fv(at.a, flat(state.from));
        gl.uniform3fv(at.b, flat(state.to));
        gl.uniform3fv(at.page, rgb(canvas.dataset.page || '#0b0a09'));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        pen.drawImage(shared, 0, shared.height - h, w, h, 0, 0, w, h);
      }
      if (clip) clipToWave(pen, w, h);
    };

    const paint = (now, force) => {
      for (const [canvas, state] of all) {
        if (!state.seen && !force) continue;
        if (state.since) {
          const share = Math.min(1, (now - state.since) / 1500);
          state.progress = share < 0.5 ? 2 * share * share : 1 - 2 * (1 - share) ** 2;
          if (share === 1) state.since = 0;
        }
        draw(canvas, state, now);
      }
    };

    let last = 0;
    const tick = (now) => {
      if (!still.matches && now - last > 32) {
        last = now;
        paint(now);
      }
      requestAnimationFrame(tick);
    };

    if (gl) {
      compile();
      shared.addEventListener('webglcontextlost', (event) => event.preventDefault());
      shared.addEventListener('webglcontextrestored', compile);
    }
    const watch = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) all.get(target).seen = isIntersecting;
      },
      { rootMargin: '120px' },
    );
    for (const canvas of document.querySelectorAll('canvas[data-light]')) {
      const name = canvas.dataset.light;
      all.set(canvas, { from: name, to: name, progress: 1, since: 0, seen: false });
      watch.observe(canvas);
    }
    const resized = new ResizeObserver(() => paint(performance.now(), true));
    resized.observe(document.body);
    requestAnimationFrame(tick);

    return {
      /** Sends a wave up the canvas that leaves it in another light. */
      change(canvas, name) {
        const state = all.get(canvas);
        if (state.to === name) return;
        Object.assign(state, {
          from: state.to,
          to: name,
          progress: still.matches ? 1 : 0,
          since: still.matches ? 0 : performance.now(),
        });
        if (still.matches) draw(canvas, state, 0);
      },
    };
  })();
}
