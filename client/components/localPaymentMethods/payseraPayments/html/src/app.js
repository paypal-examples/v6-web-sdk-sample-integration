/**
Paysera One-Time Payment Integration

This module handles Paysera payment processing using PayPal's v6 Web SDK.
Paysera requires full name and email fields and uses popup-based payment confirmation.
*/

/**
Initializes the PayPal Web SDK for Paysera, checks whether Paysera is eligible
for the EUR currency, and sets up the Paysera payment flow if it is. This
function is invoked by the SDK script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    // Fetch browser-safe client ID from server
    const authResponse = await fetch("/paypal-api/auth/browser-safe-client-id");
    const auth = await authResponse.json();

    const testBuyerCountry = "LT"; // Lithuania (Paysera is popular in Baltic region)
    const currencyCode = "EUR"; // Paysera uses EUR

    // Initialize PayPal SDK instance with Paysera components
    const sdkInstance = await window.paypal.createInstance({
      clientId: auth.clientId,
      components: ["paysera-payments"],
      testBuyerCountry: testBuyerCountry,
    });

    console.log("PayPal SDK initialized successfully");

    // Check if Paysera is eligible for the currency
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: currencyCode,
    });

    const isPayseraEligible = paymentMethods.isEligible("paysera");

    if (!isPayseraEligible) {
      showMessage({
        text: "Paysera is not eligible for the selected currency (EUR)",
        type: "error",
      });
      return;
    }

    // Setup Paysera payment flow
    await configurePayseraPayment(sdkInstance, currencyCode);
  } catch (error) {
    console.error("Error initializing PayPal SDK:", error);
    showMessage({
      text: "Failed to initialize payment system. Please try again.",
      type: "error",
    });
  }
}

/**
Called by the SDK when the buyer clicks the Paysera button. Asks the merchant
server to create an order in the given currency.

@async
@function createOrder
@param {string} currencyCode - The currency code, EUR.
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createOrder(currencyCode) {
  try {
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
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const { id } = await response.json();
    console.log("Order created:", id);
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
@param {string} orderId - The id of the order to fetch.
@returns {Promise<object>} The order details.
@throws {Error} If the order details could not be fetched.
*/
async function getOrder(orderId) {
  try {
    const response = await fetch(`/paypal-api/checkout/orders/${orderId}`);

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Error fetching order:", error);
    throw error;
  }
}

/**
Creates the Paysera one-time payment session, renders the payment fields, and
wires up the Paysera button.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@param {string} currencyCode - The currency code, EUR.
@returns {Promise<void>}
*/
async function configurePayseraPayment(sdkInstance, currencyCode) {
  // Create Paysera payment session
  const payseraCheckout = sdkInstance.createPayseraOneTimePaymentSession({
    createOrder: () => createOrder(currencyCode),
    /**
    Called by the SDK when the buyer approves the payment. Fetches the order
    details and shows a success message.

    @async
    @function onApprove
    @param {{ orderId: string, payerId?: string }} data - The approved order.
    @returns {Promise<void>}
    */
    onApprove: async (data) => {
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
          text: "Transaction successful but failed to fetch order details.",
          type: "error",
        });
      }
    },
    /**
    Called by the SDK when the buyer closes the checkout without approving the
    payment.

    @function onCancel
    @param {{ orderId?: string }} data - The cancelled order, if any.
    @returns {void}
    */
    onCancel: (data) => {
      console.log("Payment cancelled:", data);
      showMessage({
        text: "Payment was cancelled. You can try again.",
        type: "error",
      });
    },
    /**
    Called by the SDK when the session or one of the other callbacks hits an
    error. Shows an error message to the buyer.

    @function onError
    @param {Error} error - The error that occurred.
    @returns {void}
    */
    onError: (error) => {
      console.error("Payment error:", error);
      showMessage({
        text: "An error occurred during payment. Please try again or contact support.",
        type: "error",
      });
    },
  });

  // Create and render full name field
  const fullnameField = payseraCheckout.createPaymentFields({
    type: "name",
  });

  const fullnameContainer = document.querySelector("#paysera-full-name");
  fullnameContainer.append(fullnameField);

  // Create and render email field
  const emailField = payseraCheckout.createPaymentFields({
    type: "email",
  });

  const emailContainer = document.querySelector("#paysera-email");
  emailContainer.append(emailField);

  // Setup button click handler
  const payseraButton = document.querySelector("#paysera-button");
  payseraButton.removeAttribute("hidden");

  payseraButton.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate the payment fields
      const valid = await payseraCheckout.validate();

      if (valid) {
        console.log("Validation successful, starting payment flow...");
        // Start payment with popup presentation
        await payseraCheckout.start();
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
Shows a message to the buyer in the page's `#message` element.

@param {{ text: string, type: "success" | "error" }} params - The message to show.
@returns {void}
*/
function showMessage({ text, type }) {
  const messageElement = document.querySelector("#message");
  messageElement.textContent = text;
  messageElement.className = `message ${type} show`;
}
