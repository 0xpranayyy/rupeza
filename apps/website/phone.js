/*
 * A real phone, drawn live: a milled frame, black glass and the app's own screens, lit like a product shot.
 * No library. One WebGL context draws every phone on the page and copies it to where it is needed.
 *
 *   const scene = Phone.stage(canvas, (now) => [{ x, y, z, turn, nod, roll, screen }], { glow: '#ff8b2b', lens: 22 });
 *   scene.show(0, 'paid');   // sends a wave up the glass that leaves the phone on another screen
 */
window.Phone = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const shared = document.createElement('canvas');
  const gl = shared.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return null;

  const WIDTH = 72;
  const HEIGHT = 150;
  const DEEP = 8.2;

  const VERTEX = `#version 300 es
in vec3 p; in vec3 n; in float m; uniform mat4 world, view; out vec3 at, turned, flat_; out float what;
void main() { vec4 w = world * vec4(p, 1.); at = w.xyz; turned = mat3(world) * n; flat_ = p; what = m; gl_Position = view * w; }`;

  const FRAGMENT = `#version 300 es
precision highp float;
in vec3 at, turned, flat_; in float what; out vec4 color;
uniform sampler2D was, now; uniform float progress; uniform vec3 eye, glow; uniform float shine;
float s(float a, float b, float v) { return smoothstep(a, b, v); }
float round_(vec2 p, vec2 half_, float r) { vec2 q = abs(p) - half_ + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
// A dark studio: two tall strip lights, a soft box overhead, and the page's own light from behind.
vec3 studio(vec3 d, float soft) {
  float az = atan(d.x, d.z), el = asin(clamp(d.y, -1., 1.)), e = .05 + soft;
  float left = s(.3 + e, .3 - e, abs(az + 1.25)) * s(1.15, .5, abs(el - .1));
  float right = s(.13 + e, .13 - e, abs(az - 1.05)) * s(1.1, .6, abs(el));
  float over = s(.75 - e, .75 + e, el) * s(-.9, .2, d.z);
  float behind = s(.25, -.75, d.z);
  return vec3(1., .97, .93) * (left * 1.5 + right * 2.1 + over * .9) + glow * behind * .5 + .018;
}
void main() {
  vec3 n = normalize(turned), v = normalize(eye - at), r = reflect(-v, n);
  float facing = clamp(dot(n, v), 0., 1.), edge = pow(1. - facing, 5.);
  if (what < .5) {
    float d = round_(flat_.xy, vec2(33.75, 73.05), 9.6), aa = fwidth(d);
    vec2 uv = vec2(flat_.x / 67.5 + .5, .5 - flat_.y / 146.1);
    float cross_ = uv.x * 2. - 1., past = uv.y - .12 * cross_ * cross_ - (1.2 - progress * 1.55), l = past / .12;
    vec3 a = texture(was, uv + vec2(0., .06) * exp(-l * l)).rgb, b = texture(now, uv).rgb;
    vec3 seen = progress >= 1. ? b : mix(a, b, s(.0, .22, past));
    float crest = s(0., .1, progress) * s(1., .8, progress), p0 = (past - .05) / .05;
    seen = mix(seen, vec3(1., .97, .9), .8 * crest * exp(-p0 * p0));
    vec3 glass = studio(r, .03) * (.035 + .9 * edge) * shine;
    color = vec4(mix(vec3(.012), seen, s(aa, -aa, d)) + glass, 1.);
  } else if (what < 1.5) {
    vec3 tint = vec3(.63, .585, .54);
    vec3 k = studio(r, .2) * mix(tint, vec3(1.), edge) * .85 + tint * .035;
    float band = s(.35, .15, abs(abs(flat_.y) - 56.)) * s(33., 35., abs(flat_.x));
    color = vec4(pow(k * (1. - .45 * band), vec3(.82)), 1.);
  } else {
    color = vec4(studio(r, .3) * (.1 + .6 * edge) + vec3(.045, .04, .036), 1.);
  }
}`;

  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const u = Object.fromEntries(
    ['world', 'view', 'was', 'now', 'progress', 'eye', 'glow', 'shine'].map((n) => [
      n,
      gl.getUniformLocation(program, n),
    ]),
  );

  // The body: one outline, pushed through a profile from the front glass, round the frame, to the back.
  const points = [];
  const faces = [];
  const outline = (w, h, r, steps) => {
    const ring = [];
    for (const [cx, cy, from] of [
      [w / 2 - r, h / 2 - r, 0],
      [-w / 2 + r, h / 2 - r, 90],
      [-w / 2 + r, -h / 2 + r, 180],
      [w / 2 - r, -h / 2 + r, 270],
    ])
      for (let i = 0; i <= steps; i++) {
        const t = ((from + (90 * i) / steps) * Math.PI) / 180;
        ring.push([cx + r * Math.cos(t), cy + r * Math.sin(t), Math.cos(t), Math.sin(t)]);
      }
    return ring;
  };
  const slab = (w, h, r, steps, profile, place = (p) => p) => {
    const ring = outline(w, h, r, steps);
    let before = -1;
    let what = null;
    for (const [inset, z, out, forward, material] of profile) {
      const start = points.length / 7;
      for (const [x, y, nx, ny] of ring) {
        const p = place([x - nx * inset, y - ny * inset, z]);
        const n = place([nx * out, ny * out, forward], true);
        points.push(...p, ...n, material);
      }
      if (before >= 0 && material === what)
        for (let i = 0; i < ring.length; i++) {
          const j = (i + 1) % ring.length;
          faces.push(before + i, start + i, before + j, before + j, start + i, start + j);
        }
      before = start;
      what = material;
    }
  };
  const cap = (w, h, r, steps, inset, z, forward, material, place = (p) => p) => {
    const start = points.length / 7;
    const face = place([0, 0, forward], true);
    points.push(...place([0, 0, z]), ...face, material);
    const ring = outline(w, h, r, steps);
    for (const [x, y, nx, ny] of ring) points.push(...place([x - nx * inset, y - ny * inset, z]), ...face, material);
    for (let i = 0; i < ring.length; i++) faces.push(start, start + 1 + i, start + 1 + ((i + 1) % ring.length));
  };
  const arc = (deep, bevel, steps, material) => {
    const half = deep / 2;
    const front = [];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * (Math.PI / 2);
      front.push([bevel * (1 - Math.sin(t)), half - bevel * (1 - Math.cos(t)), Math.sin(t), Math.cos(t), material]);
    }
    return [...front, ...front.map(([a, z, o, f, m]) => [a, -z, o, -f, m]).reverse()];
  };
  cap(WIDTH, HEIGHT, 12.2, 18, 1, DEEP / 2 + 0.12, 1, 0);
  slab(WIDTH, HEIGHT, 12.2, 18, [
    [1, DEEP / 2 + 0.12, 0, 1, 0],
    [0.85, DEEP / 2 - 0.1, 0.8, 0.6, 0],
  ]);
  slab(WIDTH, HEIGHT, 12.2, 18, arc(DEEP, 3, 12, 1));
  cap(WIDTH, HEIGHT, 12.2, 18, 2.9, -DEEP / 2 - 0.02, -1, 2);
  for (const [side, y, long] of [
    [1, 22, 20],
    [-1, 42, 7],
    [-1, 27, 12],
    [-1, 11, 12],
  ]) {
    const onSide = ([x, v, z], direction) =>
      direction ? [side * z, v, -side * x] : [side * (WIDTH / 2 + 0.1 + z), v + y, -side * x];
    slab(2.6, long, 1.3, 6, arc(1.3, 0.6, 5, 1), onSide);
    cap(2.6, long, 1.3, 6, 0.6, 0.65, 1, 1, onSide);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(faces), gl.STATIC_DRAW);
  [
    ['p', 3, 0],
    ['n', 3, 12],
    ['m', 1, 24],
  ].forEach(([name, size, from]) => {
    const place = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, size, gl.FLOAT, false, 28, from);
  });
  gl.enable(gl.DEPTH_TEST);

  // Screens arrive when a phone first needs them.
  const sharper = gl.getExtension('EXT_texture_filter_anisotropic');
  const screens = new Map();
  let waiting = () => {};
  const screen = (name) => {
    if (screens.has(name)) return screens.get(name);
    const entry = { texture: gl.createTexture(), ready: false };
    screens.set(name, entry);
    const image = new Image();
    image.decoding = 'async';
    image.src = `screens/${name}.webp`;
    image.decode().then(() => {
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, image);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (sharper) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      entry.ready = true;
      waiting();
    });
    return entry;
  };

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const place = ({ x = 0, y = 0, z = 0, turn = 0, nod = 0, roll = 0 }) => {
    const [a, b, c] = [turn, nod, roll].map((d) => (d * Math.PI) / 180);
    const [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
    // Turn about the upright axis, then nod, then roll
    return [
      ca * cc + sa * sb * sc, cb * sc, -sa * cc + ca * sb * sc, 0,
      -ca * sc + sa * sb * cc, cb * cc, sa * sc + ca * sb * cc, 0,
      sa * cb, -sb, ca * cb, 0,
      x, y, z, 1,
    ]; // prettier-ignore
  };

  const stages = new Set();
  const draw = (stage, now) => {
    const { canvas, phones } = stage;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(devicePixelRatio || 1, 2, 1700 / Math.max(width, height));
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    if (shared.width < w || shared.height < h)
      Object.assign(shared, { width: Math.max(shared.width, w), height: Math.max(shared.height, h) });
    const items = stage.layout(now);
    if (items.some((item, i) => !screen((phones[i] ??= { to: item.screen, from: item.screen, since: 0 }).to).ready))
      return;
    gl.viewport(0, 0, w, h);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const far = 620;
    const f = (2 * far) / stage.tall;
    gl.uniformMatrix4fv(u.view, false, [
      (f * h) / w, 0, 0, 0,
      0, f, 0, 0,
      0, 0, -2, -1,
      0, 0, 2 * far - 900, far,
    ]); // prettier-ignore
    gl.uniform3f(u.eye, 0, 0, far);
    gl.uniform3fv(u.glow, rgb(stage.glow));
    gl.uniform1i(u.was, 0);
    gl.uniform1i(u.now, 1);
    stage.moving = false;
    items.forEach((item, i) => {
      const phone = phones[i];
      const share = phone.since && !still.matches ? Math.min(1, (now - phone.since) / 1300) : 1;
      if (share < 1) stage.moving = true;
      gl.uniform1f(u.progress, share < 0.5 ? 2 * share * share : 1 - 2 * (1 - share) ** 2);
      gl.uniform1f(u.shine, item.shine ?? 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, screen(phone.from).texture);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, screen(phone.to).texture);
      gl.uniformMatrix4fv(u.world, false, place(item));
      gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0);
    });
    const pen = canvas.getContext('2d');
    pen.clearRect(0, 0, w, h);
    pen.drawImage(shared, 0, shared.height - h, w, h, 0, 0, w, h);
    canvas.classList.add('ready');
  };

  let asked = false;
  const ask = () => {
    if (asked) return;
    asked = true;
    requestAnimationFrame((now) => {
      asked = false;
      for (const stage of stages) {
        if (!stage.seen || !(stage.stale || stage.moving)) continue;
        stage.stale = false;
        draw(stage, now);
        if (stage.moving || stage.stale) ask();
      }
    });
  };
  const wake = (stage) => {
    stage.stale = true;
    if (stage.seen) ask();
  };
  waiting = () => stages.forEach(wake);
  const watch = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries)
        for (const stage of stages)
          if (stage.canvas === target) {
            stage.seen = isIntersecting;
            if (isIntersecting) wake(stage);
          }
    },
    { rootMargin: '300px' },
  );
  const sized = new ResizeObserver(waiting);

  return {
    stage(canvas, layout, { glow = '#ff8b2b', tall = 180 } = {}) {
      const stage = { canvas, layout, glow, tall, phones: [], seen: false, stale: true, moving: false };
      stages.add(stage);
      watch.observe(canvas);
      sized.observe(canvas);
      return {
        /** Something the layout reads has changed. Nothing is drawn while nothing changes. */
        redraw: () => wake(stage),
        glow(color) {
          stage.glow = color;
          wake(stage);
        },
        load: (...names) => names.forEach(screen),
        show(i, name) {
          const phone = stage.phones[i];
          if (!phone || phone.to === name) return;
          screen(name);
          Object.assign(phone, { from: phone.to, to: name, since: performance.now() });
          wake(stage);
        },
      };
    },
  };
})();
