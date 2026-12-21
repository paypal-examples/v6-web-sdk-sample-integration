/**
Initializes the PayPal Web SDK and creates the card fields session when
advanced cards are eligible. This function is invoked by the SDK script tag's
"onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      components: ["card-fields"],
    });

    const paymentMethods = await sdkInstance.findEligibleMethods();

    const isCardFieldsEligible = paymentMethods.isEligible("advanced_cards");
    if (isCardFieldsEligible) {
      configureCardFields(sdkInstance);
    }
  } catch (error) {
    renderAlert({
      type: "danger",
      message: "Failed to initialize the PayPal Web SDK",
    });
    console.error(error);
  }
}

/**
Creates the card number, expiry, CVV, and name fields, mounts them on the
page, and submits the card when the pay button is clicked.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configureCardFields(sdkInstance) {
  const cardFieldsInstance =
    sdkInstance.createCardFieldsOneTimePaymentSession();

  const numberField = cardFieldsInstance.createCardFieldsComponent({
    type: "number",
    placeholder: "Card Number",
  });

  const expiryField = cardFieldsInstance.createCardFieldsComponent({
    type: "expiry",
    placeholder: "MM/YY",
  });

  const cvvField = cardFieldsInstance.createCardFieldsComponent({
    type: "cvv",
    placeholder: "CVV",
  });

  const nameField = cardFieldsInstance.createCardFieldsComponent({
    type: "name",
    placeholder: "Name",
  });

  document.querySelector("#paypal-card-fields-number").append(numberField);
  document.querySelector("#paypal-card-fields-cvv").append(cvvField);
  document.querySelector("#paypal-card-fields-expiry").append(expiryField);
  document.querySelector("#paypal-card-fields-name").append(nameField);

  const payButton = document.querySelector("#pay-button");
  payButton.removeAttribute("hidden");
  payButton.addEventListener("click", () => onPayClick(cardFieldsInstance));
}

/**
Creates an order, submits the card details with 3D Secure, and captures the
order when the submission succeeds.

@async
@param {object} cardFieldsInstance - The session returned by `sdkInstance.createCardFieldsOneTimePaymentSession()`.
@returns {Promise<void>}
*/
async function onPayClick(cardFieldsInstance) {
  try {
    const { orderId } = await createOrder();

    const { data, state } = await cardFieldsInstance.submit(orderId, {
      billingAddress: {
        countryCode: "US",
      },
    });

    switch (state) {
      case "succeeded": {
        const orderData = await captureOrder({
          orderId,
        });

        renderAlert({
          type: "success",
          message: "Order successfully captured!",
        });
        console.log("Capture result", orderData);
        break;
      }
      case "canceled": {
        // Buyer dismissed 3DS modal or canceled the flow
        renderAlert({
          type: "warning",
          message: "Payment canceled.",
        });
        break;
      }
      case "failed": {
        // Validation or processing failure
        console.error("Card submission failed", data);

        const { message = "", liabilityShift } = data;
        renderAlert({
          type: "danger",
          message: liabilityShift
            ? `Payment failed 3D Secure check: "liabilityShift: ${liabilityShift}"`
            : `Validation or processing failure: ${message}`,
        });
        break;
      }
      default: {
        // Future-proof for other states (e.g., pending)
        console.warn("Unhandled submit state", state, data);
      }
    }
  } catch (error) {
    renderAlert({
      type: "danger",
      message: `Payment flow error: ${error.message}`,
    });
  }
}

/**
Fetches the browser-safe client id from the merchant server.

@async
@returns {Promise<string>} The client id used to create the SDK instance.
@throws {Error} If the request fails.
*/
async function getBrowserSafeClientId() {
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
}

/**
Asks the merchant server to create a card order that uses 3D Secure.

@async
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createOrder() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-card-one-time-payment-with-3ds",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    },
  );
  if (!response.ok) {
    throw new Error("Failed to create order");
  }
  const { id } = await response.json();

  return { orderId: id };
}

/**
Asks the merchant server to capture an approved order.

@async
@param {{ orderId: string }} params
@returns {Promise<object>} The capture result.
@throws {Error} If the order could not be captured.
*/
async function captureOrder({ orderId }) {
  const response = await fetch(
    `/paypal-api/checkout/orders/${orderId}/capture`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    },
  );
  if (!response.ok) {
    throw new Error("Failed to capture order");
  }
  const data = await response.json();

  return data;
}

/**
Shows a message in the page's `<alert-component>`.

@param {{ type: "success" | "info" | "warning" | "danger", message: string }} params
@returns {void}
*/
function renderAlert({ type, message }) {
  const alertComponentElement = document.querySelector("alert-component");
  if (!alertComponentElement) {
    return;
  }

  alertComponentElement.setAttribute("type", type);
  alertComponentElement.textContent = message;
}
