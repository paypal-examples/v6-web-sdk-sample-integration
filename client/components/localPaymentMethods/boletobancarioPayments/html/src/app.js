/**
Boleto Bancario One-Time Payment Integration

This module handles Boleto Bancario payment processing using PayPal's v6 Web SDK.
Boleto Bancario requires full name and email fields and uses popup-based payment confirmation.
*/

/**
Initializes the PayPal Web SDK, checks whether Boleto Bancario is eligible, and sets up the Boleto Bancario payment fields and button if it is. This function is invoked by the SDK script tag's "onload" event.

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

    const testBuyerCountry = "BR"; // Brazil
    const currencyCode = "BRL"; // Boleto Bancario uses BRL

    // Initialize PayPal SDK instance with Boleto Bancario components
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      components: ["boletobancario-payments"],
      testBuyerCountry: testBuyerCountry,
    });

    console.log("PayPal SDK initialized successfully");

    // Check if Boleto Bancario is eligible for the currency
    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: currencyCode,
    });

    const isBoletobancarioEligible =
      paymentMethods.isEligible("boletobancario");

    if (!isBoletobancarioEligible) {
      showMessage({
        text: "Boleto Bancario is not eligible for the selected currency (BRL)",
        type: "error",
      });
      return;
    }

    // Setup Boleto Bancario payment flow
    await configureBoletobancarioPayment(sdkInstance, currencyCode);
  } catch (error) {
    console.error("Error initializing PayPal SDK:", error);
    showMessage({
      text: "Failed to initialize payment system. Please try again.",
      type: "error",
    });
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
Creates the Boleto Bancario one-time payment session, sets up its payment fields and button, and starts the payment when the buyer clicks the button.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@param {string} currencyCode - The currency code of the order.
@returns {Promise<void>}
*/
async function configureBoletobancarioPayment(sdkInstance, currencyCode) {
  // Create Boleto Bancario payment session
  const boletobancarioCheckout =
    sdkInstance.createBoletobancarioOneTimePaymentSession({
      /**
      Called by the SDK when the buyer clicks the Boleto Bancario button. Creates the order with the buyer's details attached.

      @function createOrder
      @returns {Promise<object>} The newly created order.
      */
      createOrder: () =>
        createBoletobancarioOrder(currencyCode, validateBillingAddress()),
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
      Called by the SDK when the buyer cancels the Boleto Bancario payment.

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
      Called by the SDK when the Boleto Bancario payment fails with an error.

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
  const fullnameField = boletobancarioCheckout.createPaymentFields({
    type: "name",
  });

  const fullnameContainer = document.querySelector("#boletobancario-full-name");
  fullnameContainer.append(fullnameField);

  // Create and render email field
  const emailField = boletobancarioCheckout.createPaymentFields({
    type: "email",
  });

  const emailContainer = document.querySelector("#boletobancario-email");
  emailContainer.append(emailField);

  // Show the additional information fields
  document.querySelector("#custom-fields").removeAttribute("hidden");

  // Setup button click handler
  const boletobancarioButton = document.querySelector("#boletobancario-button");
  boletobancarioButton.removeAttribute("hidden");

  boletobancarioButton.addEventListener("click", async () => {
    try {
      console.log("Validating payment fields...");

      // Validate additional billing fields
      validateBillingAddress();

      // Validate the payment fields
      const valid = await boletobancarioCheckout.validate();

      if (valid) {
        console.log("Validation successful, starting payment flow...");
        // Start payment with popup presentation and billing data
        // Call the function to get the promise
        await boletobancarioCheckout.start();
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
Checks that the buyer entered the billing address and tax details.

@returns {{ addressLine1: string, addressLine2: string, adminArea1: string, adminArea2: string, postalCode: string, countryCode: string, taxId: string, taxIdType: string, expiryDate: string }} The trimmed values.
@throws {Error} If a field is empty.
*/
function validateBillingAddress() {
  const addressLine1 = document.querySelector("#address-line-1").value.trim();
  const addressLine2 = document.querySelector("#address-line-2").value.trim();
  const adminArea1 = document.querySelector("#admin-area-1").value.trim();
  const adminArea2 = document.querySelector("#admin-area-2").value.trim();
  const postalCode = document.querySelector("#postal-code").value.trim();
  const countryCode = document.querySelector("#country-code").value.trim();
  const taxId = document.querySelector("#tax-id").value.trim();
  const taxIdType = document.querySelector("#tax-id-type").value.trim();
  const expiryDate = document.querySelector("#expiry-date").value.trim();

  const errors = [];
  if (!addressLine1) errors.push("Address Line 1");
  if (!addressLine2) errors.push("Address Line 2");
  if (!adminArea1) errors.push("Admin Area 1");
  if (!adminArea2) errors.push("Admin Area 2");
  if (!postalCode) errors.push("Postal Code");
  if (!countryCode) errors.push("Country Code");
  if (!taxId) errors.push("Tax ID");
  if (!taxIdType) errors.push("Tax ID Type");
  if (!expiryDate) errors.push("Expiry Date");

  if (errors.length > 0) {
    const errorMessage = `The following fields are required: ${errors.join(", ")}`;
    throw new Error(errorMessage);
  }

  return {
    addressLine1,
    addressLine2,
    adminArea1,
    adminArea2,
    postalCode,
    countryCode,
    taxId,
    taxIdType,
    expiryDate,
  };
}

/**
Creates the order for the Boleto Bancario payment with the billing address and tax information attached. Used as the createOrder callback of the payment session.

@async
@param {string} currencyCode - The currency code of the order.
@param {object} billingData - The values returned by `validateBillingAddress()`.
@returns {Promise<{ orderId: string, billingAddress: object, taxInfo: object, expiryDate: string }>} The id of the new order and the billing data.
@throws {Error} If the order could not be created.
*/
async function createBoletobancarioOrder(currencyCode, billingData) {
  try {
    console.log("Creating PayPal order for Boleto Bancario...");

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

    // Return order session options with billing data
    return {
      orderId,
      billingAddress: {
        addressLine1: billingData.addressLine1,
        addressLine2: billingData.addressLine2,
        adminArea2: billingData.adminArea2,
        adminArea1: billingData.adminArea1,
        postalCode: billingData.postalCode,
        countryCode: billingData.countryCode,
      },
      taxInfo: {
        taxId: billingData.taxId,
        taxIdType: billingData.taxIdType,
      },
      expiryDate: billingData.expiryDate,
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
