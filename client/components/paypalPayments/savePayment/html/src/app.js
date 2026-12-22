/**
Initializes the PayPal Web SDK with a client token and sets up the PayPal
button for saving a payment method. This function is invoked by the SDK script
tag's "onload" event.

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
    const clientToken = await getBrowserSafeClientTokenRequest();
    const sdkInstance = await window.paypal.createInstance({
      clientToken,
      components: ["paypal-payments"],
      pageType: "checkout",
    });

    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "USD",
      paymentFlow: "VAULT_WITHOUT_PAYMENT",
    });

    if (paymentMethods.isEligible("paypal")) {
      configurePayPalButton(sdkInstance);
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
Callbacks for the PayPal save payment session.
*/
const paymentSessionOptions = {
  /**
  Called by the SDK when the buyer clicks the button. Asks the merchant server
  to create a vault setup token.

  @async
  @function createVaultSetupToken
  @returns {Promise<{ vaultSetupToken: string }>} The id of the vault setup token.
  @throws {Error} If the vault setup token could not be created.
  */
  async createVaultSetupToken() {
    const createVaultSetupTokenData = await createVaultSetupTokenRequest();
    renderAlert({
      type: "info",
      message: `Vault Setup Token successfully created: ${createVaultSetupTokenData.id}`,
    });
    console.log("Create vault setup token result", createVaultSetupTokenData);
    return { vaultSetupToken: createVaultSetupTokenData.id };
  },
  /**
  Called when the buyer approves the saved payment method. Exchanges the vault
  setup token for a payment token on the merchant server.

  @async
  @function onApprove
  @param {{ vaultSetupToken: string }} data - The approved vault setup token.
  @returns {Promise<void>}
  */
  async onApprove(data) {
    console.log("onApprove", data);
    renderAlert({
      type: "success",
      message: `Vault Setup Token successfully approved! ${JSON.stringify(data)}`,
    });
    const createPaymentTokenResponse = await createPaymentTokenRequest(
      data.vaultSetupToken,
    );
    console.log("Create payment token response:", createPaymentTokenResponse);
    const { paymentTokenId, customerId } = createPaymentTokenResponse;
    renderAlert({
      type: "success",
      message: `Vaulted! Use these for the saved payment methods flow — customerId: ${customerId} | paymentTokenId (vaultId): ${paymentTokenId}`,
    });
  },
  /**
  Called when the buyer closes the checkout without approving the payment.

  @function onCancel
  @param {{ vaultSetupToken?: string }} data - The vault setup token, if the SDK provides one.
  */
  onCancel(data) {
    renderAlert({ type: "warning", message: "onCancel() callback called" });
    console.log("onCancel", data);
  },
  /**
  Called when the SDK or one of the other callbacks hits an error.

  @function onError
  @param {Error} error - The error that was thrown.
  */
  onError(error) {
    renderAlert({
      type: "danger",
      message: `onError() callback called: ${error.message}`,
    });
    console.error("onError", error);
  },
};

/**
Creates a PayPal save payment session and shows the PayPal button. When the
buyer clicks it, the session is started.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configurePayPalButton(sdkInstance) {
  const paypalPaymentSession = sdkInstance.createPayPalSavePaymentSession(
    paymentSessionOptions,
  );

  const paypalButton = document.querySelector("#paypal-button");
  paypalButton.removeAttribute("hidden");

  paypalButton.addEventListener("click", async () => {
    dismissAlert();
    try {
      await paypalPaymentSession.start();
    } catch (error) {
      renderAlert({
        type: "danger",
        message: `PayPal Button click failure: ${error.message}`,
      });
      console.error(error);
    }
  });
}

/**
Fetches the browser-safe client token from the merchant server.

@async
@returns {Promise<string>} The client token used to create the SDK instance.
@throws {Error} If the request fails.
*/
async function getBrowserSafeClientTokenRequest() {
  const response = await fetch("/paypal-api/auth/browser-safe-client-token", {
    headers: {
      "Content-Type": "application/json",
    },
  });
  if (!response.ok) {
    throw new Error("Failed to fetch client token");
  }
  const { accessToken } = await response.json();

  return accessToken;
}

/**
Asks the merchant server to create a vault setup token for saving a PayPal
payment method.

@async
@returns {Promise<object>} The vault setup token response, including its `id`.
@throws {Error} If the vault setup token could not be created.
*/
async function createVaultSetupTokenRequest() {
  const response = await fetch(
    "/paypal-api/vault/create-setup-token-for-paypal-save-payment",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    },
  );
  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      `Vault setup token creation failed ${data ? JSON.stringify(data) : ""}`,
    );
  }

  return data;
}

/**
Asks the merchant server to exchange an approved vault setup token for a
payment token.

@async
@param {string} vaultSetupToken - The approved vault setup token.
@returns {Promise<object>} The payment token response, including `paymentTokenId` and `customerId`.
@throws {Error} If the payment token could not be created.
*/
async function createPaymentTokenRequest(vaultSetupToken) {
  const response = await fetch("/paypal-api/vault/payment-token/create", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ vaultSetupToken }),
  });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      `Payment token creation failed ${data ? JSON.stringify(data) : ""}`,
    );
  }

  return data;
}

/**
Shows a message in the page's `<alert-component>`. Setting `type` also
re-shows the alert if the buyer previously dismissed it.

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

/**
Hides the `<alert-component>` so a message from a previous attempt doesn't
linger while a new checkout is open.

@returns {void}
*/
function dismissAlert() {
  document.querySelector("alert-component")?.dismiss?.();
}
