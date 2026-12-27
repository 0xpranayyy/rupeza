# Decisions

Newest first. Each entry says what we chose and why, in a few lines.

## 27 December 2026: amount and review are one screen

Payee, verified name, amount, note and account now sit together, and the next step is approval. That removes one tap from
every payment. The name and amount are repeated on the approval sheet, with any warning, so there is still a moment to
check. In the real app the bank's PIN screen takes that sheet's place, so where the warnings go must be settled with Juspay.

## 27 December 2026: the brand is Rupeza, in the "Line" direction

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
