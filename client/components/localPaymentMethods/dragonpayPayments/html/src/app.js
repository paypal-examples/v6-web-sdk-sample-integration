/**
Dragonpay One-Time Payment Integration

This module handles Dragonpay payment processing using PayPal's v6 Web SDK.
Dragonpay requires full name, email, and phone number fields with popup-based payment confirmation.
*/

/**
Initializes the PayPal Web SDK, checks whether Dragonpay is eligible, and sets up the Dragonpay payment fields and button if it is. This function is invoked by the SDK script tag's "onload" event.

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
    // Fetch browser-safe client ID from server
    const clientId = await getBrowserSafeClientId();

    const testBuyerCountry = "PH"; // Philippines
    const currencyCode = "PHP"; // Dragonpay uses PHP

    // Initialize PayPal SDK instance with Dragonpay components
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      components: ["dragonpay-payments"],
      testBuyerCountry: testBuyerCountry,
    });

    console.log("PayPal SDK initialized successfully");

    // Check if Dragonpay is eligible for the currency
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: currencyCode,
    });

    const isDragonpayEligible = paymentMethods.isEligible("dragonpay");

    if (!isDragonpayEligible) {
      showMessage({
        text: "Dragonpay is not eligible for the selected currency (PHP)",
        type: "error",
      });
      return;
    }

    // Setup Dragonpay payment flow
    await configureDragonpayPayment(sdkInstance, currencyCode);
  } catch (error) {
    console.error("Error initializing PayPal SDK:", error);
    showMessage({
      text: "Failed to initialize payment system. Please try again.",
      type: "error",
    });
  }
}

/**
Creates the order for the Dragonpay payment with the buyer's phone number attached. Used as the createOrder callback of the payment session.

@async
@param {string} currencyCode - The currency code of the order.
@param {{ phoneCountryCode: string, phoneNationalNumber: string }} phoneData - The phone number entered by the buyer.
@returns {Promise<{ orderId: string, phone: { nationalNumber: string, countryCode: string } }>} The id of the new order and the buyer's phone number.
@throws {Error} If the order could not be created.
*/
async function createDragonpayOrder(currencyCode, phoneData) {
  try {
    console.log("Creating PayPal order for Dragonpay...");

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

    // Return order session options with phone data
    return {
      orderId,
      phone: {
        nationalNumber: phoneData.phoneNationalNumber,
        countryCode: phoneData.phoneCountryCode,
      },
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
Creates the Dragonpay one-time payment session, sets up its payment fields and button, and starts the payment when the buyer clicks the button.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@param {string} currencyCode - The currency code of the order.
@returns {Promise<void>}
*/
async function configureDragonpayPayment(sdkInstance, currencyCode) {
  // Create Dragonpay payment session
  const dragonpayCheckout = sdkInstance.createDragonpayOneTimePaymentSession({
    /**
    Called by the SDK when the buyer clicks the Dragonpay button. Creates the order with the buyer's details attached.

    @function createOrder
    @returns {Promise<object>} The newly created order.
    */
    createOrder: () =>
      createDragonpayOrder(currencyCode, validatePhoneNumber()),
    /**
    Called by the SDK when the buyer approves the payment. Fetches the order details from the merchant server and shows the result.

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
    Called by the SDK when the buyer cancels the Dragonpay payment.

    @function onCancel
    @param {object} data - Details about the cancelled payment.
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
    Called by the SDK when the Dragonpay payment fails with an error.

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
  const fullnameField = dragonpayCheckout.createPaymentFields({
    type: "name",
  });

  const fullnameContainer = document.querySelector("#dragonpay-full-name");
  fullnameContainer.append(fullnameField);

  // Create and render email field
  const emailField = dragonpayCheckout.createPaymentFields({
    type: "email",
  });

  const emailContainer = document.querySelector("#dragonpay-email");
  emailContainer.append(emailField);

  // Show the phone number fields
  document.querySelector("#phone-fields").removeAttribute("hidden");

  // Setup button click handler
  const dragonpayButton = document.querySelector("#dragonpay-button");
  dragonpayButton.removeAttribute("hidden");

  dragonpayButton.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate phone number fields
      validatePhoneNumber();

      // Validate the payment fields
      const valid = await dragonpayCheckout.validate();

      if (valid) {
        console.log("Validation successful, starting payment flow...");
        // Start payment with popup presentation and phone data
        await dragonpayCheckout.start();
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
Checks that the buyer entered a phone country code and a national number.

@returns {{ phoneCountryCode: string, phoneNationalNumber: string }} The trimmed phone number parts.
@throws {Error} If a phone field is empty.
*/
function validatePhoneNumber() {
  const phoneCountryCode = document
    .querySelector("#phone-country-code")
    .value.trim();
  const phoneNationalNumber = document
    .querySelector("#phone-national-number")
    .value.trim();

  const errors = [];

  if (!phoneCountryCode) errors.push("Phone Country Code");
  if (!phoneNationalNumber) errors.push("Phone National Number");

  if (errors.length > 0) {
    const errorMessage = `The following fields are required: ${errors.join(", ")}`;
    throw new Error(errorMessage);
  }

  return {
    phoneCountryCode,
    phoneNationalNumber,
  };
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
