# Step 8: Go live

Everything in Steps 1–7 works in the sandbox. Before you take real payments, go through this checklist.

## Switch from sandbox to production

- [ ] **Script URL:** change `https://www.sandbox.paypal.com/web-sdk/v6/core` to `https://www.paypal.com/web-sdk/v6/core` ([Step 1](./01-load-the-sdk-script.md)).
- [ ] **Credentials:** create a **Live** app in the PayPal developer dashboard, and use its client ID in your page, and its secret key on your server only ([Step 2](./02-create-the-sdk-instance.md)).
- [ ] **Server environment:** point your server's PayPal API calls at the live environment, not the sandbox.
- [ ] **Remove sandbox-only options:** delete `debug=true` from the script URL and `testBuyerCountry` from `createInstance()`.

## Protect the payment

- [ ] **The server decides the amount.** Your create-order endpoint calculates the total from your own catalog or cart. It never trusts a price sent from the browser.
- [ ] **The server captures the order.** The browser only passes the `orderId` to your capture endpoint ([Step 5](./05a-one-time-payment-session.md)).
- [ ] **No secrets in the page.** The secret key, access tokens for your server, and any other credentials stay on the server.
- [ ] **Serve the page over HTTPS.**

## Check the buyer experience

- [ ] **Eligibility:** buttons only show for eligible payment methods, and the page works when none are eligible ([Step 3](./03-find-eligible-methods.md), [Step 4](./04-render-eligible-buttons.md)).
- [ ] **Errors and cancellation:** `onError` and `onCancel` show the buyer a clear message, and a failed or canceled checkout can be retried ([Step 5](./05a-one-time-payment-session.md)).
- [ ] **`start()` is called straight from the click handler,** with no `await` before it ([Step 6](./06-connect-sessions-to-buttons.md)).

## Next

Return to the [guide overview](./README.md).
