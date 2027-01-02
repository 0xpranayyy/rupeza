# Decisions

Newest first. Each entry says what we chose and why, in a few lines.

## 1 January 2027: what counts as spending

- **Only money that left and stayed gone.** Pending, failed and returned payments don't count, and neither does the part
  of a split that friends have paid back.
- **Money sent to people is shown apart.** It may be rent, a loan or a gift, and the app can't know. Someone who takes
  money for their shop as a person can be moved to a kind, and then it counts.
- **Months are compared day for day** while one is still going, and only when the history reaches back past the start of
  the month before. A month joined halfway would make the next one look dear.
- **Everything is worked out on the phone** from payments already there. Nothing about habits is sent anywhere. Where
  shops were moved to stays on this phone, out of backups.
- **Kinds are a guess** from the test shops' own labels. Real payments need the merchant codes the bank partner sends.

## 1 January 2027: the brand colour follows the time of day

Chosen over a colour people pick and a colour for each payee, because it is always warm and so always looks like Rupeza.

- **Only the everyday light changes.** Paid, checking and not paid look the same at any hour. A test compares them with
  the sky every five minutes, so no hour can drift towards an answer. It caught dawn turning greyish at 6 am.
- **It goes by the phone's clock**, not real sunrise, which would need location.
- **The app icon stays marigold.** iPhones don't let an app change its icon by itself.

## 1 January 2027: a split is the app's own note, and asking is a message

UPI requests between people ended on 1 October 2025, so a split moves no money and sends nothing by itself. The person
sends a message from their own chat app.

- **Shares always add up to the bill.** Others are asked for whole rupees and what doesn't divide stays with you. A test
  makes about ten thousand changes and checks the sum after each.
- **A share is settled only by the exact amount, from that UPI ID, after the split was made.** One payment settles one
  share, and a payment that is taken back settles none. Anything else, such as cash, is marked by hand.
- **Splits stay on this phone**, out of backups. They hold other people's names, so storing them on a server would need
  a reason and a privacy review. The cost: a new phone starts without them.
- **No access to contacts.** People paid before are offered, and anyone else is typed in.
- **Recognising money that arrives needs the bank partner** to report incoming payments. That is a question for Juspay.

## 1 January 2027: the design is Tide, replacing Note

One live light sits behind the screen, and a wave of it goes up as money leaves. It was chosen from three working
prototypes. The iPhone app has it on every screen. That was done before it had been seen on a phone, because a half-changed app
looked like an old one. The Android app follows once it has been.

- **The light has a job.** Its colour is the state of the payment: orange normal, green paid, blue checking, grey not
  paid. Words and an icon repeat it, and a test holds all of them to a contrast of 4.5 to 1 or better.
- **Timing is in `RupezaCore`, drawing is in `Tide.metal`.** So waves, interruptions and the finger are all tested. A wave
  under way is never cut off: it hurries, and the next one follows.
- **Cost.** It is drawn at full speed only while something moves, and 15 times a second at rest. Battery use and
  smoothness on older phones have not been measured.
- **Approving is a swipe up** on a full screen, in place of a slider on a sheet. In the real app the bank's own PIN screen
  follows it, which must be settled with Juspay.

## 2 January 2027: one iPhone app, the SwiftUI one

The owner asked for the old iPhone project to go, after it kept being opened by mistake. `apps/mobile` stays: it is the
Android app, and the Hindi and the Juspay connection point live there. It stays in git history if it is ever needed.

## 1 January 2027: a native iPhone app in SwiftUI, beside the React Native one

Asked for by the owner. SwiftUI gives the iPhone its own rolling digits, springs, sheets and accessibility, which is most
of what makes an app feel made for it. The cost is real: two iPhone codebases until one is retired, and every change to
a payment rule made twice. We should pick one before launch.

- **The rules are copied, and held equal by a test.** `packages/core/test/swift.test.ts` writes down what the TypeScript
  answers for money, codes, statuses and every test payment, and the Swift tests must answer the same. The Hindi is
  copied the same way.
- **All money logic is in `RupezaCore`**, which has no screens in it and is tested without a Mac.
- **The simulator is only in Debug builds.** A Release build has no provider, so it stops and says payments aren't set up.
- **Paying is one screen that changes**, not several, so the rosette can carry someone from the amount to the result. The
  idea of one thing staying on screen throughout came from a reference the owner sent. Nothing else was taken from it.

## 28 December 2026: the design is Note, replacing Mint (since replaced by Tide)

Mint still looked like a template: the same white boxes on every screen, and seals that were mostly decoration. In Note,
colour carries the one thing that matters, the amount. Every payment takes the colour of its size, as notes in a wallet
do, so many slips of an extra zero change the whole screen. Not all do: ₹2,000 and ₹20,000 are the same pink.

- **Colour is never the only signal.** The amount, words and an icon always say the same thing. On a note, results are in
  the note's one ink, because green and red would be lost. Failed and returned payments go back to plain paper, where
  red means failed.
- **Every ink is tested** for contrast of at least 4.5 to 1 on its note, day and night.
- **Only colours and abstract patterns** are borrowed from banknotes, never a picture of one. A lawyer should still check
  RBI's rules on reproducing notes before launch.
