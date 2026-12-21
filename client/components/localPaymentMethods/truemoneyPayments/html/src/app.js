/**
Initializes the PayPal Web SDK, checks whether TrueMoney is eligible for the
buyer, and sets up the TrueMoney payment if it is. Called when the SDK
script loads.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      testBuyerCountry: "TH", // TrueMoney testing
      components: ["truemoney-payments"],
    });

    // Check if TrueMoney is eligible
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "THB",
    });

    const isTrueMoneyEligible = paymentMethods.isEligible("truemoney");

    if (isTrueMoneyEligible) {
      configureTrueMoneyPayment(sdkInstance);
    } else {
      showMessage({
        text: "TrueMoney is not eligible. Please ensure your buyer country is TH and currency is THB.",
        type: "error",
      });
      console.error("TrueMoney is not eligible");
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
Creates the TrueMoney one-time payment session, then sets up its payment
fields and button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureTrueMoneyPayment(sdkInstance) {
  try {
    // Create TrueMoney checkout session
    const checkout = sdkInstance.createTruemoneyOneTimePaymentSession({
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
    console.error("Error setting up TrueMoney payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the buyer's payment fields and mounts them into the page.

@param {object} checkout - The TrueMoney payment session.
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
  document.querySelector("#truemoney-full-name").append(fullNameField);
  document.querySelector("#truemoney-email").append(emailField);
}

/**
Shows the payment button. When the buyer clicks it, validates the phone and
payment fields and starts the payment session if they are valid.

@param {object} checkout - The TrueMoney payment session.
@returns {void}
*/
function configureButtonHandler(checkout) {
  const button = document.querySelector("#truemoney-button");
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
Reads the phone number fields and checks that both are filled in.

@returns {{ phoneCountryCode: string, phoneNationalNumber: string }} The trimmed phone country code and national number.
@throws {Error} If either field is empty.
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
Called by the SDK when the buyer clicks the button. Asks the merchant server
to create the order, then returns its id with the buyer's phone number.

@async
@function createOrderWithPhone
@param {{ phoneCountryCode: string, phoneNationalNumber: string }} phoneData - The phone details from validatePhoneFields().
@returns {Promise<{ orderId: string, phone: { nationalNumber: string, countryCode: string } }>} The order id and phone details for the session.
@throws {Error} If the order could not be created.
*/
async function createOrderWithPhone(phoneData) {
  try {
    console.log("Creating PayPal order for TrueMoney...");

    const response = await fetch(
      "/paypal-api/checkout/orders/create-order-for-one-time-payment",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currencyCode: "THB",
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
