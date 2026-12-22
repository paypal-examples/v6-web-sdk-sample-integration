/**
Initializes the PayPal Web SDK. If the buyer is returning from a PayPal
redirect, the payment is resumed. Otherwise, the PayPal button is set up.
This function is invoked by the SDK script tag's "onload" event.

```html
<script
  async
  src="https://www.sandbox.paypal.com/web-sdk/v6/core"
  onload="onPayPalWebSdkLoaded()">
</script>
```

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      components: ["paypal-payments"],
      pageType: "checkout",
    });
    const paypalPaymentSession = sdkInstance.createPayPalOneTimePaymentSession(
      paymentSessionOptions,
    );

    if (paypalPaymentSession.hasReturned()) {
      await paypalPaymentSession.resume();
    } else {
      configurePayPalButton(paypalPaymentSession);
    }
  } catch (error) {
    console.error(error);
  }
}

/**
Callbacks for the PayPal one-time payment session. The `createOrder` callback
creates a redirect order.

@type {object}
*/
const paymentSessionOptions = {
  createOrder: createRedirectOrder,
  /**
  Called when the buyer approves the payment. Captures the order on the
  merchant server.

  @async
  @function onApprove
  @param {{ orderId: string }} data - The approved order.
  @returns {Promise<void>}
  */
  async onApprove(data) {
    console.log("onApprove", data);
    const orderData = await captureOrder({
      orderId: data.orderId,
    });
    renderAlert({
      type: "success",
      message: `Order successfully captured! ${JSON.stringify(data)}`,
    });
    console.log("Capture result", orderData);
  },
  /**
  Called when the buyer closes the checkout without approving the payment.

  @function onCancel
  @param {{ orderId?: string }} data - The order id, if the SDK provides one.
  */
  onCancel(data) {
    renderAlert({ type: "warning", message: "onCancel() callback called" });
    console.log("onCancel", data);
  },
  /**
  Called when the SDK or one of the other callbacks hits an error.

  @function onError
  @param {Error} error - The error that was thrown.
  */
  onError(error) {
    renderAlert({
      type: "danger",
      message: `onError() callback called: ${error}`,
    });
    console.log("onError", error);
  },
};

/**
Shows the PayPal button. When the buyer clicks it, the session is started in
the redirect presentation mode, and the browser is sent to the PayPal
`redirectURL`.

@async
@param {object} paypalPaymentSession - The PayPal one-time payment session.
@returns {Promise<void>}
*/
async function configurePayPalButton(paypalPaymentSession) {
  const enableAutoRedirect = document.querySelector("#enable-auto-redirect");
  const paypalButton = document.querySelector("#paypal-button");
  paypalButton.removeAttribute("hidden");

  paypalButton.addEventListener("click", async () => {
    try {
      const { redirectURL } = await paypalPaymentSession.start({
        presentationMode: "redirect",
        autoRedirect: {
          enabled: enableAutoRedirect.checked,
        },
      });
      if (redirectURL) {
        console.log(`redirectURL: ${redirectURL}`);
        location.assign(redirectURL);
      }
    } catch (error) {
      console.error(error);
    }
  });
}

/**
Fetches the browser-safe client id from the merchant server.

@async
@returns {Promise<string>} The client id used to create the SDK instance.
@throws {Error} If the request fails.
*/
async function getBrowserSafeClientId() {
  const response = await fetch("/paypal-api/auth/browser-safe-client-id", {
    headers: {
      "Content-Type": "application/json",
    },
  });
  if (!response.ok) {
    throw new Error("Failed to fetch client id");
  }
  const { clientId } = await response.json();

  return clientId;
}

/**
Called by the SDK when the buyer clicks the button. Asks the merchant server
to create a PayPal order that redirects the buyer back to this page.

@async
@function createRedirectOrder
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createRedirectOrder() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-paypal-one-time-payment-with-redirect",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    },
  );
  if (!response.ok) {
    throw new Error("Failed to create order");
  }
  const { id } = await response.json();
  renderAlert({ type: "info", message: `Order successfully created: ${id}` });

  return { orderId: id };
}

/**
Asks the merchant server to capture an approved order.

@async
@param {{ orderId: string }} params
@returns {Promise<object>} The capture result.
@throws {Error} If the order could not be captured.
*/
async function captureOrder({ orderId }) {
  const response = await fetch(
    `/paypal-api/checkout/orders/${orderId}/capture`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    },
  );
  if (!response.ok) {
    throw new Error("Failed to capture order");
  }
  const data = await response.json();
  return data;
}

/**
Shows a message in the page's `<alert-component>`. Setting `type` also
re-shows the alert if the buyer previously dismissed it.

@param {{ type: "success" | "info" | "warning" | "danger", message: string }} params
@returns {void}
*/
function renderAlert({ type, message }) {
  const alertComponentElement = document.querySelector("alert-component");
  if (!alertComponentElement) {
    return;
  }

  alertComponentElement.setAttribute("type", type);
  alertComponentElement.textContent = message;
}
