/**
Initializes the PayPal Web SDK, checks whether Airtel Kenya is eligible for KES
payments, and sets up the Airtel Kenya payment session. This function is
invoked by the SDK script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      testBuyerCountry: "KE", // Airtel Kenya testing
      components: ["airtelkenya-payments"],
    });

    // Check if Airtel Kenya is eligible
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "KES",
    });

    const isAirtelKenyaEligible = paymentMethods.isEligible("airtel_kenya");

    if (isAirtelKenyaEligible) {
      configureAirtelKenyaPayment(sdkInstance);
    } else {
      showMessage({
        text: "Airtel Kenya is not eligible. Please ensure your buyer country is KE and currency is KES.",
        type: "error",
      });
      console.error("Airtel Kenya is not eligible");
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
Creates the Airtel Kenya payment session and wires up its payment fields and
button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureAirtelKenyaPayment(sdkInstance) {
  try {
    // Create Airtel Kenya checkout session
    const checkout = sdkInstance.createAirtelKenyaOneTimePaymentSession({
      /**
      Called by the SDK when the buyer starts the payment. Validates the phone
      fields and creates the order with the phone details.

      @async
      @function createOrder
      @returns {Promise<{ orderId: string, phone: { nationalNumber: string, countryCode: string } }>} The order id and phone details.
      */
      createOrder: () => createOrderWithPhone(validatePhoneFields()),
      onApprove: handleApprove,
      onCancel: handleCancel,
      onError: handleError,
    });

    // Setup payment fields
    configurePaymentFields(checkout);

    // Setup button click handler
    configureButtonHandler(checkout);
  } catch (error) {
    console.error("Error setting up Airtel Kenya payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the name and email payment fields and mounts them on the page.

@param {object} checkout - The session returned by `sdkInstance.createAirtelKenyaOneTimePaymentSession()`.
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
  document.querySelector("#airtel-kenya-full-name").append(fullNameField);
  document.querySelector("#airtel-kenya-email").append(emailField);
}

/**
Validates the phone and payment fields and starts the payment when the button
is clicked.

@param {object} checkout - The session returned by `sdkInstance.createAirtelKenyaOneTimePaymentSession()`.
@returns {void}
*/
function configureButtonHandler(checkout) {
  const button = document.querySelector("#airtelkenya-button");
  button.removeAttribute("hidden");

  document.querySelector("#phone-fields").removeAttribute("hidden");

  button.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate phone fields first
      validatePhoneFields();

      // Validate the payment fields (name and email)
      const isValid = await checkout.validate();

      if (isValid) {
        console.log("Validation successful, starting payment flow...");

        // Start payment flow with popup mode and phone data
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
Reads and trims the phone fields, and checks that both are filled in.

@returns {{ phoneCountryCode: string, phoneNationalNumber: string }} The trimmed phone fields.
@throws {Error} If the country code or national number is empty.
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
Creates a PayPal order for a KES Airtel Kenya payment and returns it with the
buyer's phone details.

@async
@param {{ phoneCountryCode: string, phoneNationalNumber: string }} phoneData - The validated phone fields.
@returns {Promise<{ orderId: string, phone: { nationalNumber: string, countryCode: string } }>} The session options for the payment.
@throws {Error} If the order could not be created.
*/
async function createOrderWithPhone(phoneData) {
  try {
    console.log("Creating PayPal order for Airtel Kenya...");

    const response = await fetch(
      "/paypal-api/checkout/orders/create-order-for-one-time-payment",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currencyCode: "KES",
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
