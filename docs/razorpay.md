# Testing with Razorpay's sandbox

RazorpayX test mode can stand in for the bank behind Rupeza's server. Payments go through Razorpay's real API with a
made-up balance, and you choose how each one ends. Checked against Razorpay's documentation on 2 January 2027.

## What it tests, and what it doesn't

| Tested for real                                         | Not tested                                                    |
| ------------------------------------------------------- | ------------------------------------------------------------- |
| Sending over the internet, lost answers and retries     | Linking a bank account or checking a balance                  |
| One payment never becoming two                          | The UPI PIN screen                                            |
| Paid, failed, came back and still checking              | Looking up the payee's name at their bank                     |
| Signed messages from the other side, repeats and forged | NPCI's rules, certification or limits                         |
| Daily matching with a statement we didn't write         | Approval to be a UPI app, which still needs a bank and Juspay |

A payout sends a **business's own money**. It can never be how one person pays another in Rupeza, so this stays a test
tool. Live keys are refused when the server starts.

Razorpay's other test tool, the payment gateway with `success@razorpay` and `failure@razorpay`, tests a shop collecting
money. Rupeza doesn't do that, so it isn't used here.

## Set up

1. [Sign up for RazorpayX](https://x.razorpay.com/auth/signup). Razorpay asks for KYC documents to activate live
   payouts. Its documentation lists none for test mode, though
   sign-up may ask for a GSTIN.
2. Click the profile icon and switch to **test mode**. Stay in it.
3. Click **Add test balance** and enter any amount. It isn't real money.
4. Open **My Account & Settings → Developer Controls → Generate Key** and download the key.
5. Copy the **Customer Identifier** from **My Account & Settings → Banking**.
6. Copy `apps/server/.env.example` to `apps/server/.env` and fill in `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and
   `RAZORPAY_ACCOUNT_NUMBER`. Git ignores this file. Never paste the secret in a chat or an issue.

## Send a test payment

```bash
npm run sandbox -- 30
```

This sends ₹30 to a made-up tea stall through the whole server. Then open **Payouts** on the RazorpayX
dashboard, click the payment, choose **Change Status**, pick **Processed** or **Reversed** and click **Update**. The command shows what Rupeza makes of it.

| On Razorpay                 | In Rupeza                      |
| --------------------------- | ------------------------------ |
| `processing` or `queued`    | Checking with your bank        |
| `processed`                 | Paid                           |
| `reversed`                  | The money came back            |
| `failed` or `cancelled`     | Not paid                       |
| No answer, or a new state   | Checking, never failed         |
| More than your test balance | Not paid: insufficient balance |

## Pay from the iPhone app

On a Mac, `bash start.sh` does the first two steps: it asks for your test key once, starts the server and opens Xcode.
By hand:

1. In `apps/server/.env`, set `RUPEZA_MODE=sandbox` and a `WEBHOOK_SECRET`. `openssl rand -hex 32` makes one.
2. Run `npm run server` and leave it running.
3. In the app, sign in, open **You** and turn on **Use Razorpay's sandbox** under **Test bench**. In the iPhone simulator,
   leave the Mac's name as `localhost`.
4. Pay someone. It says "Checking with your bank" until you change its status on Razorpay's dashboard. Then tap to check
   again. The server also asks by itself every 15 seconds.

On a real iPhone, type your Mac's local hostname, which ends in `.local` and is under **System Settings → General →
Sharing**. Both must be on the same Wi-Fi, and the server needs `HOST=0.0.0.0` in `.env`. Anyone on that Wi-Fi can then
reach it and send test payments, so do this at home and not on public Wi-Fi.

The app accepts only `localhost` and `.local` names, and refuses a server that isn't in sandbox mode. Accounts, balances
and names stay made up. The sandbox has its own history, apart from the simulator's. To test a payment that comes back,
choose **Reversed** while it is still processing: one that was already paid and then comes back is only noticed through a
webhook.

## Webhooks

To get Razorpay's messages, the server needs a public HTTPS address. Add `https://<address>/v1/webhooks/razorpay` under
webhooks in test mode, with the secret from `RAZORPAY_WEBHOOK_SECRET`, and choose the `payout.*` events. Without one, the
server asks Razorpay every 15 seconds or so for over an hour, and then flags the payment for a person.

Test mode doesn't look names up at a real bank. `success@razorpay` answers "Razorpay Customer", and Rupeza's own made-up
IDs come back as invalid, though payouts to them still work. Names in Rupeza therefore stay made up.

Daily matching waits while any payout from that day is still open on the dashboard.

## Sources

[Test mode](https://razorpay.com/docs/x/dashboard/test-mode) ·
[Payouts to a UPI ID](https://razorpay.com/docs/api/x/payouts/create/vpa) ·
[Idempotency](https://razorpay.com/docs/api/x/payout-idempotency/make-request) ·
[States](https://razorpay.com/docs/x/payouts/states-life-cycle) ·
[Webhooks](https://razorpay.com/docs/webhooks/validate-test) ·
[Transactions](https://razorpay.com/docs/api/x/transactions/fetch-all) ·
[API keys](https://razorpay.com/docs/x/dashboard/api-keys)
