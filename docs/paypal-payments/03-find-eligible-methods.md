# Step 3: Find eligible payment methods

Not every buyer can use every payment method. Call `findEligibleMethods()` on the SDK instance (Step 2) to find out which ones to offer.

```js
async function onPayPalWebSdkLoaded() {
  // Step 2: create the SDK instance
  const sdkInstance = await window.paypal.createInstance({
    clientId,
    components: ["paypal-payments"],
    pageType: "checkout",
  });

  const paymentMethods = await sdkInstance.findEligibleMethods({
    currencyCode: "USD",
  });
}
```

## Options

| Option         | Example              | Description                                                                                           |
| -------------- | -------------------- | ----------------------------------------------------------------------------------------------------- |
| `currencyCode` | `"USD"`              | Currency of the purchase                                                                              |
| `amount`       | `"10.00"`            | Purchase amount, as a string                                                                          |
| `paymentFlow`  | `"ONE_TIME_PAYMENT"` | One of `"ONE_TIME_PAYMENT"`, `"RECURRING_PAYMENT"`, `"VAULT_WITH_PAYMENT"`, `"VAULT_WITHOUT_PAYMENT"` |

All options are optional.

## Reading the result

The returned object has two methods:

| Method             | Returns                                                                                                                                                                                                             |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `isEligible(name)` | `true` if the payment method can be shown to this buyer. Names: `"paypal"`, `"paylater"`, `"credit"`                                                                                                                |
| `getDetails(name)` | Extra data for an eligible method. Pay Later returns `productCode` (`"PAYLATER"` or `"PAY_LATER_SHORT_TERM"`), `countryCode` and `canBeVaulted`; Credit returns `countryCode` (`"US"` or `"GB"`) and `canBeVaulted` |

```js
if (paymentMethods.isEligible("paypal")) {
  // render the PayPal button (Step 4)
}

if (paymentMethods.isEligible("paylater")) {
  const { productCode, countryCode } = paymentMethods.getDetails("paylater");
}

if (paymentMethods.isEligible("credit")) {
  const { countryCode } = paymentMethods.getDetails("credit");
}
```

## Advanced: hydrate with your own eligibility response

Instead of letting the SDK call the eligibility API, you can call it yourself (for example server-side, before the SDK loads) and pass the response to the SDK. See `client/components/paypalPayments/oneTimePayment/html/src/advanced/hydrateEligibleMethods` for an example.
