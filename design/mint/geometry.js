/**
 * The geometry of the engraving: lines that weave in and out of each other round a ring.
 * Used by `make.js` only; the app ships the finished drawings.
 */
const RAINBOW = ['#FF9A3D', '#F2486B', '#8C6BFF', '#2EC4A6', '#FF9A3D'];
const TURN = Math.PI * 2;

/** A ring's lines in a 100 by 100 box, from one share of the way round to another. `tone` runs from ink to ink. */
function strands(ring, from = 0, to = 1) {
  const middle = ((ring.inner + ring.outer) / 2) * 50;
  const reach = ((ring.outer - ring.inner) / 2) * 50;
  const steps = Math.ceil(ring.waves * 16 * (to - from));
  return Array.from({ length: ring.lines }, (_, line) => {
    const phase = (line / ring.lines) * TURN;
    let d = '';
    for (let step = 0; step <= steps; step++) {
      const angle = (from + (step / steps) * (to - from)) * TURN;
      const radius = middle + reach * ring.swell(angle) * Math.cos(ring.waves * angle + phase);
      d += `${step ? 'L' : 'M'}${(50 + radius * Math.sin(angle)).toFixed(3)} ${(50 - radius * Math.cos(angle)).toFixed(3)}`;
    }
    return { d, tone: (Math.sin(phase) + 1) / 2 };
  });
}

/** The single ring round a small seal. */
function smallRings(petals, tight) {
  const doubled = tight && petals < 9;
  return [{ inner: 0.62, outer: 0.97, waves: petals * (doubled ? 2 : 1), lines: doubled ? 8 : 13, swell: () => 1 }];
}

/** Three rings with a clear middle, where the amount goes. */
function bigRings(petals) {
  return [
    { inner: 0.47, outer: 0.62, waves: petals * 3, lines: 10, swell: (a) => 0.8 + 0.2 * Math.cos(petals * 2 * a) },
    { inner: 0.56, outer: 0.86, waves: petals * 2, lines: 18, swell: (a) => 0.62 + 0.38 * Math.cos(petals * a) },
    { inner: 0.8, outer: 0.985, waves: petals * 4, lines: 12, swell: (a) => 0.72 + 0.28 * Math.sin(petals * a + 1) },
  ];
}

module.exports = { RAINBOW, strands, smallRings, bigRings };
