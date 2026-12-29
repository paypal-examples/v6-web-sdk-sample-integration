# Step 5: Create a one-time payment session

A payment session connects a button to the checkout flow. For a one-time payment, the buyer pays for an order. Create the session from the SDK instance ([Step 2](./02-create-the-sdk-instance.md)), passing the callbacks that handle the outcome.

> **Note:** This page teaches a one-time payment with `intent: "CAPTURE"`, with the default `commit: true`, where your server captures the order in `onApprove` (the **Pay Now** flow).

| Payment method   | Method on `sdkInstance`                            |
| ---------------- | -------------------------------------------------- |
| PayPal           | `createPayPalOneTimePaymentSession(options)`       |
| PayPal Pay Later | `createPayLaterOneTimePaymentSession(options)`     |
| PayPal Credit    | `createPayPalCreditOneTimePaymentSession(options)` |

## Session options

All three one-time methods accept the same options, so you can define them once and share them:

```js
const paymentSessionOptions = {
  async createOrder() {
    // called when the buyer clicks the button
    const { id } = await createOrderRequest(); // your server creates the order
    return { orderId: id };
  },
  async onApprove({ orderId, fundingSource }) {
    // commit: true (default): the buyer approved the final amount, so capture on your server.
    // With commit: false, store the orderId and capture after the buyer confirms on your review page.
    // Your server should check the capture status (using Prefer: return=representation
    // on PayPal's Capture Order API) before marking the order as paid, and return the status.
    const { status } = await captureOrderRequest({ orderId, fundingSource });
    if (status === "COMPLETED") {
      console.log("Payment completed", orderId);
    } else {
      // For example PENDING: keep the order open until the outcome is confirmed
      console.log("Payment not completed yet", status);
    }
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
| `createOrder(data)`             | Yes\*    | Async callback that creates the order when the buyer clicks the button      |
| `onApprove(data)`               | Yes\*    | Async callback called when the buyer approves the payment (see below)       |
| `onCancel(data)`                | No       | Called when the buyer cancels                                               |
| `onError(error)`                | No       | Called when an error occurs                                                 |
| `onShippingAddressChange(data)` | No       | Called when the buyer selects or changes their shipping address (see below) |
| `onShippingOptionsChange(data)` | No       | Called when the buyer selects a different shipping option (see below)       |
| `commit`                        | No       | Defaults to `true`; `false` shows Continue (see below)                      |

\* `createOrder`: an `orderId` is required, but you can provide it in other ways than the `createOrder` callback. See [Advanced: other ways to create an order](#advanced-other-ways-to-create-an-order).

\* `onApprove`: required for every presentation mode except `redirect`.

## Callback data

Each callback receives an object. The fields below are the ones the samples use.

| Callback            | Receives                              | Fields                                                                                                                                   |
| ------------------- | ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `createOrder(data)` | `{ fundingSource }`                   | `fundingSource`: the payment method the buyer clicked, for example `"paypal"`, `"paylater"` or `"credit"`                                |
| `onApprove(data)`   | `{ orderId, payerId, fundingSource }` | `orderId`: the approved order to capture. `payerId` (optional): the buyer who approved it. `fundingSource`: the payment method they used |
| `onCancel(data)`    | `{ orderId }`                         | `orderId`: the order the buyer closed without approving. It can be missing                                                               |
| `onError(error)`    | `Error`                               | `error.message`: a description of what went wrong                                                                                        |

`createOrder` must return `{ orderId }`. The other callbacks don't return any data.

`onApprove` is async, and the SDK uses the promise it returns to know whether your work in it succeeded. With `commit: true`, that work is capturing the order: let the promise resolve when your server captured it, and throw an error if the capture fails so the promise rejects. A 2xx response can still contain a `PENDING` capture, so have your server call PayPal's Capture Order API with `Prefer: return=representation`, check the capture status (`purchase_units[0].payments.captures[0].status` in raw REST responses, or `purchaseUnits[0].payments.captures[0].status` with `@paypal/paypal-server-sdk`) before marking the order as paid, and return that status to the browser (see [Before you begin](./00-before-you-begin.md#one-time-payment)).

## The `createOrder` callback

`createOrder` is how you create the order. The SDK calls it when you call `start()` on the session ([Step 6](./06-connect-sessions-to-buttons.md)), which is when the buyer clicks the button. Your callback asks your server to create the order, and returns a promise that resolves to `{ orderId }`.

> **Important:** Your server must decide the items and the amount. Don't send a price from the browser to your create-order endpoint, because a buyer can change it. Always capture the order on your server, never in the browser. See [Before you begin](./00-before-you-begin.md).

## The `commit` option

`commit` defaults to `true`. Set it to `true` if the buyer completes the transaction on the PayPal review page, or to `false` if the amount captured can change after the buyer returns to your site. It is separate from the order's `intent`: `commit` controls the buyer's checkout experience, while `intent` controls whether your server captures or authorizes.

- `commit: true`: the PayPal Checkout flow shows a **Pay Now** button. The final amount doesn't change after the buyer returns from PayPal, so `onApprove` is where you capture the order.
- `commit: false`: the PayPal Checkout flow shows a **Continue** button. The final amount might change after the buyer returns, due to shipping, taxes, or other fees. Store the `orderId` from `onApprove`, show the buyer the final amount on your own review page, and capture the order when they confirm.

## Shipping callbacks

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

### `onShippingAddressChange(data)`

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

### `onShippingOptionsChange(data)`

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

## Create a session for each eligible method

> **Important:** Create each session once, when you set up its button, and call `start()` on every click ([Step 6](./06-connect-sessions-to-buttons.md)). Don't create a new session inside the click handler. If you do replace a session, call its `destroy()` method first.

Find eligibility for a one-time payment ([Step 3](./03-find-eligible-methods.md)), then create the session inside the same checks as Step 4:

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

## Advanced: other ways to create an order

`createOrder` is the recommended way to create an order. These are the three ways, all of which end with an `orderId` for the session. **Use exactly one of them, not several.**

| Way                      | When the order is created                         | Where you provide it                  |
| ------------------------ | ------------------------------------------------- | ------------------------------------- |
| `createOrder` callback   | When `start()` runs, on the buyer's click         | Session options (recommended)         |
| `orderId` session option | Before the buyer clicks, for example on page load | Session options                       |
| `paymentSessionPromise`  | On the buyer's click, in your own click handler   | Second argument to `start()` (Step 6) |

### 1. `createOrder` callback (recommended)

The SDK calls your callback from `start()`. This is the approach shown above.

### 2. Pass `orderId` in the session options

Create the order before the buyer clicks (for example on page load), and pass the ID when you create the session:

```js
const { id } = await createOrderRequest();

