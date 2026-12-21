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
      testBuyerCountry: "PT", // Portugal for MBWay testing
      components: ["mbway-payments"],
    });

    // Check if MBWay is eligible
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "EUR",
    });

    const isMBWayEligible = paymentMethods.isEligible("mbway");

    if (isMBWayEligible) {
      configureMBWayPayment(sdkInstance);
    } else {
      showMessage({
        text: "MBWay is not eligible. Please ensure your buyer country is Portugal and currency is EUR.",
        type: "error",
      });
      console.error("MBWay is not eligible");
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
function configureMBWayPayment(sdkInstance) {
  try {
    // Create MBWay checkout session
    const mbwayCheckout = sdkInstance.createMbWayOneTimePaymentSession({
      createOrder: () => createOrderWithPhone(validatePhoneFields()),
      onApprove: handleApprove,
      onCancel: handleCancel,
      onError: handleError,
    });

    // Setup payment fields
    configurePaymentFields(mbwayCheckout);

    // Setup button click handler
    configureButtonHandler(mbwayCheckout);
  } catch (error) {
    console.error("Error setting up MBWay payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the payment fields for the session and mounts them in the page.

@param {object} mbwayCheckout - The one-time payment session.
@returns {void}
*/
function configurePaymentFields(mbwayCheckout) {
  // Create payment field for full name with optional prefill
  const fullNameField = mbwayCheckout.createPaymentFields({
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
  const emailField = mbwayCheckout.createPaymentFields({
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
  document.querySelector("#mbway-full-name").append(fullNameField);
  document.querySelector("#mbway-email").append(emailField);
}

/**
Shows the payment button. When the buyer clicks it, validates the form and starts the payment session.

@param {object} mbwayCheckout - The one-time payment session.
@returns {void}
*/
function configureButtonHandler(mbwayCheckout) {
  const mbwayButton = document.querySelector("#mbway-button");
  mbwayButton.removeAttribute("hidden");

  document.querySelector("#phone-fields").removeAttribute("hidden");

  mbwayButton.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate phone fields first
      validatePhoneFields();

      // Validate the payment fields (name and email)
      const isValid = await mbwayCheckout.validate();

      if (isValid) {
        console.log("Validation successful, starting payment flow...");

        // Start payment flow with popup mode and phone data
        await mbwayCheckout.start();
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
Reads the phone number fields and throws if a required one is empty.

@returns {{ phoneCountryCode: string, phoneNationalNumber: string }} The trimmed phone number parts.
@throws {Error} If a required field is empty.
*/
function validatePhoneFields() {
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
Called by the SDK when the buyer clicks the payment button. Asks the merchant server to create the order and attaches the buyer's phone number.

@async
@function createOrderWithPhone
@param {{ phoneCountryCode: string, phoneNationalNumber: string }} phoneData - The phone number entered by the buyer.
@returns {Promise<{ orderId: string, phone: { nationalNumber: string, countryCode: string } }>} The order id and the buyer's phone number.
@throws {Error} If the order could not be created.
*/
async function createOrderWithPhone(phoneData) {
  try {
    console.log("Creating PayPal order for MBWay...");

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

    // Return session options with orderId and phone data
    return {
      orderId: id,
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
Fetches the details of an order from the merchant server. Called after the buyer approves the payment.

@async
@param {string} orderId - The order id.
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
Called by the SDK when the buyer approves the payment. Fetches the order details and shows a success message.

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
Called by the SDK when the buyer closes the checkout without approving the payment.

@function handleCancel
@param {{ orderId?: string }} data - Details about the cancelled checkout.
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
Called by the SDK when an error occurs during the payment.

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
Shows a message to the buyer in the page's `#message` element. Setting `type` also styles the message.

@param {{ text: string, type: string }} params - The message text and its style, such as `"success"` or `"error"`.
@returns {void}
*/
function showMessage({ text, type }) {
  const messageElement = document.querySelector("#message");
  messageElement.textContent = text;
  messageElement.className = `message ${type} show`;
}
