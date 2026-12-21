/**
Initializes the PayPal Web SDK, checks whether DOKU is eligible, and sets up the DOKU payment fields and button if it is. This function is invoked by the SDK script tag's "onload" event.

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
      testBuyerCountry: "ID",
      components: ["doku-payments"],
    });
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "IDR",
    });
    const isEligible = paymentMethods.isEligible("doku");
    if (isEligible) {
      configureAPMPayment(sdkInstance);
    } else {
      showMessage({
        text: "DOKU is not eligible. Please ensure your buyer country is Indonesia and currency is IDR.",
        type: "error",
      });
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
Creates the DOKU one-time payment session, sets up its payment fields and button, and starts the payment when the buyer clicks the button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureAPMPayment(sdkInstance) {
  try {
    const apmCheckout = sdkInstance.createDOKUOneTimePaymentSession({
      /**
      Called by the SDK when the buyer clicks the DOKU button. Creates the order with the buyer's details attached.

      @function createOrder
      @returns {Promise<object>} The newly created order.
      */
      createOrder: () => createOrderWithPhone(validatePhoneFields()),
      onApprove: handleApprove,
      onCancel: handleCancel,
      onError: handleError,
    });
    configurePaymentFields(apmCheckout);
    configureButtonHandler(apmCheckout);
  } catch (error) {
    console.error("Error setting up payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the DOKU payment fields for the buyer and mounts them on the page.

@param {object} apmCheckout - The DOKU payment session.
@returns {void}
*/
function configurePaymentFields(apmCheckout) {
  const fullNameField = apmCheckout.createPaymentFields({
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
  const emailField = apmCheckout.createPaymentFields({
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
  document.querySelector("#doku-full-name").append(fullNameField);
  document.querySelector("#doku-email").append(emailField);
}

/**
Shows the DOKU button. When the buyer clicks it, validates the payment fields and starts the payment session.

@param {object} apmCheckout - The DOKU payment session.
@returns {void}
*/
function configureButtonHandler(apmCheckout) {
  const apmButton = document.querySelector("#doku-button");
  apmButton.removeAttribute("hidden");
  document.querySelector("#phone-fields").removeAttribute("hidden");
  apmButton.addEventListener("click", async () => {
    try {
      validatePhoneFields();
      const isValid = await apmCheckout.validate();
      if (isValid) {
        await apmCheckout.start();
      } else {
        showMessage({
          text: "Please fill in all required fields correctly.",
          type: "error",
        });
      }
    } catch (error) {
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
  if (errors.length > 0)
    throw new Error(`The following fields are required: ${errors.join(", ")}`);
  return { phoneCountryCode, phoneNationalNumber };
}

/**
Creates the order for the DOKU payment with the buyer's phone number attached. Used as the createOrder callback of the payment session.

@async
@param {{ phoneCountryCode: string, phoneNationalNumber: string }} phoneData - The phone number entered by the buyer.
@returns {Promise<{ orderId: string, phone: { nationalNumber: string, countryCode: string } }>} The id of the new order and the buyer's phone number.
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
          currencyCode: "IDR",
          processingInstruction: "ORDER_COMPLETE_ON_PAYMENT_APPROVAL",
        }),
      },
    );
    if (!response.ok) throw new Error("Failed to create order");
    const { id } = await response.json();
    return {
      orderId: id,
      phone: {
        nationalNumber: phoneData.phoneNationalNumber,
        countryCode: phoneData.phoneCountryCode,
      },
    };
  } catch (error) {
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
  const response = await fetch(`/paypal-api/checkout/orders/${orderId}`, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
  });
  if (!response.ok) throw new Error("Failed to fetch order details");
  return response.json();
}

/**
Called by the SDK when the buyer approves the payment. Fetches the order details from the merchant server and shows the result.

@async
@function handleApprove
@param {{ orderId: string }} data - The approved order.
@returns {Promise<void>}
*/
async function handleApprove(data) {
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
Called by the SDK when the buyer cancels the DOKU payment.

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
Called by the SDK when the DOKU payment fails with an error.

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
  const response = await fetch("/paypal-api/auth/browser-safe-client-id", {
    headers: { "Content-Type": "application/json" },
  });
  if (!response.ok) throw new Error("Failed to fetch client id");
  const { clientId } = await response.json();
  return clientId;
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
