/**
OxxoPay One-Time Payment Integration

This module handles OxxoPay payment processing using PayPal's v6 Web SDK.
OxxoPay requires full name and email fields plus an expiry date, and uses
popup-based payment confirmation.
*/

/**
Initializes the PayPal Web SDK for OxxoPay, checks whether OxxoPay is eligible
for the MXN currency, and sets up the OxxoPay payment flow if it is. This
function is invoked by the SDK script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    // Fetch browser-safe client ID from server
    const clientId = await getBrowserSafeClientId();

    const testBuyerCountry = "MX"; // Mexico
    const currencyCode = "MXN"; // OxxoPay uses MXN

    // Initialize PayPal SDK instance with OxxoPay components
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      components: ["oxxopay-payments"],
      testBuyerCountry: testBuyerCountry,
    });

    console.log("PayPal SDK initialized successfully");

    // Check if OxxoPay is eligible for the currency
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: currencyCode,
    });

    const isOxxoEligible = paymentMethods.isEligible("oxxo_pay");

    if (!isOxxoEligible) {
      showMessage({
        text: "OxxoPay is not eligible. Please ensure your buyer country is Mexico and currency is MXN.",
        type: "error",
      });
      console.error("OxxoPay is not eligible");
      return;
    }

    // Setup OxxoPay payment flow
    await configureOxxopayPayment(sdkInstance, currencyCode);
  } catch (error) {
    console.error("Error initializing PayPal SDK:", error);
    showMessage({
      text: "Failed to initialize payment system. Please try again.",
      type: "error",
    });
  }
}

/**
Creates the OxxoPay payment session, renders the payment fields and the
expiry date fields, and wires up the OxxoPay button.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@param {string} currencyCode - The currency code, MXN.
@returns {Promise<void>}
*/
async function configureOxxopayPayment(sdkInstance, currencyCode) {
  // Create OxxoPay payment session
  const oxxoCheckout = sdkInstance.createOxxopayOneTimePaymentSession({
    createOrder: () => createOxxopayOrder(currencyCode, validateExpiryDate()),
    onApprove: handleApprove,
    onCancel: handleCancel,
    onError: handleError,
  });

  // Create and render full name field
  const fullnameField = oxxoCheckout.createPaymentFields({
    type: "name",
  });
  document.querySelector("#oxxopay-full-name").append(fullnameField);

  // Create and render email field
  const emailField = oxxoCheckout.createPaymentFields({
    type: "email",
  });
  document.querySelector("#oxxopay-email").append(emailField);

  // Show the additional information fields
  document.querySelector("#custom-fields").removeAttribute("hidden");

  // Setup button click handler
  const oxxoButton = document.querySelector("#oxxopay-button");
  oxxoButton.removeAttribute("hidden");

  oxxoButton.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate the additional expiry date field
      validateExpiryDate();

      // Validate the SDK payment fields
      const valid = await oxxoCheckout.validate();

      if (valid) {
        console.log("Validation successful, starting payment flow...");

        // Start payment with popup presentation. The session options are
        // resolved once the order is created, supplying the expiry date.
        await oxxoCheckout.start();
      } else {
        console.error("Validation failed");
        showMessage({
          text: "Please fill in all required fields correctly.",
          type: "error",
        });
      }
    } catch (error) {
      console.error("Error processing payment:", error);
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
Reads the expiry date from the page and checks that it is filled in.

@returns {{ expiryDate: string }} The trimmed expiry date.
@throws {Error} If the expiry date is missing.
*/
function validateExpiryDate() {
  const expiryDate = document.querySelector("#expiry-date").value.trim();
  if (!expiryDate) {
    const errorMessage = "Expiry date is required";
    showMessage({ text: errorMessage, type: "error" });
    throw new Error(errorMessage);
  }
  return { expiryDate };
}

/**
Called by the SDK's `createOrder` callback when the buyer clicks the OxxoPay
button. Asks the merchant server to create an order and returns it together
with the expiry date.

@async
@param {string} currencyCode - The currency code, MXN.
@param {{ expiryDate: string }} expiryData - The validated expiry date.
@returns {Promise<{ orderId: string, expiryDate: string }>} The order id and expiry date.
@throws {Error} If the order could not be created.
*/
async function createOxxopayOrder(currencyCode, expiryData) {
  try {
    console.log("Creating PayPal order for OxxoPay...");

    const response = await fetch(
      "/paypal-api/checkout/orders/create-order-for-one-time-payment",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currencyCode: currencyCode,
          processingInstruction: "ORDER_COMPLETE_ON_PAYMENT_APPROVAL",
        }),
      },
    );

    if (!response.ok) {
      throw new Error("Failed to create order");
    }

    const { id: orderId } = await response.json();
    console.log("Order created with ID:", orderId);

    // Return order session options with the expiry date
    return {
      orderId,
      expiryDate: expiryData.expiryDate,
    };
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
Called by the SDK when the buyer approves the payment. Fetches the order
details and shows a success message.

@async
@function onApprove
@param {{ orderId: string, payerId?: string }} data - The approved order.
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

@function onCancel
@param {{ orderId?: string }} data - The cancelled order, if any.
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
Called by the SDK when the session or one of the other callbacks hits an
error. Shows an error message to the buyer.

@function onError
@param {Error} error - The error that occurred.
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
Shows a message to the buyer in the page's `#message` element.

@param {{ text: string, type: "success" | "error" }} params - The message to show.
@returns {void}
*/
function showMessage({ text, type }) {
  const messageElement = document.querySelector("#message");
  messageElement.textContent = text;
  messageElement.className = `message ${type} show`;
}
