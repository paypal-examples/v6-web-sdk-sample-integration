/**
Initializes the PayPal Web SDK. If the buyer is returning from a direct app
switch, resumes the payment. Otherwise, sets up the PayPal button. Called
when the SDK script loads.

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
Callbacks for the PayPal one-time payment session.

@type {{ onApprove: (data: { orderId: string }) => Promise<void>, onCancel: (data: { orderId?: string }) => void, onError: (error: Error) => void }}
*/
const paymentSessionOptions = {
  /**
  Called by the SDK when the buyer approves the payment. Captures the order
  on the merchant server and shows the result.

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
  Called by the SDK when the buyer closes the checkout without approving the
  payment.

  @function onCancel
  @param {{ orderId?: string }} data - Details of the cancelled checkout.
  @returns {void}
  */
  onCancel(data) {
    renderAlert({ type: "warning", message: "onCancel() callback called" });
    console.log("onCancel", data);
  },
  /**
  Called by the SDK when an error occurs during checkout.

  @function onError
  @param {Error} error - The error reported by the SDK.
  @returns {void}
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
Shows the PayPal button. On click, starts the payment session with direct
app switch first, then falls back to popup and modal for recoverable errors.

@async
@param {object} paypalPaymentSession - The session returned by `sdkInstance.createPayPalOneTimePaymentSession()`.
@returns {Promise<void>}
*/
async function configurePayPalButton(paypalPaymentSession) {
  const paypalButton = document.querySelector("#paypal-button");
  paypalButton.removeAttribute("hidden");

  paypalButton.addEventListener("click", async () => {
    // get the promise reference by invoking createRedirectOrder()
    // do not await this async function since it can cause transient activation issues
    // create it once, outside the loop, so only one order is created
    // even though start() may be called multiple times
    const createRedirectOrderPromise = createRedirectOrder();
    const presentationModesToTry = ["direct-app-switch", "popup", "modal"];

    for (const presentationMode of presentationModesToTry) {
      try {
        await paypalPaymentSession.start(
          { presentationMode },
          createRedirectOrderPromise,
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
Asks the merchant server to create a PayPal order for the redirect flow.
Called on button click, and the resulting promise is passed to `start()`.

@async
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
@param {{ orderId: string }} params - The id of the order to capture.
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
Shows a message in the page's `<alert-component>`, if the page has one.

@param {{ type: "success" | "info" | "warning" | "danger", message: string }} params - The alert type and message.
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
