# Step 7: Put it all together (save payment)

This page combines Steps 1–6 for a save payment with PayPal.

Replace `<YOUR_PAYPAL_CLIENT_TOKEN>` with a client token from your server ([Step 2](./02-create-the-sdk-instance.md)), and point the `fetch` helpers at your own server endpoints, which create the vault setup token and exchange it for a payment token.

## HTML

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>PayPal save payment</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
  </head>
  <body>
    <!-- Step 4: the button starts hidden and is shown only when eligible -->
    <paypal-button id="paypal-button" hidden></paypal-button>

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
      clientToken: "<YOUR_PAYPAL_CLIENT_TOKEN>",
      components: ["paypal-payments"],
      pageType: "checkout",
    });

    // Step 3: find eligible payment methods for a save payment
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "USD",
      paymentFlow: "VAULT_WITHOUT_PAYMENT",
    });

    if (paymentMethods.isEligible("paypal")) {
      configurePayPalButton(sdkInstance);
    }
  } catch (error) {
    console.error(error);
  }
}

// Step 5: session options
const paymentSessionOptions = {
  async createVaultSetupToken() {
    const { id } = await createVaultSetupTokenRequest();
    return { vaultSetupToken: id };
  },
  async onApprove({ vaultSetupToken }) {
    // Your server stores the payment token and returns only a status
    const { status } = await createPaymentTokenRequest({ vaultSetupToken });
    console.log("Save payment status", status);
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
  const session = sdkInstance.createPayPalSavePaymentSession(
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

// Your server creates the vault setup token
async function createVaultSetupTokenRequest() {
  const response = await fetch(
    "/paypal-api/vault/create-setup-token-for-paypal-save-payment",
    { method: "POST", headers: { "Content-Type": "application/json" } },
  );
  if (!response.ok) {
    throw new Error("Failed to create vault setup token");
  }
  return response.json();
}

// Your server exchanges the vault setup token for a payment token, saves it
// against the signed-in customer in your database, and responds with a status
// only, for example { status: "SUCCESS" }. The payment token never reaches the browser.
async function createPaymentTokenRequest({ vaultSetupToken }) {
  const response = await fetch("/paypal-api/vault/payment-token/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vaultSetupToken }),
  });
  if (!response.ok) {
    throw new Error("Failed to create payment token");
  }
  return response.json();
}
```

## Full samples

For a complete working version with alerts and styling, see [`client/components/paypalPayments/savePayment/html/src`](../../client/components/paypalPayments/savePayment/html/src).

## Next

When the page works in the sandbox, review the production checklist in [Step 8: Go live](./08-go-live.md).
