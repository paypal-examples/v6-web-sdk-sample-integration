/**
Initializes the PayPal Web SDK for PagoEfectivo, checks whether PagoEfectivo is
eligible for the PEN currency, and sets up the PagoEfectivo payment session if
it is. This function is invoked by the SDK script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      testBuyerCountry: "PE", // Peru for PagoEfectivo testing
      components: ["pagoefectivo-payments"],
    });

    // Check if PagoEfectivo is eligible
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "PEN",
    });

    const isPagoefectivoEligible = paymentMethods.isEligible("pagoefectivo");

    if (isPagoefectivoEligible) {
      configurePagoefectivoPayment(sdkInstance);
    } else {
      showMessage({
        text: "PagoEfectivo is not eligible. Please ensure your buyer country is Peru and currency is PEN.",
        type: "error",
      });
      console.error("PagoEfectivo is not eligible");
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
Creates the PagoEfectivo one-time payment session, renders the payment fields,
and wires up the PagoEfectivo button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configurePagoefectivoPayment(sdkInstance) {
  try {
    // Create PagoEfectivo checkout session
    const checkout = sdkInstance.createPagoefectivoOneTimePaymentSession({
      createOrder: () => createOrderWithExtraData(validateExtraFields()),
      onApprove: handleApprove,
      onCancel: handleCancel,
      onError: handleError,
    });

    // Setup payment fields
    configurePaymentFields(checkout);

    // Setup button click handler
    configureButtonHandler(checkout);
  } catch (error) {
    console.error("Error setting up PagoEfectivo payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the full name and email payment fields and mounts them in the page.

@param {object} checkout - The PagoEfectivo payment session.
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
  document.querySelector("#pagoefectivo-full-name").append(fullNameField);
  document.querySelector("#pagoefectivo-email").append(emailField);
}

/**
Shows the extra fields and the PagoEfectivo button. When clicked, validates the
extra and payment fields and starts the payment flow.

@param {object} checkout - The PagoEfectivo payment session.
@returns {void}
*/
function configureButtonHandler(checkout) {
  const button = document.querySelector("#pagoefectivo-button");
  button.removeAttribute("hidden");

  document.querySelector("#extra-fields").removeAttribute("hidden");

  button.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate extra fields (phone + identification) first
      validateExtraFields();

      // Validate the payment fields (name and email)
      const isValid = await checkout.validate();

      if (isValid) {
        console.log("Validation successful, starting payment flow...");

        // Start payment flow with popup mode and extra data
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
Reads the phone and identification fields from the page and checks that all
of them are filled in.

@returns {{ phoneCountryCode: string, phoneNationalNumber: string, idType: string, idNumber: string }} The trimmed field values.
@throws {Error} If any of the required fields is missing.
*/
function validateExtraFields() {
  const phoneCountryCode = document
    .querySelector("#phone-country-code")
    .value.trim();
  const phoneNationalNumber = document
    .querySelector("#phone-national-number")
    .value.trim();
  const idType = document.querySelector("#id-type").value.trim();
  const idNumber = document.querySelector("#id-number").value.trim();

  const errors = [];
  if (!phoneCountryCode) errors.push("Phone Country Code");
  if (!phoneNationalNumber) errors.push("Phone National Number");
  if (!idType) errors.push("ID Type");
  if (!idNumber) errors.push("ID Number");

  if (errors.length > 0) {
    const errorMessage = `The following fields are required: ${errors.join(", ")}`;
    throw new Error(errorMessage);
  }

  return {
    phoneCountryCode,
    phoneNationalNumber,
    idType,
    idNumber,
  };
}

/**
Called by the SDK's `createOrder` callback when the buyer clicks the
PagoEfectivo button. Asks the merchant server to create a PEN order and
attaches the buyer's phone and identification to it.

@async
@param {{ phoneCountryCode: string, phoneNationalNumber: string, idType: string, idNumber: string }} extraData - The validated extra fields.
@returns {Promise<{ orderId: string, phone: { nationalNumber: string, countryCode: string }, identification: { type: string, idNumber: string } }>} The order id with the phone and identification details.
@throws {Error} If the order could not be created.
*/
async function createOrderWithExtraData(extraData) {
  try {
    console.log("Creating PayPal order for PagoEfectivo...");

    const response = await fetch(
      "/paypal-api/checkout/orders/create-order-for-one-time-payment",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currencyCode: "PEN",
          processingInstruction: "ORDER_COMPLETE_ON_PAYMENT_APPROVAL",
        }),
      },
    );

    if (!response.ok) {
      throw new Error("Failed to create order");
    }

    const { id } = await response.json();
    console.log("Order created with ID:", id);

    // Return session options with orderId, phone, and identification
    return {
      orderId: id,
      phone: {
        nationalNumber: extraData.phoneNationalNumber,
        countryCode: extraData.phoneCountryCode,
      },
      identification: {
        type: extraData.idType,
        idNumber: extraData.idNumber,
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
