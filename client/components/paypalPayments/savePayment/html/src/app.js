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
    console.error(error);
  }
}

const paymentSessionOptions = {
  async createVaultSetupToken() {
    const createVaultSetupTokenData = await createVaultSetupTokenRequest();
    renderAlert({
      type: "info",
      message: `Vault Setup Token successfully created: ${createVaultSetupTokenData.id}`,
    });
    console.log("Create vault setup token result", createVaultSetupTokenData);
    return { vaultSetupToken: createVaultSetupTokenData.id };
  },
  async onApprove(data) {
    console.log("onApprove", data);
    renderAlert({
      type: "success",
      message: `Vault Setup Token successfully approved! ${JSON.stringify(data)}`,
    });
    const createPaymentTokenResponse = await createPaymentTokenRequest(
      data.vaultSetupToken,
    );
    console.log("Create payment token response: ", createPaymentTokenResponse);
    const { customerId } = createPaymentTokenResponse;
    renderAlert({
      type: "success",
      message: `The PayPal payment method has been successfully vaulted! customerId: ${customerId}`,
    });
    showSavedPaymentMethodsLink(customerId);
  },
  onCancel(data) {
    renderAlert({ type: "warning", message: "onCancel() callback called" });
    console.log("onCancel", data);
  },
  onError(error) {
    renderAlert({
      type: "danger",
      message: `onError() callback called: ${error}`,
    });
    console.log("onError", error);
  },
};

function configurePayPalButton(sdkInstance) {
  const paypalPaymentSession = sdkInstance.createPayPalSavePaymentSession(
    paymentSessionOptions,
  );

  const paypalButton = document.querySelector("#paypal-button");
  paypalButton.removeAttribute("hidden");

  paypalButton.addEventListener("click", async () => {
    try {
      await paypalPaymentSession.start();
    } catch (error) {
      console.error(error);
    }
  });
}

async function getBrowserSafeClientTokenRequest() {
  const response = await fetch("/paypal-api/auth/browser-safe-client-token", {
    method: "GET",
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
  if (!response.ok) {
    throw new Error("Failed to create vault setup token");
  }

  return response.json();
}

async function createPaymentTokenRequest(vaultSetupToken) {
  const response = await fetch("/paypal-api/vault/payment-token/create", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ vaultSetupToken }),
  });
  if (!response.ok) {
    throw new Error("Failed to create payment token");
  }
  const data = await response.json();

  return data;
}

// Points the "next steps" link at the Saved Payment Methods demo with the
// new customerId in the query string so that demo is prefilled.
function showSavedPaymentMethodsLink(customerId) {
  if (!customerId) {
    return;
  }
  const link = document.querySelector("#saved-payment-methods-link");
  const url = new URL(link.href);
  url.searchParams.set("customerId", customerId);
  link.href = url.toString();

  document.querySelector("#next-steps-customer").textContent =
    `Your customer ID is ${customerId}. `;
  document.querySelector("#next-steps").removeAttribute("hidden");
}

function renderAlert({ type, message }) {
  const alertComponentElement = document.querySelector("alert-component");
  if (!alertComponentElement) {
    return;
  }

  alertComponentElement.setAttribute("type", type);
  alertComponentElement.innerText = message;
}
