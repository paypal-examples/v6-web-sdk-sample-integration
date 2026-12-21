/**
Initializes the PayPal Web SDK, checks whether Alipay is eligible for USD
payments, and sets up the Alipay payment session. This function is invoked by
the SDK script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      testBuyerCountry: "CN", // China for Alipay testing
      components: ["alipay-payments"],
    });

    // Check if Alipay is eligible
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "USD",
    });

    const isAlipayEligible = paymentMethods.isEligible("alipay");

    if (isAlipayEligible) {
      configureAlipayPayment(sdkInstance);
    } else {
      showMessage({
        text: "Alipay is not eligible. Please ensure your buyer country is China and currency is USD.",
        type: "error",
      });
      console.error("Alipay is not eligible");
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
Creates the Alipay payment session and wires up its payment fields and button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureAlipayPayment(sdkInstance) {
  try {
    // Create Alipay checkout session
    const alipayCheckout = sdkInstance.createAlipayOneTimePaymentSession({
      createOrder,
      onApprove: handleApprove,
      onCancel: handleCancel,
      onError: handleError,
    });

    // Setup payment fields
    configurePaymentFields(alipayCheckout);

    // Setup button click handler
    configureButtonHandler(alipayCheckout);
  } catch (error) {
    console.error("Error setting up Alipay payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the name payment field and mounts it on the page.

@param {object} alipayCheckout - The session returned by `sdkInstance.createAlipayOneTimePaymentSession()`.
@returns {void}
*/
function configurePaymentFields(alipayCheckout) {
  // Create payment field for full name with optional prefill
  const fullNameField = alipayCheckout.createPaymentFields({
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
  document.querySelector("#alipay-full-name").append(fullNameField);
}

/**
Validates the payment fields and starts the Alipay payment when the button is
clicked.

@param {object} alipayCheckout - The session returned by `sdkInstance.createAlipayOneTimePaymentSession()`.
@returns {void}
*/
function configureButtonHandler(alipayCheckout) {
  const alipayButton = document.querySelector("#alipay-button");
  alipayButton.removeAttribute("hidden");

  alipayButton.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate the payment fields
      const isValid = await alipayCheckout.validate();

      if (isValid) {
        console.log("Validation successful, starting payment flow...");

        // Start payment flow with popup mode
        await alipayCheckout.start();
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
Creates a PayPal order for a USD Alipay payment. Called by the SDK when the
buyer starts the payment.

@async
@function createOrder
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createOrder() {
  try {
    console.log("Creating PayPal order for Alipay...");

    const response = await fetch(
      "/paypal-api/checkout/orders/create-order-for-one-time-payment",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currencyCode: "USD",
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
    console.error("Failed to fetch order details:", error);
    showMessage({
      text: "Transaction successful but failed to fetch order details.",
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
    text: "An error occurred during payment. Please try again or contact support.",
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
Shows a message to the buyer in the `#message` element.

@param {{ text: string, type: "success" | "error" }} params
@returns {void}
*/
function showMessage({ text, type }) {
  const messageElement = document.querySelector("#message");
  messageElement.textContent = text;
  messageElement.className = `message ${type} show`;
}
