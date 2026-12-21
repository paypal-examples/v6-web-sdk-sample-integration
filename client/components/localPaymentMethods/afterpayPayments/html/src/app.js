/**
Initializes the PayPal Web SDK, checks whether Afterpay is eligible for AUD
payments, and sets up the Afterpay payment session. This function is invoked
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
      testBuyerCountry: "AU", // Australia for Afterpay testing
      components: ["afterpay-payments"],
    });

    // Check if Afterpay is eligible
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "AUD",
    });

    const isAfterpayEligible = paymentMethods.isEligible("afterpay");

    if (isAfterpayEligible) {
      configureAfterpayPayment(sdkInstance);
    } else {
      showMessage({
        text: "Afterpay is not eligible. Please ensure your buyer country and currency are supported.",
        type: "error",
      });
      console.error("Afterpay is not eligible");
    }
  } catch (error) {
    console.error("Error initializing PayPal SDK:", error);
    showMessage({
      text: "Failed to initialize payment system. Please try again.",
      type: "error",
    });
  }
}

/**
Creates the Afterpay payment session and wires up its payment fields and
button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureAfterpayPayment(sdkInstance) {
  try {
    // Create Afterpay checkout session
    const afterpayCheckout = sdkInstance.createAfterpayOneTimePaymentSession({
      createOrder,
      onApprove: handleApprove,
      onCancel: handleCancel,
      onError: handleError,
    });

    // Setup payment fields
    configurePaymentFields(afterpayCheckout);

    // Setup button click handler
    configureButtonHandler(afterpayCheckout);
  } catch (error) {
    console.error("Error setting up Afterpay payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the name and email payment fields and mounts them on the page.

@param {object} afterpayCheckout - The session returned by `sdkInstance.createAfterpayOneTimePaymentSession()`.
@returns {void}
*/
function configurePaymentFields(afterpayCheckout) {
  // Create payment field for full name with optional prefill
  const fullNameField = afterpayCheckout.createPaymentFields({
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

  // Create payment field for email with optional prefill
  const emailField = afterpayCheckout.createPaymentFields({
    type: "email",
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

  // Mount the fields to the containers
  document.querySelector("#afterpay-full-name").append(fullNameField);
  document.querySelector("#afterpay-email").append(emailField);
}

/**
Validates the payment fields and starts the Afterpay payment when the button
is clicked.

@param {object} afterpayCheckout - The session returned by `sdkInstance.createAfterpayOneTimePaymentSession()`.
@returns {void}
*/
function configureButtonHandler(afterpayCheckout) {
  const afterpayButton = document.querySelector("#afterpay-button");
  afterpayButton.removeAttribute("hidden");

  afterpayButton.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate the payment fields (name and email)
      const isValid = await afterpayCheckout.validate();

      if (isValid) {
        console.log("Validation successful, starting payment flow...");

        // Start payment flow with popup mode
        await afterpayCheckout.start();
      } else {
        console.error("Validation failed");
        showMessage({
          text: "Please fill in all required fields correctly.",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Payment error:", error);
      showMessage({
        text:
          error.message ||
          "An error occurred during payment. Please try again.",
        type: "error",
      });
    }
  });
}

/**
Creates a PayPal order for an AUD Afterpay payment. Called by the SDK when the
buyer starts the payment.

@async
@function createOrder
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createOrder() {
  try {
    console.log("Creating PayPal order for Afterpay...");

    const response = await fetch(
      "/paypal-api/checkout/orders/create-order-for-one-time-payment",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currencyCode: "AUD",
          processingInstruction: "ORDER_COMPLETE_ON_PAYMENT_APPROVAL",
        }),
      },
    );

    if (!response.ok) {
      throw new Error("Failed to create order");
    }

    const { id } = await response.json();
    console.log("Order created with ID:", id);

    return { orderId: id };
  } catch (error) {
    console.error("Error creating order:", error);
    showMessage({
      text: "Failed to create order. Please try again.",
      type: "error",
    });
    throw error;
  }
}

/**
Fetches the order details from the merchant server.

@async
@param {string} orderId - The id of the approved order.
@returns {Promise<object>} The order details.
@throws {Error} If the order details could not be fetched.
*/
async function getOrder(orderId) {
  try {
    console.log("Fetching order details:", orderId);

    const response = await fetch(`/paypal-api/checkout/orders/${orderId}`, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch order details");
    }

    const data = await response.json();
    console.log("Order details fetched successfully:", data);

    return data;
  } catch (error) {
    console.error("Error fetching order details:", error);
    throw error;
  }
}

/**
Called by the SDK when the buyer approves the payment. Fetches the order
details and shows the result.

@async
@function handleApprove
@param {{ orderId: string }} data - The approved order.
@returns {Promise<void>}
*/
async function handleApprove(data) {
  console.log("Payment approved:", data);

  try {
    const orderDetails = await getOrder(data.orderId);
    console.log("Order details:", orderDetails);

    showMessage({
      text: `Payment successful! Order ID: ${data.orderId}. Check console for order details.`,
      type: "success",
    });
  } catch (error) {
    console.error("Error fetching order details:", error);
    showMessage({
      text: "Payment approved but failed to fetch order details. Check console.",
      type: "error",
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
  showMessage({
    text: "Payment was cancelled. You can try again.",
    type: "error",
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
  showMessage({
    text:
      error.message || "An error occurred during payment. Please try again.",
    type: "error",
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
      headers: { "Content-Type": "application/json" },
    });

    if (!response.ok) {
      throw new Error("Failed to fetch client ID");
    }

    const { clientId } = await response.json();
    return clientId;
  } catch (error) {
    console.error("Error fetching client ID:", error);
    throw new Error("Failed to fetch client ID. Please check server.", {
      cause: error,
    });
  }
}

/**
Shows a message in the `#message` element.

@param {{ text: string, type: "success" | "error" }} params
@returns {void}
*/
function showMessage({ text, type }) {
  const messageElement = document.querySelector("#message");
  messageElement.textContent = text;
  messageElement.className = `message ${type} show`;
}
