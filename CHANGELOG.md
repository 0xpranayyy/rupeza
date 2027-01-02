# Changelog

## Unreleased

- The server can send test payments through Razorpay's sandbox, with no real money. You choose each result on Razorpay's
  dashboard: paid, came back or still checking. Live keys are refused. Steps are in `docs/razorpay.md`. In a real
  test account, one payment was paid and one came back, and both showed correctly in Rupeza. The Android app
  doesn't use it yet.
- The iPhone app can pay through that sandbox, by way of the server on your Mac. Turn it on in **You**, under Test bench.
  A payment whose answer is lost stays "checking" and is never called unsent. Not yet run in Xcode.
- `bash start.sh` sets up the sandbox on a Mac in one go: it asks for the test key, starts the server and opens Xcode.
- Fixed two faults the real sandbox showed: a payment could be called failed when its ID had already been used, and daily
  matching couldn't read Razorpay's statement, which lists payouts without their details.
- Added a brand kit in `brand`: logos, eight adverts in English and Hindi, social covers, business card, poster, an
  11-second film in two shapes, backgrounds and a guide. `design/brand` makes them.
- Added a website in `apps/website`: the app's screens on 3D phones drawn live, a payment told by scrolling, tiles to
  play with, a demonstration to break, a brief for sponsor banks, where things stand and a privacy page. It says plainly
  that Rupeza is in development, can't move real money and isn't approved by anyone yet. It has no cookies, tracking or
  forms.
- Removed the old React Native iPhone project, `apps/mobile/ios`. The only iPhone app is now `apps/ios/Rupeza.xcodeproj`.
  The Android app in `apps/mobile` is unchanged.
- Sign-up, Home, Activity, payment details and You in the iPhone app are now in the Tide design, so the new look starts
  on the first screen. It is version 0.4.0, shown at the bottom of You.
- The balance sits in the heart of the light on Home. Your code to scan sits there on You.
- Activity shows what you sent in the last 7 days, and gives the whole screen to the results while you search.
- Sign-up ends by showing your new UPI ID and the account its money goes to.
- Added a spending screen to the iPhone app. This month rises as a wave with last month dotted behind it; slide along it
  to compare any day. Home and Activity lead to it.
- Shops are sorted into kinds such as groceries and eating out. Move a shop once and it stays moved.
- Money sent to people is shown but not counted as spending, and what friends pay back from a split is taken off.
- Test mode now starts with about three months of made-up payments, so there is something to compare.
- The light in the iPhone app now follows the time of day: soft at dawn, marigold by day, deep at dusk and plum at
  night. It goes by the phone's clock and fades over an hour. Green, blue and grey answers look the same at any hour.
- Added splitting a bill to the iPhone app. Each person is a band as tall as their share; drag an edge to change it, or
  tap to type an exact amount. Big groups, very large text and VoiceOver get a list with plus and minus instead.
- You ask for the money with a message you send yourself, or a code to scan. In this test version the message says first
  that it is a test and nobody owes anything.
- A share turns green when the exact amount arrives from that person, or when you mark it as paid. Home lists money still
  to come back.
- Chose the Tide design. Rebuilt paying in the iPhone app in it: one light runs from scanning to the receipt, and a wave
  goes up as the money leaves. Orange is normal, green is paid, blue is checking with the bank and grey is not paid.
  Words and an icon always say the same.
- The iPhone app now approves a payment with a swipe up, on a full screen with the verified name, UPI ID and account. A
  short swipe does nothing. With VoiceOver, Switch Control or reduced motion it is a plain button.
- The iPhone app's English typeface is now Host Grotesk. Hindi stays in Anek Devanagari.
- Started a native iPhone app in SwiftUI, in `apps/ios`, in the Note design: sign-up, home, scanning, paying, receipts,
  activity, accounts and settings, in English and Hindi. It is simulated only. It has not been built in Xcode yet.
- In the iPhone app one engraved rosette runs through every screen. It turns as you type, spins while money is sent and
  opens when it arrives. Paying is one continuous screen, so the name and amount never leave it.
