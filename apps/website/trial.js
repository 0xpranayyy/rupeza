/* The trial: what the phone shows and what is written down, for four ways a payment can go. */
{
  const phone = document.querySelector('#trial-light');
  const word = document.querySelector('#trial-word');
  const body = document.querySelector('#trial-body');
  const log = document.querySelector('#trial-log');
  const buttons = [...document.querySelectorAll('.choices button')];

  const sending = {
    light: 'moving',
    word: 'Sending',
    title: 'Sending to Meghdoot Chai',
    text: 'This usually takes a few seconds.',
  };
  const paid = {
    light: 'paid',
    word: 'Paid',
    title: 'Meghdoot Chai has your money',
    text: 'The receipt has the bank’s reference number.',
  };
  const checking = {
    light: 'checking',
    word: 'Checking',
    title: 'Checking with your bank',
    text: 'Your bank hasn’t answered yet. Don’t pay again.',
  };
  const notPaid = {
    light: 'unpaid',
    word: 'Not paid',
    title: 'Your bank said no',
    text: 'Nothing was taken. You can try another account.',
  };

  const saved = { who: 'Our server', what: 'Payment saved with its own ID, before anything is sent' };
  const pin = { who: 'Your bank', what: 'Its own PIN screen opens. Rupeza can’t see it' };
  const ledger = { who: 'Ledger', what: '₹250 from you to Meghdoot Chai, written once' };

  const STORIES = {
    yes: [{ ...saved, show: sending }, pin, { who: 'Your bank', what: 'Paid' }, { ...ledger, show: paid }],
    drop: [
      { ...saved, show: sending },
      pin,
      { who: 'Network', what: 'Connection lost. That isn’t a “no”, so we wait', show: checking },
      { who: 'Our server', what: 'Asks the bank again after 90 seconds, three times at most' },
      { ...ledger, what: 'Bank says paid. ₹250, written once', show: paid },
    ],
    no: [
      { ...saved, show: sending },
      pin,
      { who: 'Your bank', what: 'Declined', show: notPaid },
      { who: 'Ledger', what: 'No money moved, so nothing is written' },
    ],
    twice: [
      { ...saved, show: sending },
      { who: 'Our server', what: 'Second tap has the same ID. It gets the same payment back' },
      pin,
      { ...ledger, what: '₹250, written once', show: paid },
    ],
  };

  let waiting = [];
  const step = ({ who, what, show }) => {
    const row = document.createElement('li');
    const from = document.createElement('span');
    from.textContent = who;
    const text = document.createElement('div');
    text.textContent = what;
    row.append(from, text);
    log.append(row);
    if (!show) return;
    window.Light.change(phone, show.light);
    word.textContent = show.word;
    body.querySelector('strong').textContent = show.title;
    body.querySelector('p').textContent = show.text;
  };
  const play = (name) => {
    waiting.forEach(clearTimeout);
    log.replaceChildren();
    buttons.forEach((button) => button.setAttribute('aria-pressed', button.dataset.story === name));
    const pace = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1500;
    waiting = STORIES[name].map((part, i) => setTimeout(step, i * pace, part));
  };
  buttons.forEach((button) =>
    button.addEventListener('click', () => {
      play(button.dataset.story);
      // On a narrow page the phone is below the buttons, so bring what changes into sight.
      if (matchMedia('(max-width: 900px)').matches) phone.scrollIntoView({ block: 'center' });
    }),
  );
}
