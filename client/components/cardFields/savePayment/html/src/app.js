/**
Initializes the PayPal Web SDK and creates the card fields session for saving
a payment method when advanced cards are eligible. This function is invoked by
the SDK script tag's "onload" event.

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
Creates the card fields for saving a payment method, mounts them on the page,
and submits the card when the save button is clicked.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {Promise<void>}
*/
async function configureCardFields(sdkInstance) {
  const cardFieldsInstance = sdkInstance.createCardFieldsSavePaymentSession();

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

  const payButton = document.querySelector("#save-payment-method-button");
  payButton.removeAttribute("hidden");
  payButton.addEventListener("click", () => onPayClick(cardFieldsInstance));
}

/**
Creates a vault setup token, submits the card details against it, and creates
a payment token when the submission succeeds.

@async
@param {object} cardFieldsInstance - The session returned by `sdkInstance.createCardFieldsSavePaymentSession()`.
@returns {Promise<void>}
*/
async function onPayClick(cardFieldsInstance) {
  try {
    const { vaultSetupToken } = await createVaultSetupToken();

    const { data, state } = await cardFieldsInstance.submit(vaultSetupToken);

    switch (state) {
      case "succeeded": {
        const paymentToken = await createPaymentToken({
          vaultSetupToken,
        });
        console.log("Payment method saved", paymentToken);
        console.log("vault setup token:", vaultSetupToken);

        renderAlert({
          type: "success",
          message: "Payment method saved!",
        });
        break;
      }
      case "canceled": {
        renderAlert({
          type: "warning",
          message: "Save payment flow canceled.",
        });
        break;
      }
      case "failed": {
        // Validation or processing failure. data.message may be present
        console.error("Card submission failed", data);
        renderAlert({
          type: "danger",
          message: `Validation or processing failure: ${data.message ?? ""}`,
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
    console.error("Payment flow error", error);
    // TODO: Show generic error and allow retry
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
Asks the merchant server to create a vault setup token for saving a card.

@async
@returns {Promise<{ vaultSetupToken: string }>} The vault setup token.
@throws {Error} If the token could not be created.
*/
async function createVaultSetupToken() {
  const response = await fetch(
    "/paypal-api/vault/create-setup-token-for-card-save-payment",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    },
  );
  if (!response.ok) {
    throw new Error("Failed to create vault setup token");
  }
  const { id } = await response.json();

  return { vaultSetupToken: id };
}

/**
Asks the merchant server to create a payment token from a vault setup token
that the buyer has approved.

@async
@param {{ vaultSetupToken: string }} params
@returns {Promise<object>} The payment token.
@throws {Error} If the payment token could not be created.
*/
async function createPaymentToken({ vaultSetupToken }) {
  const response = await fetch(`/paypal-api/vault/payment-token/create`, {
    body: JSON.stringify({ vaultSetupToken }),
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
  });
  if (!response.ok) {
    throw new Error("Failed to create payment token");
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
