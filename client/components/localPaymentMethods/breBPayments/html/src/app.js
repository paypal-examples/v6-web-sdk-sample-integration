/**
Initializes the PayPal Web SDK, checks whether Bre-B is eligible, and sets up the Bre-B payment fields and button if it is. This function is invoked by the SDK script tag's "onload" event.

```html
<script
  async
  src="https://www.sandbox.paypal.com/web-sdk/v6/core"
  onload="onPayPalWebSdkLoaded()">
</script>
```

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      testBuyerCountry: "CO", // Bre-B testing
      components: ["bre-b-payments"],
    });

    // Check if Bre-B is eligible
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "COP",
    });

    const isBreBEligible = paymentMethods.isEligible("bre_b");

    if (isBreBEligible) {
      configureBreBPayment(sdkInstance);
    } else {
      showMessage({
        text: "Bre-B is not eligible. Please ensure your buyer country is CO and currency is COP.",
        type: "error",
      });
      console.error("Bre-B is not eligible");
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
Creates the Bre-B one-time payment session, sets up its payment fields and button, and starts the payment when the buyer clicks the button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureBreBPayment(sdkInstance) {
  try {
    // Create Bre-B checkout session
    const breBCheckout = sdkInstance.createBreBOneTimePaymentSession({
      createOrder,
      onApprove: handleApprove,
      onCancel: handleCancel,
      onError: handleError,
    });

    // Setup payment fields
    configurePaymentFields(breBCheckout);

    // Setup button click handler
    configureButtonHandler(breBCheckout);
  } catch (error) {
    console.error("Error setting up Bre-B payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the Bre-B payment fields for the buyer and mounts them on the page.

@param {object} checkout - The Bre-B payment session.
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
  document.querySelector("#bre-b-full-name").append(fullNameField);
  document.querySelector("#bre-b-email").append(emailField);
}

/**
Shows the Bre-B button. When the buyer clicks it, validates the payment fields and starts the payment session.

@param {object} checkout - The Bre-B payment session.
@returns {void}
*/
function configureButtonHandler(checkout) {
  const button = document.querySelector("#bre-b-button");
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
Called by the SDK when the buyer clicks the Bre-B button. Asks the merchant server to create the order.

@async
@function createOrder
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createOrder() {
  try {
    console.log("Creating PayPal order for Bre-B...");

    const response = await fetch(
      "/paypal-api/checkout/orders/create-order-for-one-time-payment",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currencyCode: "COP",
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
@param {string} orderId - The id of the order to fetch.
@returns {Promise<object>} The order details.
@throws {Error} If the request fails.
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
Called by the SDK when the buyer approves the payment. Fetches the order details from the merchant server and shows the result.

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
Called by the SDK when the buyer cancels the Bre-B payment.

@function handleCancel
@param {object} data - Details about the cancelled payment.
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
Called by the SDK when the Bre-B payment fails with an error.

@function handleError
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

@param {{ text: string, type: "success" | "error" }} params - The message to show and whether it is a success or an error.
@returns {void}
*/
function showMessage({ text, type }) {
  const messageElement = document.querySelector("#message");
  messageElement.textContent = text;
  messageElement.className = `message ${type} show`;
}
