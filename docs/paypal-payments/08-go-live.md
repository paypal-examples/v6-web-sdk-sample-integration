# Step 8: Go live

Everything in Steps 1–7 works in the sandbox. Before you take real payments, go through this checklist.

## Switch from sandbox to production

- [ ] **Script URL / environment:** change `https://www.sandbox.paypal.com/web-sdk/v6/core` to `https://www.paypal.com/web-sdk/v6/core` — or change `environment: "sandbox"` to `environment: "production"` if using `loadCoreSdkScript()` ([Step 1](./01-load-the-sdk-script.md)).
- [ ] **Live app:** create a **Live** app in the PayPal developer dashboard. Its secret key stays on your server only.
- [ ] **Browser authentication** ([Step 2](./02-create-the-sdk-instance.md)), for the flow you integrated:
  - **One-time payment:** use the Live app's client ID in your page.
  - **Save payment:** your server mints a fresh client token using the Live app's credentials and the live API environment, and your page passes it to `createInstance()`. A sandbox client token won't work in production.
- [ ] **Server environment:** point all of your server's PayPal API calls at the live environment, not the sandbox.
- [ ] **Remove sandbox-only options:** delete `debug=true` from the script URL (or `debug: true` from `loadCoreSdkScript()`) and `testBuyerCountry` from `createInstance()`.

## Protect the payment

- [ ] **One-time payment: the server decides the amount.** Your create-order endpoint calculates the total from your own catalog or cart. It never trusts a price sent from the browser.
- [ ] **One-time payment: the server captures the order.** The browser only passes the `orderId` to your capture endpoint ([Step 5](./05a-one-time-payment-session.md)).
- [ ] **One-time payment: the server checks the capture status.** Mark an order as paid only when the capture status is `COMPLETED`. Keep `PENDING` orders open until you confirm the outcome, for example through webhooks.
- [ ] **Save payment: the server saves the payment token.** Your server stores the payment token against the customer in your database and returns only a status to the browser. The payment token is never logged or sent to the page ([Step 5](./05b-save-payment-session.md)).
- [ ] **No secrets in the page.** The secret key, access tokens for your server, and any other credentials stay on the server.
- [ ] **Serve the page over HTTPS.**

## Check the buyer experience

- [ ] **Eligibility:** buttons only show for eligible payment methods, and the page works when none are eligible ([Step 3](./03-find-eligible-methods.md), [Step 4](./04-render-eligible-buttons.md)).
- [ ] **Errors and cancellation:** `onError` and `onCancel` show the buyer a clear message, and a failed or canceled checkout can be retried ([Step 5](./05a-one-time-payment-session.md)).
- [ ] **`start()` is called straight from the click handler,** with no `await` before it ([Step 6](./06-connect-sessions-to-buttons.md)).

## Next

Return to the [guide overview](./README.md).
