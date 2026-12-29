# Step 7: Put it all together (one-time payment)

This page combines Steps 1–6 for a one-time payment with PayPal, Pay Later and PayPal Credit. It uses `intent: "CAPTURE"` with `commit: true` (the **Pay Now** flow), so the order is captured as soon as the buyer approves it. Other configurations, such as delayed capture, aren't shown here.

Replace `<YOUR_PAYPAL_CLIENT_ID>` with your client ID, and point the `fetch` helpers at your own server endpoints, which create and capture the order.

## HTML

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>PayPal one-time payment</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
  </head>
  <body>
    <!-- Step 4: buttons start hidden and are shown only when eligible -->
    <paypal-button id="paypal-button" type="pay" hidden></paypal-button>
    <paypal-pay-later-button
      id="paylater-button"
      hidden
    ></paypal-pay-later-button>
    <paypal-credit-button
      id="paypal-credit-button"
      hidden
    ></paypal-credit-button>

    <script src="app.js"></script>

    <!-- Step 1: load the SDK script -->
    <script
      async
      src="https://www.sandbox.paypal.com/web-sdk/v6/core"
      onload="onPayPalWebSdkLoaded()"
    ></script>
  </body>
</html>
```

## JavaScript (`app.js`)

```js
async function onPayPalWebSdkLoaded() {
  try {
    // Step 2: create the SDK instance
    const sdkInstance = await window.paypal.createInstance({
      clientId: "<YOUR_PAYPAL_CLIENT_ID>",
      components: ["paypal-payments"],
      pageType: "checkout",
    });

    // Step 3: find eligible payment methods
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "USD",
    });

    // Steps 4-6: render, create a session for, and connect each eligible button
    if (paymentMethods.isEligible("paypal")) {
      configurePayPalButton(sdkInstance);
    }

    if (paymentMethods.isEligible("paylater")) {
      const details = paymentMethods.getDetails("paylater");
      configurePayLaterButton(sdkInstance, details);
    }

    if (paymentMethods.isEligible("credit")) {
      const details = paymentMethods.getDetails("credit");
      configurePayPalCreditButton(sdkInstance, details);
    }
  } catch (error) {
    console.error(error);
  }
}

// Step 5: session options, shared by every one-time payment session
const paymentSessionOptions = {
  async createOrder() {
    const { id } = await createOrderRequest();
    return { orderId: id };
  },
  async onApprove({ orderId }) {
    // Your server should check the capture status (using Prefer: return=representation
    // on PayPal's Capture Order API) before marking the order as paid, and return the status.
    // Note: the repo's sample server uses prefer: "return=minimal" and returns the
    // top-level order status directly.
    const { status } = await captureOrderRequest({ orderId });
    if (status === "COMPLETED") {
      console.log("Payment completed", orderId);
    } else {
      // For example PENDING: keep the order open until the outcome is confirmed
      console.log("Payment not completed yet", status);
    }
  },
  onCancel(data) {
    console.log("onCancel", data);
  },
  onError(error) {
    console.log("onError", error);
  },
};

function configurePayPalButton(sdkInstance) {
  // Step 5: create the session
  const session = sdkInstance.createPayPalOneTimePaymentSession(
    paymentSessionOptions,
  );

  // Step 4: show the button
  const button = document.querySelector("#paypal-button");
  button.removeAttribute("hidden");

  // Step 6: start the session on click
  button.addEventListener("click", async () => {
    try {
      await session.start();
    } catch (error) {
      console.error(error);
    }
  });
}

function configurePayLaterButton(sdkInstance, { productCode, countryCode }) {
  const session = sdkInstance.createPayLaterOneTimePaymentSession(
    paymentSessionOptions,
  );

  const button = document.querySelector("#paylater-button");
  button.productCode = productCode;
  button.countryCode = countryCode;
  button.removeAttribute("hidden");

  button.addEventListener("click", async () => {
    try {
      await session.start();
    } catch (error) {
      console.error(error);
    }
  });
}

function configurePayPalCreditButton(sdkInstance, { countryCode }) {
  const session = sdkInstance.createPayPalCreditOneTimePaymentSession(
    paymentSessionOptions,
  );

  const button = document.querySelector("#paypal-credit-button");
  button.countryCode = countryCode;
  button.removeAttribute("hidden");

  button.addEventListener("click", async () => {
    try {
      await session.start();
    } catch (error) {
      console.error(error);
    }
  });
}

// Your server creates the order
async function createOrderRequest() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-one-time-payment",
    { method: "POST", headers: { "Content-Type": "application/json" } },
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Order creation failed ${JSON.stringify(data)}`);
  }
  return data;
}

// Your server captures the order. Your server must also check the capture
// status before it marks the order as paid (see Step 8).
async function captureOrderRequest({ orderId }) {
  const response = await fetch(
    `/paypal-api/checkout/orders/${orderId}/capture`,
    { method: "POST", headers: { "Content-Type": "application/json" } },
  );
  const data = await response.json();
  if (!response.ok) {
    throw new Error(`Order capture failed ${JSON.stringify(data)}`);
  }
  return data;
}
```

## Full samples

For complete working versions with alerts and styling, see `client/components/paypalPayments/oneTimePayment/html/src/recommended`.
