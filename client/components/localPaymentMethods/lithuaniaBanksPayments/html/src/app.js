/**
Lithuania Banks One-Time Payment Integration

This module handles Lithuania Banks payment processing using PayPal's v6 Web SDK.
Lithuania Banks requires a full name field and uses popup-based payment confirmation.
*/

/**
Initializes the PayPal Web SDK, checks whether this payment method is eligible, and sets up its payment form and button. This function is invoked by the SDK script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    // Fetch browser-safe client ID from server
    const authResponse = await fetch("/paypal-api/auth/browser-safe-client-id");
    const auth = await authResponse.json();

    const testBuyerCountry = "LT"; // Lithuania
    const currencyCode = "EUR"; // Lithuania Banks uses EUR

    // Initialize PayPal SDK instance with Lithuania Banks components
    const sdkInstance = await window.paypal.createInstance({
      clientId: auth.clientId,
      components: ["lithuaniabanks-payments"],
      testBuyerCountry: testBuyerCountry,
    });

    console.log("PayPal SDK initialized successfully");

    // Check if Lithuania Banks is eligible for the currency
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: currencyCode,
    });

    const isLithuaniaBanksEligible =
      paymentMethods.isEligible("lithuania_banks");

    if (!isLithuaniaBanksEligible) {
      showMessage({
        text: "Lithuania Banks is not eligible for the selected currency (EUR)",
        type: "error",
      });
      return;
    }

    // Setup Lithuania Banks payment flow
    await configureLithuaniaBanksPayment(sdkInstance, currencyCode);
  } catch (error) {
    console.error("Error initializing PayPal SDK:", error);
    showMessage({
      text: "Failed to initialize payment system. Please try again.",
      type: "error",
    });
  }
}

/**
Called by the SDK when the buyer clicks the payment button. Asks the merchant server to create the order.

@async
@function createOrder
@param {string} currencyCode - The currency code of the order.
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
Fetches the details of an order from the merchant server. Called after the buyer approves the payment.

@async
@param {string} orderId - The order id.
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
Creates the one-time payment session, mounts its fields, and sets up the payment button.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@param {string} currencyCode - The currency code of the order.
@returns {Promise<void>}
*/
async function configureLithuaniaBanksPayment(sdkInstance, currencyCode) {
  // Create Lithuania Banks payment session
  const lithuaniabanksCheckout =
    sdkInstance.createLithuaniaBanksOneTimePaymentSession({
      createOrder: () => createOrder(currencyCode),
      /**
      Called by the SDK when the buyer approves the payment. Fetches the order details and shows a success message.

      @async
      @function onApprove
      @param {{ orderId: string }} data - The approved order.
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
      Called by the SDK when the buyer closes the checkout without approving the payment.

      @function onCancel
      @param {{ orderId?: string }} data - Details about the cancelled checkout.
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
      Called by the SDK when an error occurs during the payment.

      @function onError
      @param {Error} error - The error reported by the SDK.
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
  const fullnameField = lithuaniabanksCheckout.createPaymentFields({
    type: "name",
  });

  const fullnameContainer = document.querySelector("#lithuaniabanks-full-name");
  fullnameContainer.append(fullnameField);

  // Setup button click handler
  const lithuaniabanksButton = document.querySelector("#lithuaniabanks-button");
  lithuaniabanksButton.removeAttribute("hidden");

  lithuaniabanksButton.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate the payment fields
      const valid = await lithuaniabanksCheckout.validate();

      if (valid) {
        console.log("Validation successful, starting payment flow...");
        // Start payment with popup presentation
        await lithuaniabanksCheckout.start();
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
Shows a message to the buyer in the page's `#message` element. Setting `type` also styles the message.

@param {{ text: string, type: string }} params - The message text and its style, such as `"success"` or `"error"`.
@returns {void}
*/
function showMessage({ text, type }) {
  const messageElement = document.querySelector("#message");
  messageElement.textContent = text;
  messageElement.className = `message ${type} show`;
}
