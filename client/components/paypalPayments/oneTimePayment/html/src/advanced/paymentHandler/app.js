/**
Initializes the PayPal Web SDK and sets up the PayPal button. This function is
invoked by the SDK script tag's "onload" event.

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

    configurePayPalButton(sdkInstance);
  } catch (error) {
    console.error(error);
  }
}

/**
Creates a PayPal one-time payment session and shows the PayPal button. When
the buyer clicks it, the session is started with each presentation mode in
turn until one succeeds.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {Promise<void>}
*/
async function configurePayPalButton(sdkInstance) {
  /**
  Callbacks for the PayPal one-time payment session. The session is started
  with a presentation mode, so these callbacks are shared by every mode.

  @type {object}
  */
  const paymentSessionOptions = {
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

  const paypalPaymentSession = sdkInstance.createPayPalOneTimePaymentSession(
    paymentSessionOptions,
  );

  const paypalButton = document.querySelector("#paypal-button");
  paypalButton.removeAttribute("hidden");

  paypalButton.addEventListener("click", async () => {
    // get the promise reference by invoking createOrder()
    // do not await this async function since it can cause transient activation issues
    // create it once, outside the loop, so only one order is created
    // even though start() may be called multiple times
    const createOrderPromise = createOrder();
    const presentationModesToTry = ["payment-handler", "popup", "modal"];

    for (const presentationMode of presentationModesToTry) {
      try {
        await paypalPaymentSession.start(
          { presentationMode },
          createOrderPromise,
        );
        // exit early when start() successfully resolves
        break;
      } catch (error) {
        console.log(
          `Error with presentation mode "${presentationMode}":`,
          error,
        );

        // try another presentationMode for a recoverable error
        if (error.isRecoverable) {
          continue;
        }
        throw error;
      }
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
Asks the merchant server to create the order. It is started on click, before
`session.start()`, so the popup and payment handler flows can reuse the
promise.

@async
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createOrder() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-one-time-payment",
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
