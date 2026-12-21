/**
Initializes the PayPal Web SDK for Scalapay, checks whether Scalapay is eligible
for the EUR currency, and sets up the Scalapay payment flow if it is. This
function is invoked by the SDK script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      testBuyerCountry: "FR", // France for Scalapay testing
      components: ["scalapay-payments"],
    });

    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "EUR",
    });

    const isScalapayEligible = paymentMethods.isEligible("scalapay");

    if (isScalapayEligible) {
      configureScalapayPayment(sdkInstance);
    } else {
      showMessage({
        text: "Scalapay is not eligible. Please ensure your buyer country is France and currency is EUR.",
        type: "error",
      });
      console.error("Scalapay is not eligible");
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
Creates the Scalapay one-time payment session, renders the payment fields, and
wires up the Scalapay button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureScalapayPayment(sdkInstance) {
  try {
    const scalapayCheckout = sdkInstance.createScalapayOneTimePaymentSession({
      createOrder: () => createOrderWithPhone(validatePhoneFields()),
      onApprove: handleApprove,
      onCancel: handleCancel,
      onError: handleError,
    });

    configurePaymentFields(scalapayCheckout);
    configureButtonHandler(scalapayCheckout);
  } catch (error) {
    console.error("Error setting up Scalapay payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the full name and email payment fields and mounts them in the page.

@param {object} scalapayCheckout - The Scalapay payment session.
@returns {void}
*/
function configurePaymentFields(scalapayCheckout) {
  const fullNameField = scalapayCheckout.createPaymentFields({
    type: "name",
    value: "",
    style: {
      variables: {
        textColor: "#333333",
        colorTextPlaceholder: "#999999",
        fontFamily: "Verdana, sans-serif",
        fontSizeBase: "14px",
      },
    },
  });

  const emailField = scalapayCheckout.createPaymentFields({
    type: "email",
    value: "",
    style: {
      variables: {
        textColor: "#333333",
        colorTextPlaceholder: "#999999",
        fontFamily: "Verdana, sans-serif",
        fontSizeBase: "14px",
      },
    },
  });

  document.querySelector("#scalapay-full-name").append(fullNameField);
  document.querySelector("#scalapay-email").append(emailField);
}

/**
Shows the phone fields and the Scalapay button. When clicked, validates the
phone and payment fields and starts the payment flow.

@param {object} scalapayCheckout - The Scalapay payment session.
@returns {void}
*/
function configureButtonHandler(scalapayCheckout) {
  const scalapayButton = document.querySelector("#scalapay-button");
  scalapayButton.removeAttribute("hidden");
  document.querySelector("#phone-fields").removeAttribute("hidden");

  scalapayButton.addEventListener("click", async () => {
    try {
      validatePhoneFields();
      const isValid = await scalapayCheckout.validate();

      if (isValid) {
        await scalapayCheckout.start();
      } else {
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
Reads the phone country code and national number from the page and checks
that both are filled in.

@returns {{ phoneCountryCode: string, phoneNationalNumber: string }} The trimmed phone values.
@throws {Error} If the phone country code or national number is missing.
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
    throw new Error(`The following fields are required: ${errors.join(", ")}`);
  }

  return { phoneCountryCode, phoneNationalNumber };
}

/**
Called by the SDK's `createOrder` callback when the buyer clicks the Scalapay
button. Asks the merchant server to create a EUR order and attaches the
buyer's phone number to it.

@async
@param {{ phoneCountryCode: string, phoneNationalNumber: string }} phoneData - The validated phone details.
@returns {Promise<{ orderId: string, phone: { nationalNumber: string, countryCode: string } }>} The order id and phone details.
@throws {Error} If the order could not be created.
*/
async function createOrderWithPhone(phoneData) {
  try {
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
@param {string} orderId - The id of the order to fetch.
@returns {Promise<object>} The order details.
@throws {Error} If the order details could not be fetched.
*/
async function getOrder(orderId) {
  const response = await fetch(`/paypal-api/checkout/orders/${orderId}`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error("Failed to fetch order details");
  }

  return response.json();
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
  } catch {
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
  const response = await fetch("/paypal-api/auth/browser-safe-client-id", {
    headers: { "Content-Type": "application/json" },
  });

  if (!response.ok) {
    throw new Error("Failed to fetch client id");
  }

  const { clientId } = await response.json();
  return clientId;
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