const paypalPaymentSession = sdkInstance.createPayPalOneTimePaymentSession({
  orderId: id,
  async onApprove({ orderId }) {
    await captureOrderRequest({ orderId });
  },
});
```

The trade-off is that the order is created whether or not the buyer clicks, and its amount is fixed when the session is created. Use it only if the order is already known when the page loads.

### 3. Pass a `paymentSessionPromise` to `start()`

Create the order yourself in the click handler and pass the promise, which resolves to `{ orderId }`, as the second argument to `start()`. Don't set a `createOrder` callback on the session.

```js
button.addEventListener("click", async () => {
  // do not await: pass the promise to start()
  const createOrderPromise = createOrderRequest().then(({ id }) => ({
    orderId: id,
  }));
  await paypalPaymentSession.start(
    { presentationMode: "auto" },
    createOrderPromise,
  );
});
```

Use it when you call `start()` more than once for the same checkout, such as retrying other presentation modes. A promise is created once, so only one order is created however many times `start()` runs. A `createOrder` callback would create a new order on each call. See [Step 6: `paymentSessionPromise`](./06-connect-sessions-to-buttons.md#advanced-paymentsessionpromise) for the retry loop.

## Next

Start each session when the buyer clicks its button in [Step 6: Connect payment sessions to buttons](./06-connect-sessions-to-buttons.md).
