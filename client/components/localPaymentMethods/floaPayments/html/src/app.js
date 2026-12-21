/**
Initializes the PayPal Web SDK, checks whether Floa is eligible, and sets up the Floa payment fields and button if it is. This function is invoked by the SDK script tag's "onload" event.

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
      testBuyerCountry: "FR", // France for Floa testing
      components: ["floa-payments"],
    });

    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "EUR",
    });

    const isFloaEligible = paymentMethods.isEligible("floa_pay");

    if (isFloaEligible) {
      configureFloaPayment(sdkInstance);
    } else {
      showMessage({
        text: "Floa is not eligible. Please ensure your buyer country is France and currency is EUR.",
        type: "error",
      });
      console.error("Floa is not eligible");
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
Creates the Floa one-time payment session, sets up its payment fields and button, and starts the payment when the buyer clicks the button.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureFloaPayment(sdkInstance) {
  try {
    const floaCheckout = sdkInstance.createFloaOneTimePaymentSession({
      /**
      Called by the SDK when the buyer clicks the Floa button. Creates the order with the buyer's details attached.

      @function createOrder
      @returns {Promise<object>} The newly created order.
      */
      createOrder: () => createOrderWithFormData(validateExtraFields()),
      onApprove: handleApprove,
      onCancel: handleCancel,
      onError: handleError,
    });

    configurePaymentFields(floaCheckout);
    configureButtonHandler(floaCheckout);
  } catch (error) {
    console.error("Error setting up Floa payment:", error);
    showMessage({
      text: "Failed to setup payment. Please refresh the page.",
      type: "error",
    });
  }
}

/**
Creates the Floa payment fields for the buyer and mounts them on the page.

@param {object} floaCheckout - The Floa payment session.
@returns {void}
*/
function configurePaymentFields(floaCheckout) {
  const fullNameField = floaCheckout.createPaymentFields({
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

  document.querySelector("#floa-full-name").append(fullNameField);
}

/**
Shows the Floa button. When the buyer clicks it, validates the payment fields and starts the payment session.

@param {object} floaCheckout - The Floa payment session.
@returns {void}
*/
function configureButtonHandler(floaCheckout) {
  const floaButton = document.querySelector("#floa-button");
  floaButton.removeAttribute("hidden");
  document.querySelector("#floa-extra-fields").removeAttribute("hidden");

  floaButton.addEventListener("click", async () => {
    try {
      validateExtraFields();
      const isValid = await floaCheckout.validate();

      if (isValid) {
        await floaCheckout.start();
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
Checks that the buyer entered a date of birth and a number of installments.

@returns {{ dateOfBirth: string, numberOfInstallments: number }} The date of birth, and the number of installments as a number.
@throws {Error} If a field is empty.
*/
function validateExtraFields() {
  const dateOfBirth = document.querySelector("#date-of-birth").value.trim();
  const numberOfInstallments = document
    .querySelector("#number-of-installments")
    .value.trim();

  const errors = [];
  if (!dateOfBirth) errors.push("Date of Birth");
  if (!numberOfInstallments) errors.push("Number of Installments");

  if (errors.length > 0) {
    throw new Error(`The following fields are required: ${errors.join(", ")}`);
  }

  return {
    dateOfBirth,
    numberOfInstallments: Number(numberOfInstallments),
  };
}

/**
Creates the order for the Floa payment with the buyer's extra details attached. Used as the createOrder callback of the payment session.

@async
@param {{ dateOfBirth: string, numberOfInstallments: number }} formData - The extra details entered by the buyer.
@returns {Promise<{ orderId: string, dateOfBirth: string, numberOfInstallments: number }>} The id of the new order and the buyer's details.
@throws {Error} If the order could not be created.
*/
async function createOrderWithFormData(formData) {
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
      dateOfBirth: formData.dateOfBirth,
      numberOfInstallments: formData.numberOfInstallments,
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
  } catch {
    showMessage({
      text: "Transaction successful but failed to fetch order details.",
      type: "error",
    });
  }
}

/**
Called by the SDK when the buyer cancels the Floa payment.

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
Called by the SDK when the Floa payment fails with an error.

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

  if (!response.ok) {
    throw new Error("Failed to fetch client id");
  }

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
