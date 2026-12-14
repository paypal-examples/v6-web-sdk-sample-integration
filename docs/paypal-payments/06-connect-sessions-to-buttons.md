# Step 6: Connect payment sessions to buttons

The last step is to start the session when the buyer clicks the button. Add a `click` listener to the button (Step 4) that calls `start()` on the session (Step 5).

## `start()`

```js
await session.start(presentationModeOptions);
```

| Argument                  | Description                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------- |
| `presentationModeOptions` | How the checkout is presented to the buyer. Defaults to `{ presentationMode: "auto" }` |

Call `start()` directly from the click handler, with no `await` before it. The browser needs `start()` to run directly from the click, and the SDK calls your `createOrder` or `createVaultSetupToken` callback (Step 5) from inside `start()`.

### Order creation strategies

There are two order creation strategies: eager and lazy.

- **Eager order creation**: you create the order (or vault setup token) before the buyer clicks, and pass `orderId` (or `vaultSetupToken`) in the session options (Step 5).
- **Lazy order creation**: your server creates the order (or vault setup token) when the buyer clicks. Define the `createOrder` callback (or `createVaultSetupToken` for a save payment) in the session options (Step 5). The checkout opens while your callback is still pending, and the SDK waits for it to resolve before continuing.

The examples below use lazy order creation.

## One-time payment

Define `createOrder` in the session options (Step 5). The SDK calls it when you call `start()`:

```js
const paymentSessionOptions = {
  async createOrder() {
    const { id } = await createOrderRequest(); // your server creates the order
    return { orderId: id };
  },
  async onApprove({ orderId }) {
    await captureOrderRequest({ orderId });
  },
};

const paypalPaymentSession = sdkInstance.createPayPalOneTimePaymentSession(
  paymentSessionOptions,
);

document.querySelector("#paypal-button").addEventListener("click", async () => {
  try {
    await paypalPaymentSession.start();
  } catch (error) {
    console.error(error);
  }
});
```

```js
async function createOrderRequest() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-one-time-payment",
    { method: "POST", headers: { "Content-Type": "application/json" } },
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Order creation failed ${JSON.stringify(data)}`);
  }
  return data;
}
```

Pay Later and PayPal Credit work the same way: pass the same `paymentSessionOptions` to `createPayLaterOneTimePaymentSession()` or `createPayPalCreditOneTimePaymentSession()`, and call `start()` from the click handler of their own button.

## Save payment

Define `createVaultSetupToken` in the session options (Step 5). The SDK calls it when you call `start()`:

```js
const paymentSessionOptions = {
  async createVaultSetupTokenRequest() {
    const { id } = await createVaultSetupTokenRequest(); // your server creates the token
    return { vaultSetupToken: id };
  },
  async onApprove({ vaultSetupToken, fundingSource }) {
    await createPaymentTokenRequest({ vaultSetupToken, fundingSource });
  },
};

const paypalPaymentSession = sdkInstance.createPayPalSavePaymentSession(
  paymentSessionOptions,
);

const paypalButton = document.querySelector("#paypal-button");
paypalButton.removeAttribute("hidden");

paypalButton.addEventListener("click", async () => {
  try {
    await paypalPaymentSession.start();
  } catch (error) {
    console.error(error);
  }
});
```

```js
async function createVaultSetupTokenRequest() {
  const response = await fetch(
    "/paypal-api/vault/create-setup-token-for-paypal-save-payment",
    { method: "POST", headers: { "Content-Type": "application/json" } },
  );
  if (!response.ok) {
    throw new Error("Failed to create vault setup token");
  }
  return response.json();
}
```

## Presentation modes

| `presentationMode`  | Description                                                                                       | Extra options                                               |
| ------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `"auto"` (default)  | SDK chooses the presentation mode                                                                 | `fullPageOverlay: { enabled }`                              |
| `"popup"`           | Launch the traditional popup experience                                                           | `fullPageOverlay: { enabled }`                              |
| `"modal"`           | Create an iframe on the page that acts as a modal to checkout                                     | none                                                        |
| `"payment-handler"` | A better popup, built on new browser standards (the W3C Payment Handler and Payment Request APIs) | none                                                        |
| `"redirect"`        | Use the redirect URLs provided to the Orders API for a full page redirect                         | `fullPageOverlay: { enabled }`, `autoRedirect: { enabled }` |

To try several modes in order, catch the error from `start()` and check `error.isRecoverable` before trying the next one:

```js
for (const presentationMode of ["payment-handler", "popup", "modal"]) {
  try {
    await paypalPaymentSession.start({ presentationMode });
    break; // start() resolved
  } catch (error) {
    if (error.isRecoverable) {
      continue; // try the next mode
    }
    throw error;
  }
}
```

## Other session methods

| Method      | Description                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `cancel()`  | Closes the popup window. Useful if you render your own full page overlay with the popup flow and need to control when the popup closes |
| `destroy()` | Tears down the payment session, removing its web components and event listeners                                                        |
