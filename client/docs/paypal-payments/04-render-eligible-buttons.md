# Step 4: Render the eligible buttons

In Step 3 `findEligibleMethods()` told you which payment methods the buyer can use. Now render a button for each eligible method. Loading the core script (Step 1) registers the button web components, so add them to your markup like any other HTML element.

| Element                     | Payment method   | `isEligible()` name |
| --------------------------- | ---------------- | ------------------- |
| `<paypal-button>`           | PayPal           | `"paypal"`          |
| `<paypal-pay-later-button>` | PayPal Pay Later | `"paylater"`        |
| `<paypal-credit-button>`    | PayPal Credit    | `"credit"`          |

## Show buttons only when eligible

Render each button with the `hidden` attribute, then remove it only for the payment methods that are eligible:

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
  const sdkInstance = await window.paypal.createInstance({
    clientId,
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
}
```

The Pay Later and Credit sections below use the same `paymentMethods` variable.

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

```html
<paypal-button type="pay" class="paypal-white"></paypal-button>
```

## `<paypal-pay-later-button>` options

This button takes `productCode` and `countryCode`. Set them as properties or attributes. In a real integration, take them from `paymentMethods.getDetails("paylater")`:

```js
const paylaterButton = document.querySelector("#paylater-button");

const { productCode, countryCode } = paymentMethods.getDetails("paylater");

paylaterButton.productCode = productCode;
paylaterButton.countryCode = countryCode;
paylaterButton.removeAttribute("hidden");
```

| Option        | Required | Description       |
| ------------- | -------- | ----------------- |
| `productCode` | Yes      | Pay Later product |
| `countryCode` | Yes      | Buyer country     |

## `<paypal-credit-button>` options

This button takes `countryCode`. In a real integration, take it from `paymentMethods.getDetails("credit")`:

```js
const creditButton = document.querySelector("#paypal-credit-button");

const { countryCode } = paymentMethods.getDetails("credit");

creditButton.countryCode = countryCode;
creditButton.removeAttribute("hidden");
```

| Option        | Required | Description   |
| ------------- | -------- | ------------- |
| `countryCode` | Yes      | Buyer country |

## Styling with CSS

`<paypal-button>` can be styled with regular CSS and CSS variables.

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
paypal-button {
  display: block;
  width: 500px;
  margin-bottom: 12px;
}
```

| CSS variable                    | Element         | Effect        |
| ------------------------------- | --------------- | ------------- |
| `--paypal-button-border-radius` | `paypal-button` | Corner radius |
| `--paypal-button-padding`       | `paypal-button` | Inner padding |
