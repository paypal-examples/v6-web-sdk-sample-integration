# Step 6: Connect payment sessions to buttons

The last step is to start the session when the buyer clicks the button. Add a `click` listener to the button (Step 4) that calls `start()` on the session (Step 5).

## `start()`

```js
await session.start(presentationModeOptions, paymentSessionPromise);
```

| Argument                  | Description                                                                                                                                                     |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `presentationModeOptions` | How the checkout is presented to the buyer. Defaults to `{ presentationMode: "auto" }`                                                                          |
| `paymentSessionPromise`   | A promise that resolves to `{ orderId }` for a one-time payment or `{ vaultSetupToken }` for a save payment. Your server creates the order or vault setup token |

Invoke the function that creates the order or token **without `await`**, and pass the promise to `start()`. Awaiting it first can cause transient activation issues, because the browser needs `start()` to run directly from the click.

## One-time payment

```js
const paypalPaymentSession = sdkInstance.createPayPalOneTimePaymentSession(
  paymentSessionOptions,
);

const paypalButton = document.querySelector("#paypal-button");

paypalButton.addEventListener("click", async () => {
  try {
    // do not await: pass the promise to start()
    const createOrderPromise = createOrder(); // resolves to { orderId }
    await paypalPaymentSession.start(
      { presentationMode: "auto" },
      createOrderPromise,
    );
  } catch (error) {
    console.error(error);
  }
});
```

```js
async function createOrder() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-one-time-payment",
    { method: "POST", headers: { "Content-Type": "application/json" } },
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Order creation failed ${JSON.stringify(data)}`);
  }
  return { orderId: data.id };
}
```

Do the same for Pay Later and PayPal Credit, using their own session and button:

```js
const paylaterPaymentSession = sdkInstance.createPayLaterOneTimePaymentSession(
  paymentSessionOptions,
);

document
  .querySelector("#paylater-button")
  .addEventListener("click", async () => {
    const createOrderPromise = createOrder();
    await paylaterPaymentSession.start(
      { presentationMode: "auto" },
      createOrderPromise,
    );
  });
```

## Save payment

```js
const paypalPaymentSession = sdkInstance.createPayPalSavePaymentSession(
  paymentSessionOptions,
);

const paypalButton = document.querySelector("#paypal-button");
paypalButton.removeAttribute("hidden");

paypalButton.addEventListener("click", async () => {
  try {
    // do not await: pass the promise to start()
    const createVaultSetupTokenPromise = createVaultSetupToken(); // resolves to { vaultSetupToken }
    await paypalPaymentSession.start(
      { presentationMode: "auto" },
      createVaultSetupTokenPromise,
    );
  } catch (error) {
    console.error(error);
  }
});
```

```js
async function createVaultSetupToken() {
  const response = await fetch(
    "/paypal-api/vault/create-setup-token-for-paypal-save-payment",
    { method: "POST", headers: { "Content-Type": "application/json" } },
  );
  if (!response.ok) {
    throw new Error("Failed to create vault setup token");
  }
  const { id } = await response.json();
  return { vaultSetupToken: id };
}
```

## Presentation modes

| `presentationMode`  | Extra options                                               |
| ------------------- | ----------------------------------------------------------- |
| `"auto"` (default)  | `fullPageOverlay: { enabled }`                              |
| `"popup"`           | `fullPageOverlay: { enabled }`                              |
| `"modal"`           | none                                                        |
| `"payment-handler"` | none                                                        |
| `"redirect"`        | `fullPageOverlay: { enabled }`, `autoRedirect: { enabled }` |

`"auto"` picks a presentation mode for you. To try several modes in order, catch the error from `start()` and check `error.isRecoverable` before trying the next one:

```js
for (const presentationMode of ["payment-handler", "popup", "modal"]) {
  try {
    await paypalPaymentSession.start({ presentationMode }, createOrderPromise);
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
