# Step 6: Connect payment sessions to buttons

The last step is to start the session when the buyer clicks the button. Add a `click` listener to the button ([Step 4](./04-render-eligible-buttons.md)) that calls `start()` on the session ([Step 5](./05-create-the-payment-session.md)).

## `start()`

```js
document.querySelector("#paypal-button").addEventListener("click", async () => {
  try {
    await paypalPaymentSession.start();
  } catch (error) {
    console.error(error);
  }
});
```

Both arguments to `start()` are optional:

```js
await session.start(presentationModeOptions, paymentSessionPromise);
```

| Argument                  | Required | Description                                                                                                                                                                                                                                                              |
| ------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `presentationModeOptions` | No       | How the checkout is presented to the buyer. Defaults to `{ presentationMode: "auto" }`. See [Presentation modes](#presentation-modes)                                                                                                                                    |
| `paymentSessionPromise`   | No       | Advanced. A promise that resolves to `{ orderId }` for a one-time payment or `{ vaultSetupToken }` for a save payment. Use it instead of the `createOrder` or `createVaultSetupToken` callback. See [Advanced: `paymentSessionPromise`](#advanced-paymentsessionpromise) |

> **Important:** Call `start()` directly from the click handler, with no `await` before it.

Browsers only allow a popup to open shortly after a user action, such as a click. This is called transient activation. If you `await` something first, such as a request to your server, that window can expire before `start()` runs. The browser then treats the popup as unrequested and blocks it.

## Pay Later, PayPal Credit, and save payment

The same pattern works for every session type. Create the session with the options from [Step 5](./05-create-the-payment-session.md), then call `start()` from the click handler of the matching button:

```js
const paypalPaymentSession = sdkInstance.createPayPalOneTimePaymentSession(
  paymentSessionOptions,
);
```

| Button        | Session method                              |
| ------------- | ------------------------------------------- |
| PayPal        | `createPayPalOneTimePaymentSession()`       |
| Pay Later     | `createPayLaterOneTimePaymentSession()`     |
| PayPal Credit | `createPayPalCreditOneTimePaymentSession()` |
| Save PayPal   | `createPayPalSavePaymentSession()`          |

## Presentation modes

| `presentationMode`  | Description                                                                                       | Extra options                                               |
| ------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `"auto"` (default)  | SDK chooses the presentation mode                                                                 | `fullPageOverlay: { enabled }`                              |
| `"popup"`           | Launch the traditional popup experience                                                           | `fullPageOverlay: { enabled }`                              |
| `"modal"`           | Create an iframe on the page that acts as a modal to checkout                                     | none                                                        |
| `"payment-handler"` | A better popup, built on new browser standards (the W3C Payment Handler and Payment Request APIs) | none                                                        |
| `"redirect"`        | Use the redirect URLs provided to the Orders API for a full page redirect                         | `fullPageOverlay: { enabled }`, `autoRedirect: { enabled }` |

## Advanced: `paymentSessionPromise`

Most integrations don't need this. Use the `createOrder` callback ([Step 5](./05a-one-time-payment-session.md#advanced-other-ways-to-create-an-order)) unless you need to create the order yourself and control when that happens.

When you pass a `paymentSessionPromise`, the SDK uses it instead of a `createOrder` (or `createVaultSetupToken`) callback, so don't set both. The checkout opens while the promise is pending, and the SDK waits for it to resolve before continuing.

Start the request **without `await`** and pass the promise to `start()`. Awaiting it first can cause transient activation issues, as described above.

```js
document.querySelector("#paypal-button").addEventListener("click", async () => {
  // do not await: pass the promise to start()
  // create it once, outside the loop, so only one order is created
  const createOrderPromise = createOrder(); // resolves to { orderId }
  const presentationModesToTry = ["payment-handler", "popup", "modal"];

  for (const presentationMode of presentationModesToTry) {
    try {
      await paypalPaymentSession.start(
        { presentationMode },
        createOrderPromise,
      );
      break;
    } catch (error) {
      // try the next presentation mode if the error is recoverable
      if (error.isRecoverable) {
        continue;
      }
      console.error(error);
      break;
    }
  }
});
```

For a save payment, pass a promise that resolves to `{ vaultSetupToken }` instead. See [the Payment Handler sample](../../client/components/paypalPayments/oneTimePayment/html/src/advanced/paymentHandler/app.js) for a full example.

## Other session methods

| Method      | Description                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `cancel()`  | Closes the popup window. Useful if you render your own full page overlay with the popup flow and need to control when the popup closes |
| `destroy()` | Tears down the payment session, removing its web components and event listeners                                                        |

## Next

See everything together in [Step 7: Put it all together](./07-put-it-all-together.md), or return to the [guide overview](./README.md).
