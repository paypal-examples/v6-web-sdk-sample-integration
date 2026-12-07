# Step 2: Create the SDK instance

Once the core script has loaded (Step 1), call `createInstance()` to get an SDK instance. Every other SDK call in this guide (eligibility, payment sessions) is made on that instance.

```js
async function onPayPalWebSdkLoaded() {
  const sdkInstance = await window.paypal.createInstance({
    clientId: "<YOUR_PAYPAL_CLIENT_ID>",
    components: ["paypal-payments"],
    pageType: "checkout",
  });
}
```

If you loaded the script with `data-namespace` (Step 1), call `window[namespace].createInstance()` instead.

## Options

Authentication: pass **either** `clientId` **or** `clientToken` (not both).

| Option             | Type     | Required                          | Description                                                                                                                                                   |
| ------------------ | -------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `clientId`         | `string` | One of `clientId` / `clientToken` | Your browser-safe client ID                                                                                                                                   |
| `clientToken`      | `string` | One of `clientId` / `clientToken` | A client token, as an alternative to `clientId`                                                                                                               |
| `components`       | array    | Yes                               | The SDK components to load, such as `["paypal-payments"]`                                                                                                     |
| `pageType`         | `string` | No                                | The type of page the SDK is on: `"cart"`, `"checkout"`, `"home"`, `"mini-cart"`, `"product-details"`, `"product-listing"`, `"search-results"`                 |
| `locale`           | `string` | No                                | Locale, for example `"en-US"`. Defaults to the user's preferred language from `window.navigator.languages`. Pass a value to use a single locale for all users |
| `clientMetadataId` | `string` | No                                | Client metadata ID                                                                                                                                            |
| `testBuyerCountry` | `string` | No                                | Country override for testing in sandbox                                                                                                                       |

### Partner options

These options are only used for partner integrations.

| Option                 | Type                 | Required | Description                      |
| ---------------------- | -------------------- | -------- | -------------------------------- |
| `merchantId`           | `string \| string[]` | No       | Merchant ID(s)                   |
| `partnerAttributionId` | `string`             | No       | Partner attribution ID (BN code) |

### Supported `components` values

| Component                          | Description                         |
| ---------------------------------- | ----------------------------------- |
| `paypal-payments`                  | PayPal, Pay Later and PayPal Credit |
| `paypal-guest-payments`            | PayPal guest payments               |
| `paypal-messages`                  | PayPal messages                     |
| `paypal-subscriptions`             | PayPal subscriptions                |
| `venmo-payments`                   | Venmo                               |
| `paypal-legacy-billing-agreements` | PayPal legacy billing agreements    |
| `card-fields`                      | Card fields                         |
| `applepay-payments`                | Apple Pay                           |
| `googlepay-payments`               | Google Pay                          |

There are also about 50 different local payment methods that are supported.

`createInstance()` is async, so `await` it before using the instance.
