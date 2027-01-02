# Rupeza

**Money in motion.** A UPI payments app for Android and iOS, running entirely on simulated money.

![Rupeza screens](docs/screens/overview.png)

> **This is a simulation.** Rupeza is not authorised by NPCI, a PSP bank or Juspay, and cannot move money.
> Every person, bank, balance and reference is made up. Every screen says “Test mode” and every receipt says
> no real money moved. Never type a real UPI PIN, OTP or card number into it.

## Run it

You need Node 22.13 or later. For phones you also need Android Studio (JDK 17) or, on a Mac, Xcode and CocoaPods.

```bash
npm install
```

| To run                    | Command                                     |
| ------------------------- | ------------------------------------------- |
| Android                   | `npm run android -w @rupeza/mobile`         |
| iPhone                    | See [Native iPhone app](#native-iphone-app) |
| Browser preview, quickest | `npm run web`                               |
| Every check               | `npm run check`                             |

`apps/mobile` is the Android app: a bare React Native project with a committed `android/` folder. Expo supplies the
build tooling and the camera, haptics and secure storage modules. Expo Go is not used. Because the native folder is
committed, edit it directly: running `expo prebuild` again would overwrite changes such as the unsigned release build.

The app does not need the backend while simulating. To run the backend by itself:

```bash
WEBHOOK_SECRET=$(openssl rand -hex 32) npm run server
```

It listens on `127.0.0.1:8787`. The other settings are in `apps/server/.env.example`.

To run payments through Razorpay's sandbox instead of the simulator, follow [docs/razorpay.md](docs/razorpay.md).

## Test people

The code is always `246810`. These numbers cannot exist in India, where mobile numbers start with 6 to 9.

| Phone       | Person         | What it shows                                                        |
| ----------- | -------------- | -------------------------------------------------------------------- |
| 55500 00001 | Aarohi Mehta   | Saffron ₹48,250 and ₹1,82,000, Neem ₹6,400, and past payments        |
| 55500 00002 | Kabir Nair     | Empty history and only ₹40 at Neem: pay ₹41 for insufficient balance |
| 55500 00003 | Zoya Fernandes | No bank account on the number                                        |
| 55500 00004 | Rohan Das      | Device check fails once, then works. Account at Deccan               |

## Test codes and scenarios

Scan these from another screen, or tap **Use a test code** in the scanner. Results depend on the payee, so they are
the same every time. To see offline behaviour, turn on **You → Test bench → Pretend to be offline**.

| Code                                      | Payee                                | Result                                      | Data                                                                                                 |
| ----------------------------------------- | ------------------------------------ | ------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| ![](docs/qr/meghdoot.chai@rupezatest.png) | Meghdoot Chai                        | Payment succeeds                            | `upi://pay?pa=meghdoot.chai%40rupezatest&pn=Meghdoot%20Chai&am=30.00&cu=INR&tn=Two%20cutting%20chai` |
| ![](docs/qr/sunday.sabzi@rupezatest.png)  | Sunday Sabzi                         | Payment succeeds                            | `upi://pay?pa=sunday.sabzi%40rupezatest&pn=Sunday%20Sabzi&cu=INR`                                    |
| ![](docs/qr/monsoon.books@rupezatest.png) | Monsoon Books                        | Stays pending, then succeeds when you check | `upi://pay?pa=monsoon.books%40rupezatest&pn=Monsoon%20Books&am=499.00&cu=INR`                        |
| ![](docs/qr/nightowl.meds@rupezatest.png) | Night Owl Medicals                   | Stays pending for good                      | `upi://pay?pa=nightowl.meds%40rupezatest&pn=Night%20Owl%20Medicals&am=180.00&cu=INR`                 |
| ![](docs/qr/copper.kettle@rupezatest.png) | Copper Kettle                        | Fails: receiving bank is down               | `upi://pay?pa=copper.kettle%40rupezatest&pn=Copper%20Kettle&am=220.00&cu=INR`                        |
| ![](docs/qr/paper.lantern@rupezatest.png) | Paper Lantern                        | Your bank declines it                       | `upi://pay?pa=paper.lantern%40rupezatest&pn=Paper%20Lantern&am=1450.00&cu=INR`                       |
| ![](docs/qr/hilltop.fuel@rupezatest.png)  | Hilltop Fuel                         | Times out, then resolves as not charged     | `upi://pay?pa=hilltop.fuel%40rupezatest&pn=Hilltop%20Fuel&am=500.00&cu=INR`                          |
| ![](docs/qr/bluebird.cabs@rupezatest.png) | Bluebird Cabs                        | Money leaves, then comes back               | `upi://pay?pa=bluebird.cabs%40rupezatest&pn=Bluebird%20Cabs&am=340.00&cu=INR`                        |
| ![](docs/qr/unknown.png)                  | Unknown shop                         | Address does not exist                      | `upi://pay?pa=nobody.here@rupezatest&pn=Unknown%20shop&cu=INR`                                       |
| ![](docs/qr/real-handle.png)              | Code from outside the test directory | Refused in simulation                       | `upi://pay?pa=someone@examplebank&pn=Someone&cu=INR`                                                 |
| ![](docs/qr/tampered.png)                 | Tampered code                        | Refused: two payees in one code             | `upi://pay?pa=meghdoot.chai@rupezatest&pn=Meghdoot%20Chai&pa=copper.kettle@rupezatest`               |
| ![](docs/qr/website.png)                  | Website link                         | Refused: not a UPI code                     | `https://example.com/menu`                                                                           |

Also covered: a duplicate check (same person and amount within two minutes), the ₹1,00,000 limit, paying
yourself, and a wrong or expired sign-in code.

## Website

`apps/website` is plain HTML, CSS and JavaScript with no build step. Open it with any static server:

```bash
npx serve apps/website
```

Its moving light uses the colours and wave of the iPhone app. `phone.js` draws the phones in WebGL, without a library;
the pictures in `screens` are drawn from the app's measurements and aren't iPhone screenshots. After changing Hindi text,
run `design/website/fonts.sh`, because the Hindi font holds only the letters in use.

It is hosted on Cloudflare Pages by uploading the folder. It still needs a contact address, and a fresh look at every
number and status whenever it is updated.

## Brand kit

`brand` has the finished files and a guide, `brand/index.html`. To make them again:

```bash
python3 design/brand/logo.py && node design/brand/make.js && node design/brand/film.js
```

## How it is built

```
apps/mobile      React Native app: screens, design system, providers
apps/server      Fastify + SQLite sandbox backend
packages/core    Shared rules: money, UPI IDs, QR parsing, payment states, provider interface, simulator
```

- **Screens only know `UpiProvider`** (`packages/core/src/provider.ts`). `MockUpiProvider` implements it today.
  `JuspayUpiProvider` is the boundary for the live one.
- **There is no fallback to the simulator.** A build that asks for a live provider that isn't there stops with an
  explanation. A live build cannot quietly pretend.
- **Money is integer paise**, in its own type, from input to database.
- **A payment has one state machine**: created → pending → success, failed, declined or reversed. Settled payments
  cannot change, except success → reversed.
- **A timeout is never shown as a failure.** It stays pending until a status check answers.

### Native iPhone app

`apps/ios` is the iPhone app, in SwiftUI, for iOS 17 and later. It needs a Mac with Xcode 16 or later:

1. Open `apps/ios/Rupeza.xcodeproj`.
2. Choose an iPhone simulator and press Run. To run it on your own iPhone, first choose your team under Signing.

Every screen is in the Tide design. If you see notes in many colours on the first screen, it is an old copy: clone again. **You** shows the version at the bottom, 0.4.0 or later. It has its own simulator and the same test people and codes as above. A simulator has no camera, so use **Use a test
code** on the scanner. Payment rules live in `apps/ios/RupezaCore`; `swift test` runs its tests on a Mac or Linux. They
check Swift against answers written by `packages/core`, so after changing a rule there, run
`npm test -w @rupeza/core -- -u` and then make the same change in Swift.

It can also send its payments through Razorpay's sandbox, by way of the server on your Mac:
[docs/razorpay.md](docs/razorpay.md#pay-from-the-iphone-app).

It does not have these yet: app lock, help, reporting a problem, editing your name, more than one UPI ID, and removing
an account.

### Languages

English is written in the screens, as `t('Pay again')`. Hindi lives in `apps/mobile/src/i18n/hi.ts`. A phrase without
Hindi fails the type check. To add a language, add a file like it, its name in `i18n/index.ts`, its number words in
`packages/core/src/money.ts` and its dates in `apps/mobile/src/data/time.ts`.

### Backend

| Concern        | Approach                                                                                              |
| -------------- | ----------------------------------------------------------------------------------------------------- |
| Double payment | `Idempotency-Key` per intent. Same key and body replays, same key and different body is refused       |
| Sessions       | 15-minute access tokens and single-use refresh tokens, stored hashed. Reuse ends the session          |
| Truth          | Status comes from the gateway. Neither the app nor a webhook can set it                               |
| Webhooks       | HMAC over timestamp and body, constant-time compare, replay window. A valid one only triggers a check |
| Timeouts       | Unresolved payments are rechecked with backoff, then flagged `needs_attention` for a person           |
| Ledger         | One row per movement, added only. Corrections need a reason and two names (`ledger.ts`)               |
| Daily limits   | ₹1,00,000 and 20 payments in 24 hours, checked again at approval (`limits.ts` in core)                |
| Daily matching | Each Indian day is compared with the bank's records. Differences wait for a person (`matching.ts`)    |
| Logs           | No phone numbers, tokens, UPI IDs or request bodies                                                   |

### Security

- No screen asks for a UPI PIN. The approval sheet is a labelled stand-in for the NPCI secure component.
- Android asks for camera, internet, biometrics and vibration only. Microphone, storage and overlay are blocked.
- Cloud backup is off on Android. Release builds are unsigned until you add your own key.

## Builds on Codemagic

`codemagic.yaml` has two workflows, and neither needs signing keys:

| Workflow                    | Runs on                       | Does                                                          |
| --------------------------- | ----------------------------- | ------------------------------------------------------------- |
| Checks and Android test app | Pull requests into `main`     | Lint, types, tests, and an APK to install on an Android phone |
| iOS simulator build         | Changes to `main`, or by hand | Compiles the iOS app, unsigned, for the simulator             |

To connect it, add this repository at [codemagic.io](https://codemagic.io), then add the webhook shown on the app's
Webhooks tab to the GitHub repository. The APK is a simulated debug build for testing, not for sharing or the Play Store.
Running on an iPhone needs an Apple Developer account and signing, which are not set up.

## Signed Android release

The signing key is not in this repository and must never be. Set three environment variables, then build:

- `RUPEZA_KEYSTORE`: full path to the keystore file
- `RUPEZA_KEYSTORE_PASSWORD`: its password
- `RUPEZA_KEY_ALIAS`: `rupeza`

```bash
cd apps/mobile/android && ./gradlew :app:assembleRelease
```

Without them the release build is left unsigned. It never falls back to the public debug key. A signed release is still a
simulation: payments stay in test mode.

## Design

The design is moving to **Note**: every payment takes the colour of its size, like India's banknotes. Paying and its result
are built in it. The colours are in `apps/mobile/src/theme/notes.ts`, and `design/note` makes the engraving and figures.

Every other screen still uses the earlier design, **Mint**. Everyone you pay has a seal: fine woven lines, like the engraving on a banknote, worked
out from their UPI ID so it is always the same. The seal also shows what happened to the money.

| Payment  | The seal                    |
| -------- | --------------------------- |
| Sending  | Turns, part-drawn           |
| Paid     | Completes around the amount |
| Pending  | Holds still, part-drawn     |
| Not paid | Loses its colour and cracks |
| Returned | All but goes                |

Colour belongs to the seals. Buttons are ink on paper in light mode and paper on ink in dark. Green means paid or money
in, red means failure or danger, and words always say the same thing. Text contrast is tested at 4.5:1 or better in both
themes. Type is Anek and icons are Phosphor. Colours and corners are in `apps/mobile/src/theme/tokens.ts`, who gets which
seal is in `apps/mobile/src/ui/engraving.ts`, and `design/mint/make.js` draws the seals, the account card and the app icons.

### Touch, sound and common sense

Each kind of event has its own feel: a key, a choice, a detent on the slider, the point where letting go approves, and
each result. The sounds are original (`design/sound/make.py`) and few: a code read, a payment leaving, and how it
landed. Result sound and touch arrive when the seal does. Both can be turned off under You, Look and feel.

The app also looks out for the person paying:

- Amounts they’ve paid someone before are one tap away.
- Larger amounts are spelled out the Indian way, so a slipped zero is easy to see.
- A first payment, or one far above the most they’ve ever sent someone, gets a quiet note before they approve.
- A UPI ID can be pasted from a message or a payment link, or typed straight into search.
- Each day in Activity shows what was paid.
- A shared receipt opens with the test-payment notice, so it can’t pass as proof of payment.

No UPI, NPCI, bank or Juspay branding is used.

## What is left before real payments

[docs/juspay.md](docs/juspay.md) maps the adapter to Juspay's documented actions, signing rules and status codes. It is
from reading the documentation only: nothing has run against the SDK.

**Juspay**

1. A signed agreement, then sandbox credentials and access to the SDK package.
2. Implement `TpapBridge` (`apps/mobile/src/providers/juspay/JuspayUpiProvider.ts`) with the SDK version Juspay supplies.
3. Implement `PspGateway` (`apps/server/src/gateway.ts`) for status, and any request signing, on the server.
4. Agree with Juspay how webhooks are authenticated, and replace the simulated signature.
5. Add screens for SIM choice, permissions and setting a UPI PIN.
6. On iOS, get Apple's UPI Device Validation entitlement and raise the minimum to iOS 17.
7. Pass Juspay's integration checklist and QA on real devices. Simulators are not supported.

**PSP bank**

1. A sponsor bank, with its due diligence and contract.
2. A UPI handle issued for Rupeza, to replace `@rupezatest`.
3. Settlement, reconciliation files, dispute handling and customer support agreed with the bank.

**NPCI**

1. Third-party app provider approval, through the sponsor bank.
2. Certification, including the secure PIN component, device binding and the security audit.
3. Permission and guidelines for UPI branding, and compliance with rules on limits, data localisation and grievances.

**Rupeza**

1. Real phone verification in place of the fixed test code.
2. A production database, key management, monitoring, rate limits per user and an incident process.
3. An independent penetration test, app attestation and root detection.
4. Privacy policy, terms and a grievance officer.

The PSP bank and NPCI lists are a planning outline, not legal advice. Confirm them with the bank.

## Not included

Bill payments are left out. The brief made them optional, and a mock would suggest BBPS access that does not exist.
