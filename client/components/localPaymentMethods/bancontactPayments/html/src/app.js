/**
Initializes the PayPal Web SDK, checks whether Bancontact is eligible for EUR
payments, and sets up the Bancontact payment session. This function is invoked
by the SDK script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      testBuyerCountry: "BE", // Belgium for Bancontact testing
      components: ["bancontact-payments"],
    });

    // Check if Bancontact is eligible
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "EUR",
    });

    const isBancontactEligible = paymentMethods.isEligible("bancontact");

    if (isBancontactEligible) {
      configureBancontactPayment(sdkInstance);
    } else {
      renderAlert({
        type: "warning",
        message:
          "Bancontact is not eligible. Please ensure your buyer country is Belgium.",
      });
      console.error("Bancontact is not eligible");
    }
  } catch (error) {
    renderAlert({
      type: "danger",
      message: "Failed to initialize the PayPal Web SDK",
    });
    console.error("Error initializing PayPal SDK:", error);
  }
}

/**
Creates the Bancontact payment session and wires up its payment fields and
button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureBancontactPayment(sdkInstance) {
  try {
    // Create Bancontact checkout session
    const bancontactCheckout =
      sdkInstance.createBancontactOneTimePaymentSession({
        createOrder,
        onApprove: handleApprove,
        onCancel: handleCancel,
        onError: handleError,
      });

    // Setup payment fields
    configurePaymentFields(bancontactCheckout);

    // Setup button click handler
    configureButtonHandler(bancontactCheckout);
  } catch (error) {
    renderAlert({
      type: "danger",
      message: "Failed to set up Bancontact Payment Session",
    });
    console.error("Error setting up Bancontact payment:", error);
  }
}

/**
Creates the name payment field and mounts it on the page.

@param {object} bancontactCheckout - The session returned by `sdkInstance.createBancontactOneTimePaymentSession()`.
@returns {void}
*/
function configurePaymentFields(bancontactCheckout) {
  // Create payment field for full name with optional prefill
  const fullNameField = bancontactCheckout.createPaymentFields({
    type: "name",
    value: "", // Optional prefill value
    style: {
      // Optional styling to match your website
      variables: {
        textColor: "#333333",
        colorTextPlaceholder: "#999999",
        fontFamily: "Verdana, sans-serif",
        fontSizeBase: "14px",
      },
    },
  });

  // Mount the field to the container
  document.querySelector("#bancontact-full-name").append(fullNameField);
}

/**
Validates the payment fields and starts the Bancontact payment when the button
is clicked.

@param {object} bancontactCheckout - The session returned by `sdkInstance.createBancontactOneTimePaymentSession()`.
@returns {void}
*/
function configureButtonHandler(bancontactCheckout) {
  const bancontactButton = document.querySelector("#bancontact-button");
  bancontactButton.removeAttribute("hidden");

  bancontactButton.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate the payment fields
      const isValid = await bancontactCheckout.validate();

      if (isValid) {
        renderAlert({
          type: "info",
          message: "Validation successful, starting payment flow...",
        });

        console.log("Validation successful, starting payment flow...");

        // Start payment flow with popup mode
        await bancontactCheckout.start();
      } else {
        renderAlert({
          type: "danger",
          message: "Please fill in all required fields correctly",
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
Creates a PayPal order for a EUR Bancontact payment. Called by the SDK when the
buyer starts the payment.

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
    renderAlert({ type: "info", message: `Order successfully created: ${id}` });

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
Called by the SDK when the buyer approves the payment. Captures the order and
shows the result.

@async
@function handleApprove
@param {{ orderId: string }} data - The approved order.
@returns {Promise<void>}
*/
async function handleApprove(data) {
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
      message: `Payment approved but capture failed.`,
    });
  }
}

/**
Called by the SDK when the buyer cancels the payment.

@function handleCancel
@param {object} data - The cancellation details from the SDK.
@returns {void}
*/
function handleCancel(data) {
  console.log("Payment cancelled:", data);
  renderAlert({
    type: "warning",
    message: "Payment was cancelled. You can try again.",
  });
}

/**
Called by the SDK when the payment fails.

@function handleError
@param {Error} error - The error reported by the SDK.
@returns {void}
*/
function handleError(error) {
  console.error("Payment error:", error);
  renderAlert({
    type: "danger",
    message:
      "An error occurred during payment. Please try again or contact support.",
  });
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
