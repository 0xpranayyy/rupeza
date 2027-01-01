# Compliance list

Last checked: 27 December 2026. This is a working list by engineers, not legal advice.

**How far each item was checked**

- **Read:** we read the regulator's own text.
- **Excerpt:** we saw parts of the official document through a search engine, not the whole document.
- **Reported:** news or law-firm reports only. Confirm before building on it.

NPCI's website refuses automated readers, so someone must download its
[UPI Consolidated Circular](https://www.npci.org.in/uploads/UPI_Consolidated_Circular_f9c023a0ef.pdf) by hand. It is reported
to be v1.0 of 18 September 2026, merging circulars up to 31 July 2026. It should settle most items marked below it.

## Rules

| Rule                                                                                             | What it means for the app                                                           | Checked               | Source                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| At least two separate factors for every payment; in force since 1 April 2026                     | SIM and device binding plus UPI PIN, both run by the licensed parties               | Read, para 3 and 6(a) | [RBI, 25 Sep 2025](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=12898&Mode=0)                                                                                        |
| One factor must be unique to that payment                                                        | Comes from the bank's SDK. Ask the sponsor bank how it is met                       | Read, para 6(b)       | Same                                                                                                                                                                            |
| Breaking one factor must not weaken the other                                                    | Never store or derive anything about the PIN                                        | Read, para 6(c)       | Same                                                                                                                                                                            |
| The issuer repays losses caused by not following these directions                                | Expect the sponsor bank to pass duties to us by contract                            | Read, para 9          | Same                                                                                                                                                                            |
| All payment data is stored only in India, including data held by vendors                         | Databases, backups, logs, crash reports, analytics, support and content networks    | Read, para 2          | [RBI, 6 Apr 2018](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11244&Mode=0)                                                                                         |
| Data processed abroad is deleted there within one business day or 24 hours, whichever is earlier | Simplest answer: process nothing abroad                                             | Excerpt               | [RBI FAQ](https://m.rbi.org.in/Scripts/FAQView.aspx?Id=130)                                                                                                                     |
| A UPI app joins through a sponsor bank and needs NPCI approval                                   | We cannot apply alone. The bank raises the request                                  | Excerpt               | [NPCI FAQ](https://www.npci.org.in/what-we-do/UPI/faqs) and circular                                                                                                            |
| The app must not store or use account balances                                                   | No saved balance, not even with its age shown                                       | Excerpt               | Circular                                                                                                                                                                        |
| 50 balance checks per app per day                                                                | Limit on the server and show a clear message                                        | Excerpt               | Circular                                                                                                                                                                        |
| Looking up a UPI ID is allowed only when the user means to pay                                   | No lookup while browsing or in bulk                                                 | Excerpt               | Circular                                                                                                                                                                        |
| Apps must limit repeated calls for the same payment                                              | The server decides when to ask, never the phone                                     | Excerpt               | Circular                                                                                                                                                                        |
| 25 linked-account lookups per day                                                                | Same as balance checks                                                              | Reported              | [Mondaq](https://www.mondaq.com/india/fin-tech/1664786/npci-guidelines-on-upi-and-api-usage)                                                                                    |
| Pending status: 3 checks, at least 90 seconds apart                                              | Same. Confirm how the bank's callbacks count                                        | Reported              | [Upstox](https://upstox.com/news/personal-finance/latest-updates/balance-checks-to-autopay-mandates-these-upi-transactions-will-face-restrictions-from-august-1/article-170413) |
| Person-to-person collect requests ended 1 October 2025                                           | Not built. Merchant collect was not part of that change; current rule not confirmed | Reported              | [Business Standard](https://www.business-standard.com/finance/personal-finance/upi-collect-requests-to-end-from-october-here-s-how-it-changes-payments-125081500767_1.html)     |
| Fingerprint or face approval up to ₹10,000 per payment                                           | Possible later feature through the bank's SDK                                       | Reported              | [Payments Digest](https://adityakulkarni.substack.com/p/july-sep-2026)                                                                                                          |
| New dispute rules from 25 November and 23 December 2026                                          | Design complaints with the sponsor bank                                             | Reported              | [Merchant guide](https://nextinera.com/blog/upi-dispute-rules-december-2026-merchants-chargeback-changes/)                                                                      |
| Apps above 5% of monthly volume need more than one bank                                          | Keep the bank behind one interface                                                  | Excerpt               | Circular                                                                                                                                                                        |
| No app above 30% of volume; deadline 31 December 2026, may move                                  | Not a concern at our size                                                           | Reported              | [BFSI](https://bfsi.eletsonline.com/npci-upi-market-share-cap-deadline/)                                                                                                        |
| Data protection duties apply from about 13 May 2027                                              | Consent, minimum data, export, deletion, breach plan                                | Reported              | [Bar and Bench](https://www.barandbench.com/law-firms/view-point/meity-notifies-final-digital-personal-data-protection-rules-2025)                                              |
| Google Play financial features declaration                                                       | Required before any Play release                                                    | Excerpt               | [Google](https://support.google.com/googleplay/android-developer/answer/13849271)                                                                                               |
| Apple expects financial apps from the legal entity providing the service                         | An organisation account, not a personal one                                         | Excerpt               | [Apple 5.1.1(ix)](https://developer.apple.com/app-store/review/guidelines/)                                                                                                     |

## Not confirmed yet

- Showing the payee's bank-verified name: we do this already, but have not seen the official wording.
- Daily limits. Reported as ₹1,00,000 for most people ([ClearTax](https://cleartax.in/s/upi-transaction-limit)), over a
  rolling 24 hours and about 20 payments at most banks ([Razorpay](https://razorpay.com/blog/upi-transaction-limit-per-day/)).
  Banks differ, and can set less. We enforce these figures until the sponsor bank confirms them. Checked 28 December 2026.
- Limits by category, autopay rules, and the lower limit after a new phone, SIM or registration.
- A one-hour delay on first payments above ₹10,000. RBI proposed it in April 2026
  ([Business Today](https://www.businesstoday.in/technology/news/story/rbi-suggests-cooling-off-period-for-upi-bank-transfers-what-it-means-for-you-525178-2026-04-10)).
  We found no final rule. RBI's [directions of 24 December 2026](https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=13808&Mode=0),
  whose full text we searched, do not contain it. Checked 28 December 2026.
- KYC and anti-money-laundering duties, and which fall on us rather than the bank.
- NPCI's rules for using the UPI name and logo. We use neither.
- Whether a fee is paid to apps under the merchant charge announced in September 2026. Its start was reportedly deferred.
- The number of status checks and any audit or net-worth requirement for a UPI app.

## Who has to answer

- **Lawyer:** company structure, contract with the sponsor bank, privacy policy and terms, data protection duties, trademark
  search in classes 9, 36 and 42 (including closeness to RuPay and M-Pesa).
  Also whether the Note design, which uses banknote colours and abstract engraving but no picture of a note, is clear of
  the rules on reproducing currency (not checked yet).
- **Sponsor bank:** NPCI application, certification, call limits, transaction limits, disputes, KYC duties, how the unique
  factor is met.
- **CERT-In empanelled auditor:** the data storage audit and the security audit the bank and NPCI ask for.
