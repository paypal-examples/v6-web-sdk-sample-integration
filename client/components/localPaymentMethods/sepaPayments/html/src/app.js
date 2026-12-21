/**
Initializes the PayPal Web SDK for SEPA and sets up the SEPA payment session.
This function is invoked by the SDK script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      testBuyerCountry: "DE", // Germany for SEPA testing
      components: ["sepa-payments"],
    });

    configureSepaPayment(sdkInstance);
  } catch (error) {
    renderAlert({
      type: "danger",
      message: "Failed to initialize the PayPal Web SDK",
    });
    console.error("Error initializing PayPal SDK:", error);
  }
}

/**
Creates the SEPA one-time payment session with its callbacks and wires up the
SEPA button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureSepaPayment(sdkInstance) {
  try {
    /**
    Called by the SDK when the buyer approves the payment. Captures the order on
    the merchant server and shows a success message.

    @async
    @function onApprove
    @param {{ orderId: string, payerId?: string }} data - The approved order.
    @returns {Promise<void>}
    */
    async function onApprove(data) {
      console.log("Payment approved:", data);

      try {
        const result = await captureOrder(data.orderId);
        console.log("Capture successful:", result);
        renderAlert({
          type: "success",
          message: `Payment successful! Order ID: ${data.orderId}. Check console for details.`,
        });
      } catch (error) {
        console.error("Capture failed:", error);
        renderAlert({
          type: "danger",
          message: "Payment approved but capture failed.",
        });
      }
    }

    /**
    Called by the SDK when the buyer closes the checkout without approving the
    payment.

    @function onCancel
    @param {{ orderId?: string }} data - The cancelled order, if any.
    @returns {void}
    */
    function onCancel(data) {
      console.log("Payment cancelled:", data);
      renderAlert({
        type: "warning",
        message: "Payment was cancelled. You can try again.",
      });
    }

    /**
    Called by the SDK when the session or one of the other callbacks hits an
    error. Shows an error message to the buyer.

    @function onError
    @param {Error} error - The error that occurred.
    @returns {void}
    */
    function onError(error) {
      console.error("Payment error:", error);
      renderAlert({
        type: "danger",
        message:
          "An error occurred during payment. Please try again or contact support.",
      });
    }

    // Create SEPA checkout session
    const sepaCheckout = sdkInstance.createSepaOneTimePaymentSession({
      createOrder,
      onApprove,
      onCancel,
      onError,
    });

    // Setup button click handler
    configureButtonHandler(sepaCheckout);
  } catch (error) {
    renderAlert({
      type: "danger",
      message: "Failed to set up SEPA Payment Session",
    });
    console.error("Error setting up SEPA payment:", error);
  }
}

/**
Shows the SEPA button. When clicked, validates the payment session and starts
the payment flow.

@param {object} sepaCheckout - The SEPA payment session.
@returns {void}
*/
function configureButtonHandler(sepaCheckout) {
  const sepaButton = document.querySelector("#sepa-button");
  sepaButton.removeAttribute("hidden");

  sepaButton.addEventListener("click", async () => {
    try {
      console.log("Validating SEPA payment...");

      // Validate the payment session
      const isValid = await sepaCheckout.validate();

      if (isValid) {
        renderAlert({
          type: "info",
          message: "Validation successful, starting payment flow...",
        });

        console.log("Validation successful, starting payment flow...");

        // Start payment flow with popup mode
        await sepaCheckout.start();
      } else {
        renderAlert({
          type: "danger",
          message: "Validation failed",
        });
        console.error("Validation failed");
      }
    } catch (error) {
      renderAlert({
        type: "danger",
        message: "An error occurred during payment",
      });
      console.error("Payment error:", error);
    }
  });
}

/**
Called by the SDK when the buyer clicks the SEPA button and `session.start()`
runs. Asks the merchant server to create a EUR order.

@async
@function createOrder
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createOrder() {
  try {
    console.log("Creating PayPal order...");

    const response = await fetch(
      "/paypal-api/checkout/orders/create-order-for-one-time-payment",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currencyCode: "EUR" }),
      },
    );

    if (!response.ok) {
      throw new Error("Failed to create order");
    }

    const { id } = await response.json();
    renderAlert({
      type: "info",
      message: `Order successfully created: ${id}`,
    });

    console.log("Order created with ID:", id);

    return { orderId: id };
  } catch (error) {
    console.error("Error creating order:", error);
    renderAlert({
      type: "danger",
      message: "Failed to create order. Please try again.",
    });

    throw error;
  }
}

/**
Asks the merchant server to capture an approved order.

@async
@param {string} orderId - The id of the approved order.
@returns {Promise<object>} The capture result.
@throws {Error} If the order could not be captured.
*/
async function captureOrder(orderId) {
  try {
    console.log("Capturing order:", orderId);

    const response = await fetch(
      `/paypal-api/checkout/orders/${orderId}/capture`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      },
    );

    if (!response.ok) {
      throw new Error("Failed to capture order");
    }

    const data = await response.json();
    console.log("Order captured successfully:", data);

    return data;
  } catch (error) {
    console.error("Error capturing order:", error);
    throw error;
  }
}

/**
Fetches the browser-safe client id from the merchant server.

@async
@returns {Promise<string>} The client id used to create the SDK instance.
@throws {Error} If the request fails.
*/
async function getBrowserSafeClientId() {
  try {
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
  } catch (error) {
    console.error("Error fetching client id:", error);
    throw error;
  }
}

/**
Shows a message in the page's `<alert-component>`.

@param {{ type: "success" | "info" | "warning" | "danger", message: string }} params - The message to show.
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
