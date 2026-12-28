# Step 5: Create a save payment session

A payment session connects a button to the checkout flow. For a save payment, the buyer saves (vaults) their payment method for future use, without a purchase. Create the session from the SDK instance ([Step 2](./02-create-the-sdk-instance.md)), passing the callbacks that handle the outcome.

| Payment method | Method on `sdkInstance`                         |
| -------------- | ----------------------------------------------- |
| PayPal         | `createPayPalSavePaymentSession(options)`       |
| PayPal Credit  | `createPayPalCreditSavePaymentSession(options)` |

## Differences from a one-time payment

- Pass `paymentFlow: "VAULT_WITHOUT_PAYMENT"` to `findEligibleMethods()`.
- The save payment sample authenticates `createInstance()` with a `clientToken` instead of a `clientId` (see Step 2).
- `onApprove` receives `vaultSetupToken` instead of an `orderId`. You exchange it for a payment token on your server.

## Session options

```js
const paymentSessionOptions = {
  async createVaultSetupToken() {
    // called when the buyer clicks the button
    const { id } = await createVaultSetupTokenRequest();
    return { vaultSetupToken: id };
  },
  async onApprove({ vaultSetupToken, fundingSource }) {
    // your server saves the payment token and returns only a status
    const { status } = await createPaymentTokenRequest({
      vaultSetupToken,
      fundingSource,
    });
    console.log("Save payment status", status);
  },
  onCancel(data) {
    console.log("onCancel", data);
  },
  onError(error) {
    console.log("onError", error);
  },
};
```

| Option                        | Required | Description                                                                         |
| ----------------------------- | -------- | ----------------------------------------------------------------------------------- |
| `createVaultSetupToken(data)` | Yes\*    | Async callback that creates the vault setup token and returns `{ vaultSetupToken }` |
| `onApprove(data)`             | Yes\*    | Called when the buyer approves saving the payment method                            |
| `onCancel(data)`              | No       | Called when the buyer cancels                                                       |
| `onError(error)`              | No       | Called when an error occurs                                                         |

\* `createVaultSetupToken`: a `vaultSetupToken` is required, but you can provide it in other ways than the `createVaultSetupToken` callback. See [Advanced](#advanced-other-ways-to-create-a-vault-setup-token).

\* `onApprove`: required for every presentation mode except `redirect`.

The SDK calls `createVaultSetupToken` from `start()` ([Step 6](./06-connect-sessions-to-buttons.md)), which is when the buyer clicks the button, to create the token.

## Callback data

Each callback receives an object. The fields below are the ones the samples use.

| Callback                      | Receives                             | Fields                                                                                                               |
| ----------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `createVaultSetupToken(data)` | `{ fundingSource }`                  | `fundingSource`: the payment method the buyer clicked, for example `"paypal"` or `"credit"`                          |
| `onApprove(data)`             | `{ vaultSetupToken, fundingSource }` | `vaultSetupToken`: the approved token to exchange on your server. `fundingSource`: the payment method the buyer used |
| `onCancel(data)`              | `{ vaultSetupToken }`                | `vaultSetupToken`: the token the buyer closed without approving. It can be missing                                   |
| `onError(error)`              | `Error`                              | `error.message`: a description of what went wrong                                                                    |

`createVaultSetupToken` must return `{ vaultSetupToken }`.

`onApprove` is async, and the SDK uses the promise it returns to know whether saving the payment method worked. Let the promise resolve when your server exchanged the token and saved it successfully. If the exchange fails, throw an error so the promise rejects.

> **Important:** Exchange the approved `vaultSetupToken` for a payment token on your server, save it against the customer in your database, and return only a status to the browser. Never send the payment token to the browser. See [Before you begin](./00-before-you-begin.md).

## Create the session

> **Important:** Create each session once, when you set up its button, and call `start()` on every click ([Step 6](./06-connect-sessions-to-buttons.md)). Don't create a new session inside the click handler.

```js
const paymentMethods = await sdkInstance.findEligibleMethods({
  currencyCode: "USD",
  paymentFlow: "VAULT_WITHOUT_PAYMENT",
});

if (paymentMethods.isEligible("paypal")) {
  const paypalPaymentSession = sdkInstance.createPayPalSavePaymentSession(
    paymentSessionOptions,
  );
}
```

`createPayPalCreditSavePaymentSession()` takes the same options.

## Advanced: other ways to create a vault setup token

`createVaultSetupToken` is the recommended way to create the vault setup token. These are the three ways, all of which end with a `vaultSetupToken` for the session. **Use exactly one of them, not several.**

| Way                              | When the token is created                         | Where you provide it                  |
| -------------------------------- | ------------------------------------------------- | ------------------------------------- |
| `createVaultSetupToken` callback | When `start()` runs, on the buyer's click         | Session options (recommended)         |
| `vaultSetupToken` session option | Before the buyer clicks, for example on page load | Session options                       |
| `paymentSessionPromise`          | On the buyer's click, in your own click handler   | Second argument to `start()` (Step 6) |

### 1. `createVaultSetupToken` callback (recommended)

The SDK calls your callback from `start()`. This is the approach shown above.

### 2. Pass `vaultSetupToken` in the session options

Create the token before the buyer clicks (for example on page load), and pass it when you create the session:

```js
const { id } = await createVaultSetupTokenRequest();

const paypalPaymentSession = sdkInstance.createPayPalSavePaymentSession({
  vaultSetupToken: id,
  async onApprove({ vaultSetupToken }) {
    await createPaymentTokenRequest({ vaultSetupToken });
  },
});
```

The trade-off is that the token is created whether or not the buyer clicks. Use it only if you already know what to save when the page loads.

### 3. Pass a `paymentSessionPromise` to `start()`

Create the token yourself in the click handler and pass the promise, which resolves to `{ vaultSetupToken }`, as the second argument to `start()`. Don't set a `createVaultSetupToken` callback on the session.

```js
button.addEventListener("click", async () => {
  // do not await: pass the promise to start()
  const createVaultSetupTokenPromise = createVaultSetupTokenRequest().then(
    ({ id }) => ({ vaultSetupToken: id }),
  );
  await paypalPaymentSession.start(
    { presentationMode: "auto" },
    createVaultSetupTokenPromise,
  );
});
```

Use it when you call `start()` more than once for the same checkout, such as retrying other presentation modes, so only one token is created. See [Step 6: `paymentSessionPromise`](./06-connect-sessions-to-buttons.md#advanced-paymentsessionpromise).

## Next

Start each session when the buyer clicks its button in [Step 6: Connect payment sessions to buttons](./06-connect-sessions-to-buttons.md).
