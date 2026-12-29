# Step 3: Find eligible payment methods

Not every merchant and buyer is eligible for every payment method. For example, Pay Later isn't available to all merchants or all buyers, so you must check eligibility before you show a payment button. Call `findEligibleMethods()` on the SDK instance ([Step 2](./02-create-the-sdk-instance.md)) to find out which methods to offer. It's async, so `await` it.

```js
async function onPayPalWebSdkLoaded() {
  try {
    // Step 2: create the SDK instance
    const sdkInstance = await window.paypal.createInstance({
      clientId: "<YOUR_PAYPAL_CLIENT_ID>",
      components: ["paypal-payments"],
      pageType: "checkout",
    });

    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "USD",
    });

    // verify the eligibility call was successful
    // by logging if paypal is eligible
    console.log(paymentMethods.isEligible("paypal"));
  } catch (error) {
    console.error(error);
  }
}
```

## Options

| Option         | Required | Example              | Description                                                                                                                             |
| -------------- | -------- | -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `currencyCode` | No       | `"USD"`              | Currency of the purchase. Defaults to `"USD"`                                                                                           |
| `amount`       | No       | `"10.00"`            | Purchase amount, as a string                                                                                                            |
| `paymentFlow`  | No       | `"ONE_TIME_PAYMENT"` | One of `"ONE_TIME_PAYMENT"`, `"RECURRING_PAYMENT"`, `"VAULT_WITH_PAYMENT"`, `"VAULT_WITHOUT_PAYMENT"`. Defaults to `"ONE_TIME_PAYMENT"` |

Pass `currencyCode` and `amount` so the result reflects your purchase. Set `paymentFlow` to match the payment session you create in [Step 5](./05-create-the-payment-session.md). For example, the save payment sample (see [Step 5: save payment](./05b-save-payment-session.md)) uses `"VAULT_WITHOUT_PAYMENT"`.

## Reading the result

The returned object has two methods:

| Method             | Returns                                                                                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `isEligible(name)` | `true` if the payment method can be shown to this buyer. Names: `"paypal"`, `"paylater"`, `"credit"`                                                                                                                |
| `getDetails(name)` | Extra data for an eligible method. Pay Later returns `productCode` (`"PAYLATER"` or `"PAY_LATER_SHORT_TERM"`), `countryCode` and `canBeVaulted`; Credit returns `countryCode` (`"US"` or `"GB"`) and `canBeVaulted` |

Use `isEligible()` to decide which buttons to render. For methods that need extra data, such as Pay Later and PayPal Credit, call `getDetails()`.

```js
if (paymentMethods.isEligible("paypal")) {
  // render the PayPal button (Step 4)
}

if (paymentMethods.isEligible("paylater")) {
  const { productCode, countryCode } = paymentMethods.getDetails("paylater");
  // render the Pay Later button (Step 4)
}

if (paymentMethods.isEligible("credit")) {
  const { countryCode } = paymentMethods.getDetails("credit");
  // render the PayPal Credit button (Step 4)
}
```

If a method isn't eligible, don't render its button. Methods are checked independently, so a buyer can be eligible for `"paypal"` and not for `"paylater"`.

The names in this step (`"paypal"`, `"paylater"`, `"credit"`) belong to the `paypal-payments` component. Other components, such as Venmo or Apple Pay, have their own methods.

## Advanced: hydrate with your own eligibility response

Instead of letting the SDK call the eligibility API, you can call it yourself and pass the response to the SDK. For example, you can make the call server-side or before the SDK loads, so the result is ready earlier.

Call `hydrateEligibleMethods()` on the SDK instance in place of `findEligibleMethods()`. It returns the same object, with `isEligible()` and `getDetails()`:

```js
const paymentMethods = await sdkInstance.hydrateEligibleMethods(
  customEligibilityResponse,
);
```

See [`client/components/paypalPayments/oneTimePayment/html/src/advanced/hydrateEligibleMethods`](../../client/components/paypalPayments/oneTimePayment/html/src/advanced/hydrateEligibleMethods) for a full example.

## Next

Render a button for each eligible method in [Step 4: Render the eligible buttons](./04-render-eligible-buttons.md).