- The iPhone app's payment rules are tested against the same answers as the existing app's.
- Rebuilt paying in the new Note design: the whole screen takes the colour of the amount, following India's banknotes, and
  changes as you type. The other screens still have the Mint design.
- The result screen is printed on the same note. Its engraving turns while money is sent and opens out when it is paid.
  A failed or returned payment loses its colour.
- In dark mode, notes are deep, and their colour becomes the ink.
- Amounts are set in larger, wider figures. Suggested amounts show the colour they will turn the screen.
- Typing up to a bigger note can be felt as a light tick.
- Added Hindi across the whole app: every screen, error, receipt, date, amount in words and screen-reader label. It
  follows the phone's language, and can be changed on the first screen or in Look and feel. A native speaker has not
  reviewed it yet.
- Hindi uses Anek Devanagari, the sibling of the app's English typeface. Notes written in Hindi use it in either language.
- "On Tuesday" style reminders on the amount screen now read "Last paid: ₹250, Tuesday".
- The Activity filter for money you sent now says "Sent" instead of "Paid".
- Fixed amounts being cut off on the pay screen when the phone is set to very large text.
- Added a ledger on the server. Each movement of money is one entry with both its sides. Entries cannot be changed or
  deleted, and a correction is a new entry with a reason and two people's names.
- Added daily matching: each finished day is compared with the bank's own records. Payments still open are settled from
  them, and any difference is flagged for a person. If the bank does not answer, the day waits and is never skipped.
- Added daily limits: up to ₹1,00,000 and 20 payments in any 24 hours. The pay screen says how much can still be sent and
  when the rest is possible, before anything is approved. Failed and refunded payments don't count.
- Limited balance checks to 50, and searches for bank accounts to 25, in any 24 hours.
- Added "How much can I send in a day?" to Help.
- The amount, payee and account of a payment can no longer be changed in the database after it is made.

## 0.3.0 (27 December 2026)

- Rebuilt every screen in the Mint design, light and dark: fine engraved seals like the patterns on banknotes, grouped
  lists, a floating tab bar and new app icons. It replaces the Line design, which was never released.
- Everyone you pay has a seal of their own, drawn from their UPI ID. It completes when a payment is paid, stays part-drawn
  while we check, and cracks if the payment fails.
- Home shows your account card, with your code and paying a UPI ID one tap away.
- On small phones, the payee sits beside their seal so the note stays in view.
- Paying takes one tap fewer: amount, verified name, note and account are on one screen.
- The result screen is now the full receipt, with sharing one tap away. Failed payments offer Try again.
- Receipts carry the full date instead of "Today".
- Pending payments now say "Checking with your bank" and ask people not to pay again yet.
- Long names, long amounts and small phones no longer push keypad keys off the screen.
- Fixed a payment approved on the bank's PIN screen being recorded as failed. This path is not in use yet, so no real
  payment was affected.
- Fixed the same path saying "not sent" when the network dropped after the PIN. It now says the payment is pending.
- A PIN screen opens once per payment, even with quick taps or a second phone.
- The server limits status checks to three per payment, 90 seconds apart, and flags payments that stay open.
- Payment history can no longer be changed or deleted in the database.
- Chose the name Rupeza and the Mint design. Added `docs/DECISIONS.md`.
- Added `docs/COMPLIANCE.md`: the rules that apply to a UPI app, how far each was checked, and who must answer the rest.
- Started this changelog.

## 0.2.0 (27 December 2026)

- Rebuilt the interface: 3D artwork, new type, account card, icons and receipts.
- Added separate vibrations and original sounds for paid, pending and failed. Both can be turned off.
- Added usual amounts, amounts in words, and a second look at first or unusually large payments.
- UPI IDs can be pasted or typed into search.
- Fixed the sending screen opening without its amount, double vibration on the keypad, and quick slides not approving.

## 0.1.0

- First simulated app: sign-up, linking a test account, scan, pay, history, accounts and settings.
- Graphite and paper redesign, Codemagic builds and signed Android releases.
