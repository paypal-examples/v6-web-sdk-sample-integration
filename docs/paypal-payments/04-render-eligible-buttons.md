# Step 4: Render the eligible buttons

In Step 3 `findEligibleMethods()` told you which payment methods the buyer can use. Now render a button for each eligible method.

This step teaches you how to render and style the buttons. Clicking one does nothing yet. You connect each button to a payment session in [Step 6](./06-connect-sessions-to-buttons.md).

| Element                     | Payment method   | `isEligible()` name |
| --------------------------- | ---------------- | ------------------- |
| `<paypal-button>`           | PayPal           | `"paypal"`          |
| `<paypal-pay-later-button>` | PayPal Pay Later | `"paylater"`        |
| `<paypal-credit-button>`    | PayPal Credit    | `"credit"`          |

## Show buttons only when eligible

Render each button with the `hidden` attribute, then remove it only for the payment methods that are eligible. Starting hidden means the buyer never sees a button for a method they can't use, and no button flashes on the page before the eligibility result arrives.

```html
<div class="buttons-container">
  <paypal-button id="paypal-button" type="pay" hidden></paypal-button>

  <paypal-pay-later-button
    id="paylater-button"
    hidden
  ></paypal-pay-later-button>

  <paypal-credit-button id="paypal-credit-button" hidden></paypal-credit-button>
</div>
```

```js
async function onPayPalWebSdkLoaded() {
  try {
    const sdkInstance = await window.paypal.createInstance({
      clientId: "<YOUR_PAYPAL_CLIENT_ID>",
      components: ["paypal-payments"],
      pageType: "checkout",
    });

    // Step 3: ask the SDK which payment methods this buyer can use
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "USD",
    });

    if (paymentMethods.isEligible("paypal")) {
      document.querySelector("#paypal-button").removeAttribute("hidden");
    }

    if (paymentMethods.isEligible("paylater")) {
      const paylaterButton = document.querySelector("#paylater-button");
      const { productCode, countryCode } =
        paymentMethods.getDetails("paylater");

      paylaterButton.productCode = productCode;
      paylaterButton.countryCode = countryCode;
      paylaterButton.removeAttribute("hidden");
    }

    if (paymentMethods.isEligible("credit")) {
      const creditButton = document.querySelector("#paypal-credit-button");
      const { countryCode } = paymentMethods.getDetails("credit");

      creditButton.countryCode = countryCode;
      creditButton.removeAttribute("hidden");
    }
  } catch (error) {
    console.error(error);
  }
}
```

## `<paypal-button>` options

### Color

Set one of these CSS classes on the element:

| Class          | Notes   |
| -------------- | ------- |
| `paypal-gold`  | Default |
| `paypal-black` |         |
| `paypal-white` |         |
| `paypal-blue`  |         |

### Label

Set the `type` attribute to change the button label:

| `type` value |
| ------------ |
| `buynow`     |
| `checkout`   |
| `donate`     |
| `pay`        |
| `subscribe`  |

Here's an example showing how to use this `type` attribute and the color classes.

```html
<paypal-button type="pay" class="paypal-gold"></paypal-button>
<paypal-button type="checkout" class="paypal-black"></paypal-button>
<paypal-button type="donate" class="paypal-white"></paypal-button>
<paypal-button type="subscribe" class="paypal-blue"></paypal-button>
```

## `<paypal-pay-later-button>` options

This button takes `productCode` and `countryCode`. Set them as properties or attributes, using the values from `paymentMethods.getDetails("paylater")` ([Step 3](./03-find-eligible-methods.md)). The snippet above does this. Don't hardcode them.

| Option        | Required | Description                                                                     |
| ------------- | -------- | ------------------------------------------------------------------------------- |
| `productCode` | Yes      | Pay Later product from `getDetails()`: `"PAYLATER"` or `"PAY_LATER_SHORT_TERM"` |
| `countryCode` | Yes      | Buyer country from `getDetails()`                                               |

## `<paypal-credit-button>` options

This button takes `countryCode`. Set it from `paymentMethods.getDetails("credit")` ([Step 3](./03-find-eligible-methods.md)), as in the snippet above.

| Option        | Required | Description                                         |
| ------------- | -------- | --------------------------------------------------- |
| `countryCode` | Yes      | Buyer country from `getDetails()`: `"US"` or `"GB"` |

## Styling with CSS

All three button elements (`<paypal-button>`, `<paypal-pay-later-button>`, and `<paypal-credit-button>`) can be styled with regular CSS and the CSS variables below.

### Border radius

Use `--paypal-button-border-radius`:

```css
paypal-button {
  --paypal-button-border-radius: 55px; /* use 0 for square corners */
}
```

### Padding

Use `--paypal-button-padding`. The label font size adjusts automatically to the available space.

```css
paypal-button {
  --paypal-button-padding: 0; /* example alternative: 4px */
}
```

### Width and height

Size the button with ordinary CSS. The elements work with `display: inline-block` or `display: block`.

```css
paypal-button:not([hidden]) {
  display: block;
  width: 100%;
  max-width: 500px;
  margin-bottom: 12px;
}
```

## Next

Create a payment session for each button in [Step 5: Create the payment session](./05-create-the-payment-session.md), which has a one-time payment guide and a save payment guide.
