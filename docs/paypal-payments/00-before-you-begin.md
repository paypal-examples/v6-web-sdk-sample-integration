# Before you begin

This guide covers the browser side of the integration. The browser never creates or captures payments on its own, so you also need a server that talks to the PayPal REST APIs. Set up both before Step 1.

## What you need

- A [PayPal developer account](https://developer.paypal.com) and a **Sandbox** app. From the app's **API credentials**, note the **Client ID** and **Secret key**.
- A server that holds the secret key and exposes the endpoints for your flow, listed below. The sample server in `server/node` is a working reference.

> **Important:** The secret key must stay on your server. The client ID is public, like a user name, so it is safe to put in your page. A client token is also safe to send to the browser.

## Which payment flow this guide teaches

The one-time payment path teaches the **Pay Now** flow: the order is created with `intent: "CAPTURE"` on your server, and the SDK session uses `commit: true` (the default). The buyer approves, and your server captures the payment right away.

The Orders API supports other configurations, such as `intent: "AUTHORIZE"` to hold funds and capture later, or `commit: false` to add a review step on your site. This guide's examples don't walk through them. The `commit` option is explained in [Step 5](./05a-one-time-payment-session.md#the-commit-option). See the [Orders API](https://developer.paypal.com/docs/api/orders/v2/) reference.

## The server endpoints the browser calls

Which endpoints you need depends on the flow you're integrating. The samples in this repo call the routes below on the sample server. Your server can use any paths, as long as it returns the same data.

- [**One-time payment**](#one-time-payment): the buyer pays for an order. This guide shows the `CAPTURE` ("Pay Now") flow.
- [**Save payment**](#save-payment): the buyer saves (vaults) their payment method for future use, without a purchase.

### One-time payment

The one-time payment sample uses your client ID in the page, so it needs only two endpoints. See [Step 5: one-time payment](./05a-one-time-payment-session.md).

| Purpose          | Request                                                              | What the SDK uses from the response                                                    |
| ---------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Create an order  | `POST /paypal-api/checkout/orders/create-order-for-one-time-payment` | The order id only. Your `createOrder` callback returns it to the SDK as `{ orderId }`. |
| Capture an order | `POST /paypal-api/checkout/orders/:orderId/capture`                  | Nothing. See below for how `onApprove` learns whether the capture succeeded.           |

- **Create an order:** decide the items and the amount **on the server**, call the Orders API with `intent: "CAPTURE"`, and return the order id. Never accept a price from the browser.
- **Capture an order:** call the capture API with the `orderId` the browser sends back from `onApprove`. Capture on the server only. The SDK doesn't need any data back.

The SDK only needs to know whether the capture worked, and your `onApprove` callback tells it by how the returned promise settles. If the capture request succeeds, let the promise resolve. If it fails, throw an error so the promise rejects.

> **Important:** A successful (2xx) capture response doesn't always mean the payment is complete. The capture can come back `PENDING`. Check the capture status on your server, mark the order as paid only when it is `COMPLETED`, and keep a `PENDING` order open until PayPal confirms the outcome, for example with the `PAYMENT.CAPTURE.COMPLETED` or `PAYMENT.CAPTURE.DENIED` [webhook](https://developer.paypal.com/api/rest/webhooks/).

### Save payment

The save payment sample authenticates with a client token instead of a client ID (see [Step 2](./02-create-the-sdk-instance.md)), so it needs three endpoints. See [Step 5: save payment](./05b-save-payment-session.md).

| Purpose                         | Request                                                                  | What the SDK uses from the response                                                                       |
| ------------------------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Get a client token              | `GET /paypal-api/auth/browser-safe-client-token`                         | The token, passed to `createInstance()` as `clientToken`. The sample returns it as `{ accessToken }`.     |
| Create a vault setup token      | `POST /paypal-api/vault/create-setup-token-for-paypal-save-payment`      | The vault setup token id only. Your `createVaultSetupToken` callback returns it as `{ vaultSetupToken }`. |
| Exchange it for a payment token | `POST /paypal-api/vault/payment-token/create` with `{ vaultSetupToken }` | Nothing. See below for how `onApprove` learns whether the exchange succeeded.                             |

- **Get a client token:** generate a browser-safe client token on the server and return it.
- **Create a vault setup token:** call the Vault API on the server and return the setup token id.
- **Exchange it for a payment token:** call the Vault API with the approved `vaultSetupToken` the browser sends back from `onApprove`. Save the payment token against the customer in your database, and return only a status (for example `{ status: "SUCCESS" }`). Never send the payment token to the browser. The SDK doesn't need any data back.

As with capture, `onApprove` tells the SDK whether the exchange worked by how its promise settles: resolve on success, throw on failure.

## Next

Start with [Step 1: Load the PayPal JS SDK script](./01-load-the-sdk-script.md).
