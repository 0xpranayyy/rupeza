/* Depth, the scrolling story and the tiles people can play with. The page reads fully without any of it. */
{
  const find = (selector) => document.querySelector(selector);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 900px)');
  const rupees = (amount) => `₹${amount.toLocaleString('en-IN')}`;
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

  // A phone has sides. Each is a stack of thin slices behind the glass.
  for (const phone of document.querySelectorAll('.scene .phone')) {
    for (let i = 1; i <= 12; i++) {
      const slice = document.createElement('i');
      slice.className = 'slice';
      slice.style.transform = `translateZ(${-i * 1.6}px)`;
      phone.prepend(slice);
    }
  }

  // The opening leans towards the pointer.
  const trio = find('.trio');
  const hero = find('.hero');
  hero.addEventListener('pointermove', (event) => {
    if (still.matches || event.pointerType === 'touch') return;
    trio.style.setProperty('--turn', `${(event.clientX / innerWidth - 0.5) * 14}deg`);
    trio.style.setProperty('--nod', `${(0.5 - event.clientY / innerHeight) * 8}deg`);
  });
  hero.addEventListener('pointerleave', () => {
    trio.style.removeProperty('--turn');
    trio.style.removeProperty('--nod');
  });

  // The story: how far it has scrolled decides the step, and the light follows.
  const SCREENS = [
    ['To Meghdoot Chai', 'Swipe up to pay', 'Saffron Test Bank ••4821'],
    ['Sending', 'Sending to Meghdoot Chai', 'This usually takes a few seconds.'],
    ['Checking', 'Checking with your bank', 'Don’t pay again yet.'],
    ['Paid', 'Meghdoot Chai has it', 'Your bank confirmed it.'],
    ['Paid', 'Meghdoot Chai has it', 'Your bank confirmed it.'],
  ];
  const story = find('.story');
  const steps = [...document.querySelectorAll('.steps li')];
  const phone = find('#story-phone');
  const aura = find('#story-light');
  const centre = () => (aura.dataset.level = narrow.matches ? 0.001 : 0.44);
  centre();
  narrow.addEventListener('change', centre);
  let step = -1;
  const show = (next) => {
    if (next === step) return;
    step = next;
    steps.forEach((item, i) => item.classList.toggle('on', i === step));
    window.Light.change(aura, steps[step].dataset.light);
    window.Light.change(find('#story-screen'), steps[step].dataset.light);
    const [word, title, text] = SCREENS[step];
    find('#story-word').textContent = word;
    find('#story-under strong').textContent = title;
    find('#story-under span').textContent = text;
    phone.classList.toggle('written', step === steps.length - 1);
  };
  const scroll = () => {
    const box = story.getBoundingClientRect();
    const share = clamp(-box.top / (box.height - innerHeight), 0, 1);
    show(Math.min(steps.length - 1, Math.floor(share * steps.length)));
    if (!still.matches) {
      phone.style.transform = `rotateY(${(-30 + share * 56).toFixed(2)}deg) rotateX(${(8 - share * 10).toFixed(2)}deg)`;
      trio.style.setProperty('--open', clamp(scrollY / innerHeight, 0, 1).toFixed(3));
    }
  };
  addEventListener('scroll', scroll, { passive: true });
  addEventListener('resize', scroll);
  scroll();

  // Pay as often as you like.
  let taps = 0;
  find('#tap').addEventListener('click', () => {
    taps++;
    find('#tap span').textContent = 'Paid';
    window.Light.change(find('#tap-light'), 'returned');
    find('#tap-says').textContent =
      taps === 1 ? 'Paid once. Now tap it again.' : `${taps} taps. Still one payment of ₹250.`;
    if (!still.matches)
      find('#tap').animate([{ scale: 0.94 }, { scale: 1.03 }, { scale: 1 }], { duration: 320, easing: 'ease-out' });
  });

  // The month, along the same curve the light is cut to.
  const range = find('#wave-range');
  const height = (share) => {
    const at = share * (window.MONTH.length - 1);
    const i = Math.min(window.MONTH.length - 2, Math.floor(at));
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
    return window.MONTH[i] + (window.MONTH[i + 1] - window.MONTH[i]) * rise;
  };
  const nth = (day) => day + (day > 3 && day < 21 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[day % 10] || 'th');
  const slide = () => {
    const share = (range.value - 1) / (range.max - 1);
    const line = find('#wave-line').style;
    line.left = `${share * 100}%`;
    line.height = `${height(share) * 100}%`;
    find('#wave-sum').textContent = rupees(Math.round((8420 * height(share)) / window.MONTH.at(-1)));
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
