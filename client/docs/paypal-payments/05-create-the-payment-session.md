# Step 5: Create the payment session

A payment session connects a button to the checkout flow. Create the session from the SDK instance (Step 2), passing the callbacks that handle the outcome. Which session you create depends on the flow:

- **One-time payment**: the buyer pays for an order.
- **Save payment**: the buyer saves (vaults) their payment method for future use, without a purchase.

| Flow             | Payment method   | Method on `sdkInstance`                            |
| ---------------- | ---------------- | -------------------------------------------------- |
| One-time payment | PayPal           | `createPayPalOneTimePaymentSession(options)`       |
| One-time payment | PayPal Pay Later | `createPayLaterOneTimePaymentSession(options)`     |
| One-time payment | PayPal Credit    | `createPayPalCreditOneTimePaymentSession(options)` |
| Save payment     | PayPal           | `createPayPalSavePaymentSession(options)`          |
| Save payment     | PayPal Credit    | `createPayPalCreditSavePaymentSession(options)`    |

## One-time payment

### Session options

All three one-time methods accept the same options, so you can define them once and share them:

```js
const paymentSessionOptions = {
  async onApprove({ orderId, fundingSource }) {
    // the buyer approved the payment; capture the order on your server
    const orderData = await captureOrder({ orderId, fundingSource });
    console.log("Capture result", orderData);
  },
  onCancel(data) {
    // the buyer closed the checkout without approving
    console.log("onCancel", data);
  },
  onError(error) {
    console.log("onError", error);
  },
};
```

| Option             | Required | Description                                               |
| ------------------ | -------- | --------------------------------------------------------- |
| `onApprove(data)`  | Yes\*    | Async callback called when the buyer approves the payment |
| `onCancel(data)`   | No       | Called when the buyer cancels                             |
| `onError(error)`   | No       | Called when an error occurs                               |
| `orderId`          | No       | An order you already created, for eager order creation    |
| `commit`           | No       | Defaults to `true`; `false` shows Continue (see below)    |
| `testBuyerCountry` | No       | Country override for testing in sandbox                   |

\* `onApprove` is required for every presentation mode except `redirect`.

### The `commit` option

`commit` defaults to `true`. Set it to `true` if the buyer completes the transaction on the PayPal review page, or to `false` if the amount captured can change after the buyer returns to your site. It doesn't apply to subscriptions.

- `commit: true`: the PayPal Checkout flow shows a **Pay Now** button. The final amount doesn't change after the buyer returns from PayPal, so `onApprove` is where you capture the order.
- `commit: false`: the PayPal Checkout flow shows a **Continue** button. The final amount might change after the buyer returns, due to shipping, taxes, or other fees. Store the `orderId` from `onApprove`, show the buyer the final amount on a review page, and capture the order when they confirm.

```js
const paymentSessionOptions = {
  commit: false,
  async onApprove({ orderId }) {
    // keep the approved order; capture it when the buyer clicks "Submit Order"
    approvedOrderId = orderId;
  },
};
```

The saved payment methods sample uses `commit: false` this way: `onApprove` stores `data.orderId`, and the submit button captures it.

### Create a session for each eligible method

Find eligibility for a one-time payment (Step 3), then create the session inside the same checks as Step 4:

```js
const paymentMethods = await sdkInstance.findEligibleMethods({
  currencyCode: "USD",
});

if (paymentMethods.isEligible("paypal")) {
  const paypalPaymentSession = sdkInstance.createPayPalOneTimePaymentSession(
    paymentSessionOptions,
  );
}

if (paymentMethods.isEligible("paylater")) {
  const paylaterPaymentSession =
    sdkInstance.createPayLaterOneTimePaymentSession(paymentSessionOptions);
}

if (paymentMethods.isEligible("credit")) {
  const paypalCreditPaymentSession =
    sdkInstance.createPayPalCreditOneTimePaymentSession(paymentSessionOptions);
}
```

## Save payment

### Differences from a one-time payment

- Pass `paymentFlow: "VAULT_WITHOUT_PAYMENT"` to `findEligibleMethods()`.
- The save payment sample authenticates `createInstance()` with a `clientToken` instead of a `clientId` (see Step 2).
- `onApprove` receives `vaultSetupToken` instead of an `orderId`. You exchange it for a payment token on your server.

### Session options

```js
const paymentSessionOptions = {
  async onApprove({ vaultSetupToken, fundingSource }) {
    const paymentTokenResponse = await createPaymentToken({
      vaultSetupToken,
      fundingSource,
    });
  },
  onCancel(data) {
    console.log("onCancel", data);
  },
  onError(error) {
    console.log("onError", error);
  },
};
```

| Option             | Required | Description                                                       |
| ------------------ | -------- | ----------------------------------------------------------------- |
| `onApprove(data)`  | Yes\*    | Called when the buyer approves saving the payment method          |
| `onCancel(data)`   | No       | Called when the buyer cancels                                     |
| `onError(error)`   | No       | Called when an error occurs                                       |
| `vaultSetupToken`  | No       | A vault setup token you already created, for eager token creation |
| `testBuyerCountry` | No       | Country override for testing in sandbox                           |

\* `onApprove` is required for every presentation mode except `redirect`.

### Create the session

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
