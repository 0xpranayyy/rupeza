/* Depth, the scrolling story and the tiles people can play with. The page reads fully without any of it. */
{
  const find = (selector) => document.querySelector(selector);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 900px)');
  const rupees = (amount) => `₹${amount.toLocaleString('en-IN')}`;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  const GLOW = { day: '#ff8b2b', moving: '#ee4f70', checking: '#5b8ad6', paid: '#3fbf73', unpaid: '#a39d93' };
  const ease = (x) => 1 - (1 - x) ** 4;

  /** A phone stage, or, where 3D isn't available, the same screens as flat pictures. */
  const stage = (selector, layout, options) => {
    const canvas = find(selector);
    if (window.Phone) return window.Phone.stage(canvas, layout, options);
    const flat = new Image(390, 844);
    flat.className = 'flat';
    flat.alt = canvas.getAttribute('aria-label');
    flat.src = `screens/${layout(0).at(-1).screen}.webp`;
    canvas.replaceWith(flat);
    return { redraw() {}, glow() {}, load() {}, show: (_, name) => (flat.src = `screens/${name}.webp`) };
  };

  /** A number that glides to where it is sent, and then stops asking for frames. */
  const glide = (value, changed) => {
    let to = value;
    let busy = false;
    const step = () => {
      self.now += (to - self.now) * 0.14;
      busy = Math.abs(to - self.now) > 0.0004;
      if (!busy) self.now = to;
      changed();
      if (busy) requestAnimationFrame(step);
    };
    const self = {
      now: value,
      go(next) {
        to = next;
        if (still.matches) {
          if (self.now !== to) changed((self.now = to));
        } else if (!busy && to !== self.now) {
          busy = true;
          requestAnimationFrame(step);
        }
      },
    };
    return self;
  };

  // The opening: three phones settle into place, lean towards the pointer and part as the page scrolls.
  const hero = find('.hero');
  const settle = { from: 0, share: still.matches ? 1 : 0 };
  const nudge = () => trio?.redraw();
  const lean = glide(0, nudge);
  const tip = glide(0, nudge);
  const part = glide(0, nudge);
  const trio = stage(
    '#hero-phones',
    (now) => {
      if (settle.share < 1) {
        settle.from ||= now;
        settle.share = Math.min(1, (now - settle.from) / 1700);
        requestAnimationFrame(nudge);
      }
      const k = ease(settle.share);
      const wide = narrow.matches ? 62 : 82;
      const away = (1 - k) * 46;
      const turn = lean.now * 9;
      const side = (way, screen) => ({
        screen,
        x: way * (wide + part.now * 26 - away),
        y: -9 - away * 0.7 - part.now * 6,
        z: -46 - away * 1.4,
        turn: way * (-25 + part.now * 12) + turn,
        nod: tip.now * 5,
        roll: way * -3.5,
      });
      return [
        side(-1, 'checking'),
        side(1, 'paid'),
        { screen: 'swipe', y: 3 - away * 1.1, z: 16, turn: turn - (1 - k) * 38, nod: tip.now * 5 + part.now * -7 },
      ];
    },
    { tall: 176 },
  );
  hero.addEventListener('pointermove', (event) => {
    if (still.matches || event.pointerType === 'touch') return;
    lean.go(event.clientX / innerWidth - 0.5);
    tip.go(event.clientY / innerHeight - 0.5);
  });
  hero.addEventListener('pointerleave', () => {
    lean.go(0);
    tip.go(0);
  });

  // The claim lights up word by word as it is read.
  const claim = find('#claim');
  claim.innerHTML = claim.textContent.replace(/\S+/g, '<span>$&</span>');
  const words = [...claim.children];

  // The story: how far it has scrolled decides the step, and the phone and the light follow.
  const story = find('.story');
  const steps = [...document.querySelectorAll('.steps li')];
  const rail = [...document.querySelectorAll('.rail i')];
  const aura = find('#story-light');
  const turned = glide(0, () => teller?.redraw());
  const teller = stage(
    '#story-phone',
    () => [
      {
        screen: 'swipe',
        turn: -34 + turned.now * 62,
        nod: 7 - turned.now * 11,
        roll: 2.5 - turned.now * 5,
        y: narrow.matches ? 0 : -2,
      },
    ],
    { tall: 184 },
  );
  const centre = () => {
    Object.assign(
      aura.dataset,
      narrow.matches ? { level: 0.0001, middle: 0.66, spread: 1.35 } : { level: 0.46, middle: 0.5, spread: 1 },
    );
  };
  centre();
  narrow.addEventListener('change', centre);
  let step = -1;
  const show = (next) => {
    if (next === step) return;
    step = next;
    steps.forEach((item, i) => item.classList.toggle('on', i === step));
    const { light, screen } = steps[step].dataset;
    window.Light.change(aura, light);
    teller.glow(GLOW[light]);
    teller.show(0, screen);
    story.classList.toggle('written', step === steps.length - 1);
  };
  const scroll = () => {
    const box = story.getBoundingClientRect();
    const share = clamp(-box.top / (box.height - innerHeight), 0, 1);
    show(Math.min(steps.length - 1, Math.floor(share * steps.length)));
    rail.forEach((bar, i) => bar.style.setProperty('--done', clamp(share * steps.length - i, 0, 1)));
    turned.go(share);
    part.go(clamp(scrollY / innerHeight, 0, 1));
    const lit = claim.getBoundingClientRect();
    const read =
      clamp((innerHeight * 0.86 - lit.top) / (innerHeight * 0.5 + lit.height * 0.5), 0, 1) * (words.length + 3);
    words.forEach((word, i) => (word.style.opacity = still.matches ? 1 : clamp(read - i, 0.2, 1)));
    if (box.top < innerHeight * 2) teller.load('swipe', 'sending', 'checking', 'paid');
  };
  addEventListener('scroll', scroll, { passive: true });
  addEventListener('resize', scroll);
  scroll();

  // The phone beside the payment people can break. trial.js says what it shows.
  const broken = stage(
    '#trial-phone',
    () => [{ screen: 'paid', turn: narrow.matches ? -14 : -22, nod: 4, roll: 1.5 }],
    {
      tall: 176,
      glow: GLOW.paid,
    },
  );
  window.trialShows = (screen, light) => {
    window.Light.change(find('#trial-light'), light);
    broken.glow(GLOW[light]);
    broken.show(0, screen);
  };

  // Pay as often as you like.
  let taps = 0;
  find('#tap').addEventListener('click', () => {
    taps++;
    find('#tap span').textContent = 'Paid';
    window.Light.change(find('#tap-light'), 'paid');
    find('#tap-says').textContent =
      taps === 1 ? 'Paid once. Now tap it again.' : `${taps} taps. Still one payment of ₹250.`;
    if (!still.matches)
      find('#tap').animate([{ scale: 0.94 }, { scale: 1.03 }, { scale: 1 }], { duration: 320, easing: 'ease-out' });
  });

  // The month, along the same curve as the drawing.
  const MONTH = [0.03, 0.12, 0.36, 0.46, 0.82];
  const range = find('#wave-range');
  const height = (share) => {
    const at = share * (MONTH.length - 1);
    const i = Math.min(MONTH.length - 2, Math.floor(at));
    const along = at - i;
    // The curve is a Bézier that eases in x as well, so find where it is at this x.
    let low = 0;
    let high = 1;
    for (let n = 0; n < 18; n++) {
      const t = (low + high) / 2;
      const x = 1.5 * t * (1 - t) ** 2 + 1.5 * t * t * (1 - t) + t ** 3;
      if (x < along) low = t;
      else high = t;
    }
    const rise = 3 * low * low - 2 * low ** 3;
    return MONTH[i] + (MONTH[i + 1] - MONTH[i]) * rise;
  };
  const nth = (day) => day + (day > 3 && day < 21 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[day % 10] || 'th');
  const slide = () => {
    const share = (range.value - 1) / (range.max - 1);
    const line = find('#wave-line').style;
    line.left = `${share * 100}%`;
    line.height = `${height(share) * 100}%`;
    find('#wave-so-far').style.clipPath = `inset(0 ${(1 - share) * 100}% 0 0)`;
    find('#wave-sum').textContent = rupees(Math.round((8420 * height(share)) / MONTH.at(-1)));
    find('#wave-day').textContent = `spent by the ${nth(+range.value)}`;
  };
  range.addEventListener('input', slide);
  slide();

  // One extra zero.
  find('#zero').addEventListener('click', () => {
    const says = find('#zero-says');
    const alarm = says.classList.toggle('alarm');
    says.textContent = alarm ? says.dataset.alarm : says.dataset.calm;
    find('#zero-sum').textContent = alarm ? '₹25,000' : '₹2,500';
    find('#zero').textContent = alarm ? 'Take it away' : 'Add a zero';
  });

  // Shares of a bill. They always add up.
  const bands = find('#bands');
  const rows = [...bands.querySelectorAll('div')];
  const shares = [750, 1000, 650];
  const LEAST = 300;
  const layBands = () => {
    bands.style.gridTemplateRows = `${shares[0]}fr 0 ${shares[1]}fr 0 ${shares[2]}fr`;
    rows.forEach((row, i) => (row.lastElementChild.textContent = rupees(shares[i])));
    bands.querySelectorAll('button').forEach((edge, i) => {
      edge.setAttribute('aria-valuemin', LEAST);
      edge.setAttribute('aria-valuemax', shares[i] + shares[i + 1] - LEAST);
      edge.setAttribute('aria-valuenow', shares[i]);
      edge.setAttribute('aria-valuetext', `${rupees(shares[i])} and ${rupees(shares[i + 1])}`);
    });
  };
  const moveEdge = (i, upper) => {
    const both = shares[i] + shares[i + 1];
    shares[i] = clamp(Math.round(upper / 10) * 10, LEAST, both - LEAST);
    shares[i + 1] = both - shares[i];
    layBands();
  };
  bands.querySelectorAll('button').forEach((edge, i) => {
    edge.addEventListener('pointerdown', (event) => {
      const from = { y: event.clientY, share: shares[i] };
      edge.setPointerCapture(event.pointerId);
      edge.onpointermove = (move) => moveEdge(i, from.share + ((move.clientY - from.y) / bands.clientHeight) * 2400);
    });
    for (const end of ['pointerup', 'pointercancel']) edge.addEventListener(end, () => (edge.onpointermove = null));
    edge.addEventListener('keydown', (event) => {
      const by = { ArrowDown: 50, ArrowRight: 50, ArrowUp: -50, ArrowLeft: -50 }[event.key];
      if (!by) return;
      event.preventDefault();
      moveEdge(i, shares[i] + by);
    });
  });
  layBands();

  // The same amount, in the other language.
  find('#switch').addEventListener('click', () => {
    const words = find('#tongue');
    const english = words.lang !== 'en';
    words.lang = english ? 'en' : 'hi';
    words.textContent = english ? 'One thousand two hundred fifty rupees' : 'एक हज़ार दो सौ पचास रुपये';
    find('#switch').lang = english ? 'hi' : 'en';
    find('#switch').textContent = english ? 'हिन्दी में पढ़ें' : 'Read it in English';
  });
}
