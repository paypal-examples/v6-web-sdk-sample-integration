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
  async createOrder() {
    // lazy order creation: called when the buyer clicks the button
    const { id } = await createOrderRequest();
    return { orderId: id };
  },
  async onApprove({ orderId, fundingSource }) {
    // the buyer approved the payment; capture the order on your server
    const orderData = await captureOrderRequest({ orderId, fundingSource });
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

| Option                          | Required | Description                                                                 |
| ------------------------------- | -------- | --------------------------------------------------------------------------- |
| `createOrder(data)`             | No       | Async callback that creates the order on button click                       |
| `onApprove(data)`               | Yes\*    | Async callback called when the buyer approves the payment                   |
| `onCancel(data)`                | No       | Called when the buyer cancels                                               |
| `onError(error)`                | No       | Called when an error occurs                                                 |
| `onShippingAddressChange(data)` | No       | Called when the buyer selects or changes their shipping address (see below) |
| `onShippingOptionsChange(data)` | No       | Called when the buyer selects a different shipping option (see below)       |
| `orderId`                       | No       | An order you already created, for eager order creation                      |
| `commit`                        | No       | Defaults to `true`; `false` shows Continue (see below)                      |

\* `onApprove` is required for every presentation mode except `redirect`.

### The `createOrder` callback

`createOrder` is the recommended way to create the order lazily, when the buyer clicks the button. The SDK calls it from `start()` (Step 6) and handles the browser's transient activation requirements for you. It returns a promise that resolves to `{ orderId }`.

Use it instead of the `orderId` option (eager creation). If you pass `orderId`, you don't need `createOrder`.

### The `commit` option

`commit` defaults to `true`. Set it to `true` if the buyer completes the transaction on the PayPal review page, or to `false` if the amount captured can change after the buyer returns to your site.

- `commit: true`: the PayPal Checkout flow shows a **Pay Now** button. The final amount doesn't change after the buyer returns from PayPal, so `onApprove` is where you capture the order.
- `commit: false`: the PayPal Checkout flow shows a **Continue** button. The final amount might change after the buyer returns, due to shipping, taxes, or other fees. Store the `orderId` from `onApprove`, show the buyer the final amount on your own review page, and capture the order when they confirm.

### Shipping callbacks

Pass `onShippingAddressChange` and `onShippingOptionsChange` to react to the buyer's shipping choices while the PayPal Checkout is open. A typical merchant uses them to:

1. Validate the selection, such as rejecting a country you don't ship to.
2. Recalculate shipping, tax, and the order total.
3. Update the order with the [Orders API patch endpoint](https://developer.paypal.com/docs/api/orders/v2/#orders_patch) so the amount the buyer sees matches what you'll capture.

```js
const paymentSessionOptions = {
  async onShippingAddressChange({ orderId, shippingAddress, errors }) {
    // throwing rejects the address and shows the message to the buyer
    if (shippingAddress.countryCode !== "US") {
      throw new Error(errors.COUNTRY_ERROR);
    }

    // merchant defined function for calling their own server
    await updateOrderForShippingAddress({ orderId, shippingAddress });
  },
  async onShippingOptionsChange({ orderId, selectedShippingOption, errors }) {
    if (selectedShippingOption.id === "SHIP_UNV") {
      throw new Error(errors.METHOD_UNAVAILABLE);
    }

    // merchant defined function for calling their own server
    await updateOrderForShippingOptions({ orderId, selectedShippingOption });
  },
};
```

#### `onShippingAddressChange(data)`

| Field                         | Type     | Description                                    |
| ----------------------------- | -------- | ---------------------------------------------- |
| `orderId`                     | `string` | The order being checked out                    |
| `shippingAddress.countryCode` | `string` | Country code of the selected address           |
| `shippingAddress.city`        | `string` | City (optional)                                |
| `shippingAddress.state`       | `string` | State or province (optional)                   |
| `shippingAddress.postalCode`  | `string` | Postal code (optional)                         |
| `errors`                      | `object` | Error messages to throw, keyed by code (below) |

| Error code      | Throw it when                                 |
| --------------- | --------------------------------------------- |
| `ADDRESS_ERROR` | The address is invalid or can't be shipped to |
| `COUNTRY_ERROR` | You don't ship to the selected country        |
| `STATE_ERROR`   | You don't ship to the selected state          |
| `ZIP_ERROR`     | You don't ship to the selected postal code    |

#### `onShippingOptionsChange(data)`

| Field                             | Type      | Description                                    |
| --------------------------------- | --------- | ---------------------------------------------- |
| `orderId`                         | `string`  | The order being checked out                    |
| `selectedShippingOption.id`       | `string`  | ID of the option the buyer selected            |
| `selectedShippingOption.label`    | `string`  | Display label                                  |
| `selectedShippingOption.type`     | `string`  | Option type, such as `SHIPPING` or `PICKUP`    |
| `selectedShippingOption.selected` | `boolean` | Whether the option is selected                 |
| `selectedShippingOption.amount`   | `object`  | `{ currencyCode, value }` cost of the option   |
| `errors`                          | `object`  | Error messages to throw, keyed by code (below) |

| Error code           | Throw it when                                |
| -------------------- | -------------------------------------------- |
| `METHOD_UNAVAILABLE` | The selected shipping method isn't available |
| `STORE_UNAVAILABLE`  | The selected pickup store isn't available    |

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
  async createVaultSetupTokenRequest() {
    // lazy token creation: called when the buyer clicks the button
    const { id } = await createVaultSetupTokenRequest();
    return { vaultSetupToken: id };
  },
  async onApprove({ vaultSetupToken, fundingSource }) {
    const paymentTokenResponse = await createPaymentTokenRequest({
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

| Option                           | Required | Description                                                                         |
| -------------------------------- | -------- | ----------------------------------------------------------------------------------- |
| `createVaultSetupTokenRequest()` | No       | Async callback that creates the vault setup token and returns `{ vaultSetupToken }` |
| `onApprove(data)`                | Yes\*    | Called when the buyer approves saving the payment method                            |
| `onCancel(data)`                 | No       | Called when the buyer cancels                                                       |
| `onError(error)`                 | No       | Called when an error occurs                                                         |
| `vaultSetupToken`                | No       | A vault setup token you already created, for eager token creation                   |

`createVaultSetupToken` works like `createOrder` for a one-time payment: the SDK calls it from `start()` (Step 6) to create the token lazily. Use it instead of the `vaultSetupToken` option.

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
