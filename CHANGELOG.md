# Changelog

## Unreleased

- Fixed a payment approved on the bank's PIN screen being recorded as failed. This path is not in use yet, so no real
  payment was affected.
- Fixed the same path saying "not sent" when the network dropped after the PIN. It now says the payment is pending.
- A PIN screen opens once per payment, even with quick taps or a second phone.
- The server limits status checks to three per payment, 90 seconds apart, and flags payments that stay open.
- Payment history can no longer be changed or deleted in the database.
- Chose the name Rupeza and the "Line" design direction. Added `docs/DECISIONS.md`.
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
