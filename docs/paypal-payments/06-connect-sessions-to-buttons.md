# Step 6: Connect payment sessions to buttons

The last step is to start the session when the buyer clicks the button. Add a `click` listener to the button ([Step 4](./04-render-eligible-buttons.md)) that calls `start()` on the session ([Step 5](./05-create-the-payment-session.md)).

## `start()`

```js
document.querySelector("#paypal-button").addEventListener("click", async () => {
  try {
    // no options: uses the default presentation mode
    await paypalPaymentSession.start();
  } catch (error) {
    console.error(error);
  }
});
```

`start()` takes an optional argument:

```js
await session.start(presentationModeOptions);
```

| Argument                  | Description                                                                            |
| ------------------------- | -------------------------------------------------------------------------------------- |
| `presentationModeOptions` | How the checkout is presented to the buyer. Defaults to `{ presentationMode: "auto" }` |

Call `start()` directly from the click handler, with no `await` before it. Browsers only allow a popup to open shortly after a user action, such as a click. This is called transient activation. If you `await` something first, such as a request to your server, that window can expire before `start()` runs. The browser then treats the popup as unrequested and blocks it.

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

Each retry runs after an earlier `start()` has failed, so the browser may no longer treat it as directly from the click. This is the pattern the samples use, but a fallback mode can still be blocked.

## Other session methods

| Method      | Description                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `cancel()`  | Closes the popup window. Useful if you render your own full page overlay with the popup flow and need to control when the popup closes |
| `destroy()` | Tears down the payment session, removing its web components and event listeners                                                        |

## Next

See everything together in [Step 7: Put it all together](./07-put-it-all-together.md), or return to the [guide overview](./README.md).