- **Engraving is ready-made pictures**, tinted by the phone, for the reason given under Mint below.
- **Amounts use figures cut from Anek with no spacing rules between pairs.** Those rules made ₹1,250 wider than the space
  worked out for it, and it was cut off.

The pay flow is built first. Other screens keep Mint until it is approved.

## 28 December 2026: daily limits belong to the server, and to the person

The server checks the limits when a payment is made and again when it is approved, in the same step that starts it, so
payments made together cannot slip past. The phone only explains them. It gets the limits with what was used, so a limit
can change without an app update. All the figures and rules are in `packages/core/src/limits.ts`.

- **24 hours, not a calendar day.** One source describes UPI's limit this way, and it avoids a double spend around midnight.
- **Per person, not per account.** The account is only what the phone tells us. This is stricter than a bank might be for
  someone with two accounts.
- **Payments still open count.** The money may have left. Failed and refunded ones give their room back.
- **Balance checks and account searches** go through the bank's SDK, so the app must get a yes from the server first.

The figures come from news and company blogs. We count only payments made in Rupeza, while the bank counts every app, so
the bank can still refuse a payment that we allow. Not done: a lower limit for a new phone or SIM, and higher limits for
hospitals, colleges and similar. Both need figures from the sponsor bank.

## 28 December 2026: the ledger records movements, and people correct it

Rupeza never holds money, so the ledger is a record of what banks told us, not a set of balances. One row is one movement
with a from and a to, so it cannot be out of balance. Open and failed payments write nothing. Rows cannot be changed or
deleted. A correction is a new row that needs a reason and two different names.

Every finished Indian day is compared with the bank's own list. That list may close a payment that was still open, because
it is the bank's answer. Anything that contradicts what we recorded becomes a difference for a person, and is never fixed
automatically. A bank that does not answer is a failed run, not an empty day.

Not done: what the person sees when a payment we showed as failed turns out to be paid, a screen for staff to handle
differences, and an alert that reaches someone's phone. The format, timing and delivery of the bank's list must come from
the bank. `PspGateway.records` is our guess at the least we need. Corrections name two people, but nothing proves who they
are until staff sign-in exists.

## 28 December 2026: English in the code is the key to every translation

`t('Pay again')` looks up the Hindi in `src/i18n/hi.ts`. Screens stay readable, there are no invented key names, and a
phrase without Hindi does not compile. Tests check that names and amounts keep their places, and that nothing unused is
left behind. Another language is one more file, its number words and its dates. Names of people and banks are not translated.

The Hindi is everyday speech with the words people already use, such as पेमेंट and बैलेंस, and digits stay 1, 2, 3. It was
not written by a native speaker and needs one's review before release. The camera and Face ID questions on iPhone are
still in English.

## 27 December 2026: the design is Mint, replacing Line

Line was built and turned down: too plain, with no colour or depth. Mint draws on the engraving on banknotes. Every person
and shop gets a seal worked out from their UPI ID, so a list is colourful without anyone drawing pictures for it. The
same seal carries the payment: part-drawn on the way, complete when paid, cracked if it fails.

Colour belongs to the seals. Buttons are ink on paper, or paper on ink. No seal ink is near green or red, which are kept
for paid and failed, and a test holds that. A seal is a drawing, not proof of who someone is: two people can have similar
ones, so the bank-verified name is always beside it.

The seals were first drawn live, and that froze the app for about 20 seconds on the Android emulator just after a payment was
approved. They are now drawn once, at build time, as pairs of masks (2.2 MB with the card) that the phone only tints and
turns. The emulator has no graphics hardware, so speed on a real, cheap phone still has to be measured.

## 27 December 2026: amount and review are one screen

Payee, verified name, amount, note and account now sit together, and the next step is approval. That removes one tap from
every payment. The name and amount are repeated on the approval sheet, with any warning, so there is still a moment to
check. In the real app the bank's PIN screen takes that sheet's place, so where the warnings go must be settled with Juspay.

## 27 December 2026: the brand is Rupeza, in the "Line" direction (design since replaced by Mint)

One line runs from you to them. People and amounts hang from it, as Hindi letters hang from their headline. The line
completes when a payment is paid, stops while we wait and breaks if it fails. Marigold for the main action, ink for text
and the line, green only for paid or money in, red only for failure. Typeface: Anek. The name still needs a trademark check.

## 27 December 2026: the server records a payment before the bank's PIN screen opens

With the bank's SDK, the PIN screen itself sends the payment, so the server used to hear about it only afterwards, if at
all. A paid payment could then expire on our side and show as failed. Now the app must get a yes from `begin` first. If
that call fails, the PIN screen stays shut. Once it has opened, only the bank can say the payment failed.

The cost: a payment cancelled on the PIN screen shows as pending until the bank confirms that nothing arrived.

## 27 December 2026: at most three status checks per payment, 90 seconds apart

These are NPCI's reported limits, and the server enforces them whatever the app asks. The numbers live in one place,
`STATUS_CHECKS`. Messages the bank sends us are answered with a check that does not count towards the three. After the
third check, an open payment is flagged for a person. All of this needs the sponsor bank's confirmation.

## 27 December 2026: a contradiction is flagged, not applied

If the bank reports a different ending for a payment we have closed, we keep the record, mark it for a person and never
rewrite it silently. The ledger, when built, will correct it with a new entry.
