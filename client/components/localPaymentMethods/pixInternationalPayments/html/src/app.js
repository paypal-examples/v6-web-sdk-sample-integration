/**
Initializes the PayPal Web SDK for Pix International, checks whether Pix
International is eligible for the BRL currency, and sets up the Pix
International payment session if it is. This function is invoked by the SDK
script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      testBuyerCountry: "BR", // Brazil for Pix International testing
      components: ["pix-international-payments"],
    });

    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "BRL",
    });

    const isPixInternationalEligible =
      paymentMethods.isEligible("pix_international");

    if (isPixInternationalEligible) {
      configurePixInternationalPayment(sdkInstance);
    } else {
      showMessage({
        text: "Pix International is not eligible. Please ensure your buyer country is Brazil and currency is BRL.",
        type: "error",
      });
      console.error("Pix International is not eligible");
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
Creates the Pix International one-time payment session, renders the payment
fields, and wires up the Pix International button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configurePixInternationalPayment(sdkInstance) {
  try {
    const pixInternationalCheckout =
      sdkInstance.createPixInternationalOneTimePaymentSession({
        createOrder: () => createOrderWithTaxInfo(validateTaxInfo()),
        onApprove: handleApprove,
        onCancel: handleCancel,
        onError: handleError,
      });

    configurePaymentFields(pixInternationalCheckout);
    configureButtonHandler(pixInternationalCheckout);
  } catch (error) {
    console.error("Error setting up Pix International payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the full name and email payment fields and mounts them in the page.

@param {object} pixInternationalCheckout - The Pix International payment session.
@returns {void}
*/
function configurePaymentFields(pixInternationalCheckout) {
  const fullNameField = pixInternationalCheckout.createPaymentFields({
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

  const emailField = pixInternationalCheckout.createPaymentFields({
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

  document.querySelector("#pix-international-full-name").append(fullNameField);
  document.querySelector("#pix-international-email").append(emailField);
}

/**
Shows the tax fields and the Pix International button. When clicked, validates
the tax and payment fields and starts the payment flow.

@param {object} pixInternationalCheckout - The Pix International payment session.
@returns {void}
*/
function configureButtonHandler(pixInternationalCheckout) {
  const pixInternationalButton = document.querySelector(
    "#pix-international-button",
  );
  pixInternationalButton.removeAttribute("hidden");
  document.querySelector("#tax-fields").removeAttribute("hidden");

  pixInternationalButton.addEventListener("click", async () => {
    try {
      validateTaxInfo();
      const isValid = await pixInternationalCheckout.validate();

      if (isValid) {
        await pixInternationalCheckout.start();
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
Reads the tax ID and tax ID type from the page and checks that both are filled
in.

@returns {{ taxId: string, taxIdType: string }} The trimmed tax values.
@throws {Error} If the tax ID or tax ID type is missing.
*/
function validateTaxInfo() {
  const taxId = document.querySelector("#tax-id").value.trim();
  const taxIdType = document.querySelector("#tax-id-type").value.trim();

  const errors = [];
  if (!taxId) errors.push("Tax ID");
  if (!taxIdType) errors.push("Tax ID Type");

  if (errors.length > 0) {
    throw new Error(`The following fields are required: ${errors.join(", ")}`);
  }

  return { taxId, taxIdType };
}

/**
Called by the SDK's `createOrder` callback when the buyer clicks the Pix
International button. Asks the merchant server to create a BRL order and
attaches the buyer's tax information to it.

@async
@param {{ taxId: string, taxIdType: string }} taxInfo - The validated tax details.
@returns {Promise<{ orderId: string, taxInfo: { taxId: string, taxIdType: string } }>} The order id and tax details.
@throws {Error} If the order could not be created.
*/
async function createOrderWithTaxInfo(taxInfo) {
  try {
    const response = await fetch(
      "/paypal-api/checkout/orders/create-order-for-one-time-payment",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currencyCode: "BRL",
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
      taxInfo: {
        taxId: taxInfo.taxId,
        taxIdType: taxInfo.taxIdType,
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
