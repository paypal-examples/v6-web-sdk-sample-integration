/**
Initializes the PayPal Web SDK, checks whether VietQR is eligible for the
buyer, and sets up the VietQR payment if it is. Called when the SDK script
loads.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      testBuyerCountry: "VN", // VietQR testing
      components: ["vietqr-payments"],
    });

    // Check if VietQR is eligible
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "VND",
    });

    const isVietQREligible = paymentMethods.isEligible("vietqr");

    if (isVietQREligible) {
      configureVietQRPayment(sdkInstance);
    } else {
      showMessage({
        text: "VietQR is not eligible. Please ensure your buyer country is VN and currency is VND.",
        type: "error",
      });
      console.error("VietQR is not eligible");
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
Creates the VietQR one-time payment session, then sets up its payment fields
and button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureVietQRPayment(sdkInstance) {
  try {
    // Create VietQR checkout session
    const vietqrCheckout = sdkInstance.createVietqrOneTimePaymentSession({
      createOrder,
      onApprove: handleApprove,
      onCancel: handleCancel,
      onError: handleError,
    });

    // Setup payment fields
    configurePaymentFields(vietqrCheckout);

    // Setup button click handler
    configureButtonHandler(vietqrCheckout);
  } catch (error) {
    console.error("Error setting up VietQR payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the buyer's payment fields and mounts them into the page.

@param {object} checkout - The VietQR payment session.
@returns {void}
*/
function configurePaymentFields(checkout) {
  // Create payment field for full name with optional prefill
  const fullNameField = checkout.createPaymentFields({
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
  const emailField = checkout.createPaymentFields({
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
  document.querySelector("#vietqr-full-name").append(fullNameField);
  document.querySelector("#vietqr-email").append(emailField);
}

/**
Shows the payment button. When the buyer clicks it, validates the payment
fields and starts the payment session if they are valid.

@param {object} checkout - The VietQR payment session.
@returns {void}
*/
function configureButtonHandler(checkout) {
  const button = document.querySelector("#vietqr-button");
  button.removeAttribute("hidden");

  button.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate the payment fields
      const isValid = await checkout.validate();

      if (isValid) {
        console.log("Validation successful, starting payment flow...");

        // Start payment flow with popup mode
        await checkout.start();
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
Called by the SDK when the buyer clicks the button. Asks the merchant server
to create the order.

@async
@function createOrder
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createOrder() {
  try {
    console.log("Creating PayPal order for VietQR...");

    const response = await fetch(
      "/paypal-api/checkout/orders/create-order-for-one-time-payment",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currencyCode: "VND",
          processingInstruction: "ORDER_COMPLETE_ON_PAYMENT_APPROVAL",
          // VietQR enforces a minimum order amount (~50,000 VND); the default
          // 2-unit cart total (205.00) falls well below it, so bump quantities
          // here to 70 x 750 = 52,500 VND.
          cart: Array.from({ length: 70 }, () => ({
            sku: "1blwyeo8",
            quantity: 10,
          })),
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
Fetches the details of an approved order from the merchant server.

@async
@param {string} orderId - The id of the order to fetch.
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
Called by the SDK when the buyer approves the payment. Loads the order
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
Called by the SDK when the buyer closes the checkout without approving the
payment.

@function handleCancel
@param {{ orderId?: string }} data - Details of the cancelled checkout.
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
Called by the SDK when the payment fails. Shows an error message to the
buyer.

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
Shows a message in the page's `#message` element, styled by its type.

@param {{ text: string, type: string }} params - The text to show and its type, such as `"success"` or `"error"`.
@returns {void}
*/
function showMessage({ text, type }) {
  const messageElement = document.querySelector("#message");
  messageElement.textContent = text;
  messageElement.className = `message ${type} show`;
}
