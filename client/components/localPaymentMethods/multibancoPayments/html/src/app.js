/**
Initializes the PayPal Web SDK, checks whether this payment method is eligible, and sets up its payment form and button. This function is invoked by the SDK script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      testBuyerCountry: "PT", // Portugal for Multibanco testing
      components: ["multibanco-payments"],
    });

    // Check if Multibanco is eligible
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "EUR",
    });

    const isMultibancoEligible = paymentMethods.isEligible("multibanco");

    if (isMultibancoEligible) {
      configureMultibancoPayment(sdkInstance);
    } else {
      showMessage({
        text: "Multibanco is not eligible. Please ensure your buyer country is Portugal and currency is EUR.",
        type: "error",
      });
      console.error("Multibanco is not eligible");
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
Creates the one-time payment session, mounts its fields, and sets up the payment button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureMultibancoPayment(sdkInstance) {
  try {
    // Create Multibanco checkout session
    const multibancoCheckout =
      sdkInstance.createMultibancoOneTimePaymentSession({
        createOrder,
        onApprove: handleApprove,
        onCancel: handleCancel,
        onError: handleError,
      });

    // Setup payment fields
    configurePaymentFields(multibancoCheckout);

    // Setup button click handler
    configureButtonHandler(multibancoCheckout);
  } catch (error) {
    console.error("Error setting up Multibanco payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the payment fields for the session and mounts them in the page.

@param {object} multibancoCheckout - The one-time payment session.
@returns {void}
*/
function configurePaymentFields(multibancoCheckout) {
  // Create payment field for full name with optional prefill
  const fullNameField = multibancoCheckout.createPaymentFields({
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
  document.querySelector("#multibanco-full-name").append(fullNameField);
}

/**
Shows the payment button. When the buyer clicks it, validates the form and starts the payment session.

@param {object} multibancoCheckout - The one-time payment session.
@returns {void}
*/
function configureButtonHandler(multibancoCheckout) {
  const multibancoButton = document.querySelector("#multibanco-button");
  multibancoButton.removeAttribute("hidden");

  multibancoButton.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate the payment fields
      const isValid = await multibancoCheckout.validate();

      if (isValid) {
        console.log("Validation successful, starting payment flow...");

        // Start payment flow with popup mode
        await multibancoCheckout.start();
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
Called by the SDK when the buyer clicks the payment button. Asks the merchant server to create the order.

@async
@function createOrder
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createOrder() {
  try {
    console.log("Creating PayPal order for Multibanco...");

    const response = await fetch(
      "/paypal-api/checkout/orders/create-order-for-one-time-payment",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currencyCode: "EUR",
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
Fetches the details of an order from the merchant server. Called after the buyer approves the payment.

@async
@param {string} orderId - The order id.
@returns {Promise<object>} The order details.
@throws {Error} If the order details could not be fetched.
*/
async function getOrder(orderId) {
  try {
    const response = await fetch(`/paypal-api/checkout/orders/${orderId}`, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });

    if (!response.ok) {
      throw new Error("Failed to get order details");
    }

    return await response.json();
  } catch (error) {
    console.error("Error getting order:", error);
    throw error;
  }
}

/**
Called by the SDK when the buyer approves the payment. Fetches the order details and shows a success message.

@async
@function handleApprove
@param {{ orderId: string }} data - The approved order.
@returns {Promise<void>}
*/
async function handleApprove(data) {
  try {
    console.log("Payment approved. Order ID:", data.orderId);

    // Get the order details to show to the user
    const orderDetails = await getOrder(data.orderId);

    showMessage({
      text: `Payment successful! Order ID: ${data.orderId}`,
      type: "success",
    });

    console.log("Order details:", orderDetails);
  } catch (error) {
    console.error("Error in approval handler:", error);
    showMessage({
      text: "Payment completed, but there was an error retrieving order details.",
      type: "error",
    });
  }
}

/**
Called by the SDK when the buyer closes the checkout without approving the payment.

@function handleCancel
@returns {void}
*/
function handleCancel() {
  console.log("Payment cancelled by user");
  showMessage({
    text: "Payment was cancelled. No charges were made.",
    type: "error",
  });
}

/**
Called by the SDK when an error occurs during the payment.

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
Shows a message to the buyer in the page's `#message` element. Setting `type` also styles the message.

@param {{ text: string, type: string }} params - The message text and its style, such as `"success"` or `"error"`.
@returns {void}
*/
function showMessage({ text, type }) {
  const messageElement = document.querySelector("#message");
  messageElement.textContent = text;
  messageElement.className = `message ${type} show`;

  setTimeout(() => {
    messageElement.classList.remove("show");
  }, 5000);
}

/**
Fetches the browser-safe client id from the merchant server.

@async
@returns {Promise<string>} The client id used to create the SDK instance.
*/
async function getBrowserSafeClientId() {
  const response = await fetch("/paypal-api/auth/browser-safe-client-id");
  const { clientId } = await response.json();
  return clientId;
}
