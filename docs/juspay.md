# Juspay UPI TPAP: how Rupeza maps to it

Taken from Juspay's public [React Native documentation](https://docs.juspay.io/upi-tpap-sdk/react-native/overview/integration-checklist),
read on 26 December 2026. Nothing here has run against the SDK: that needs credentials. Several code samples on the site
did not load, in the web pages or in the plain-text versions (add `.md` to a page's address), so check call signatures
with Juspay. Some pages are two to three years old.

## How the SDK works

- The package is `hyper-sdk-react`, plus a separate secure component for sandbox and for production.
- The app calls `initiate` once per session, then `process` for each operation. Every request has a UUID `requestId`,
  the service `in.juspay.hyperapi`, and a payload with an `action`.
- Results arrive as events. `process_result` carries the answer to an action.
- Android back presses and permission results must be passed on to the SDK.

## Bridge to SDK actions

| `TpapBridge`                                | Documented action                                                                          |
| ------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `isDeviceBound`, `listAccounts`, `listVpas` | `upiGetSessionToken`: status `NOPERMISSION`, `FRESH`, `BOUND` or `LINKED`                  |
| `bindDevice`                                | `upiCheckPermission`, `upiGetPermission`, `upiGetSimDetails`, then `upiBindActivateDevice` |
| `unbindDevice`                              | `upiDeregister`                                                                            |
| `listBanks`                                 | `upiGetBankList`                                                                           |
| `discoverAccounts`                          | `upiGetAccounts`                                                                           |
| `linkAccount`, `createVpa`                  | `upiVpaAvailability`, then `upiLinkAccounts`                                               |
| `setDefaultAccount`                         | `upiMakePrimary`                                                                           |
| `unlinkAccount`, `removeVpa`                | `upiDeleteAccount`, `upiDeleteVpa`                                                         |
| `resolvePayee`                              | `upiValidVpa`                                                                              |
| `collectAuthorization`                      | `upiSendMoney`                                                                             |
| `checkBalance`                              | `upiCheckBalance`                                                                          |
| `raiseIssue`                                | `upiComplaintRaise`                                                                        |

`listFrequentPayees` and `setPrimaryVpa` had no direct match in the pages read. Payees can come from Rupeza's own ledger.

## Server side

- **Signing.** Payloads are signed with RSA-SHA256 and a 2048-bit key, sent as base64. Juspay holds the public key. The
  private key stays on the server and never reaches the app. A `clientAuthToken` is the alternative.
- **Payment ID.** `upiRequestId` is 35 alphanumeric characters: a three-letter prefix NPCI assigns to the handle, then
  32 characters. The server should create and store it with the payment, before the app opens the PIN screen.
- **Amount.** A string with two decimals. `toUpiAmount` already produces it from paise.
- **Status.** `GET /upi/inapp/transactions/status`, server to server, by `upi_request_id`, `issuing_psp` and
  `transaction_type` (`MERCHANT_CUSTOMER_DEBITED_VIA_PAY` for sending money). This is where `PspGateway` plugs in.
- **Webhooks.** `MERCHANT_CUSTOMER_DEBITED_VIA_PAY` reports outgoing money. The pages read do not say how to verify the
  sender, so ask Juspay. Until then, use a webhook only to trigger a status check, as the backend does now.

| Gateway code  | Juspay's meaning                 | Rupeza status                            |
| ------------- | -------------------------------- | ---------------------------------------- |
| `00`          | Success                          | `SUCCESS`                                |
| `01`          | Pending                          | `PENDING`                                |
| `RB`          | Deemed                           | `PENDING`                                |
| `96`          | Listed as both deemed and failed | `PENDING` until a later check settles it |
| `ZA`          | Declined                         | `DECLINED`                               |
| `Z9`          | Insufficient funds               | `FAILED`                                 |
| Anything else | Failed                           | `FAILED`                                 |

### Order of a live payment

1. `POST /v1/payments` creates it. Nothing has been sent.
2. `POST /v1/payments/:id/begin` marks it `AWAITING_PIN`. The app may open the PIN screen only after this succeeds.
3. The SDK collects the PIN and sends the payment.
4. `POST /v1/payments/:id/refresh` asks the bank. A webhook does the same if the app never comes back.

## Things that will affect the product

- **iOS 17 or later** for new users, with Apple's UPI Device Validation entitlement and NPCI whitelisting. Start early.
- **Real devices only.** The SDK does not run in a simulator.
- **Two UPI IDs per person** at most.
- **₹5,000 limits** are listed for a first transaction and for the last 24 hours, plus ₹1 lakh per payment to a person.
- **More screens are needed:** SIM choice, permissions, and setting or resetting the UPI PIN (`upiSetMpin`).
- **Juspay's QA team must test the final build** before release.

## Getting sandbox access

There is no public sign-up in the pages read. The app must send values only Juspay can issue, including the bank the
merchant was onboarded with, so the sandbox starts with a conversation, not with code.

| Value                                 | Used for                                                       | Where it lives                    |
| ------------------------------------- | -------------------------------------------------------------- | --------------------------------- |
| Merchant ID and client ID             | Every SDK and API call; the client ID is also a build property | App build settings                |
| `issuingPsp`, for example `YES_BIZ`   | The bank Rupeza is onboarded with                              | App build settings                |
| Merchant key ID and our 2048-bit key  | Signing. Juspay gets the public half only                      | Private key on the server, always |
| `upiRequestId` prefix                 | Payment IDs                                                    | Server                            |
| Install snippets for SDK and security | Gradle and CocoaPods set-up that the site fails to show        | App build                         |

Questions to send Juspay:

1. Can we have UPI TPAP SDK sandbox credentials before a sponsor bank agreement or NPCI approval? If not, what must be in
   place first, and which sponsor banks do you work with?
2. Which `hyper-sdk-react` and secure component versions should a React Native 0.88 app use on Android and iOS?
3. Can you send the install, initiate and process code samples? The React Native pages answer “Failed to fetch snippet”.
4. How are webhooks authenticated, and is there a sandbox webhook simulator?
5. Which test bank accounts, SIMs and phone numbers does the sandbox accept, and does it use real SMS binding?
6. When someone cancels on the PIN screen, what does the status API answer, and how soon is it final? We show the payment
   as pending until then.
7. Do status checks made in reply to your webhooks count towards NPCI's limits?
8. Which daily limits apply to payments, balance checks and account searches, after a new phone or SIM, and by category?
   Does the SDK or the bank enforce them, and which error says a limit was reached?
9. Are we told about money people receive, with the sender's UPI ID and amount, and how soon? Bill splitting needs it.
10. Does each payment carry the merchant category code, so spending can be sorted by kind of shop?
11. What do the sandbox, integration support, QA and production cost, and how long does each usually take?
