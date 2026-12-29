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
    const savedPaymentMethodsUrl = `/client/components/paypalPayments/savedPaymentMethods/html/src/index.html?customerId=${encodeURIComponent(customerId)}`;
    renderAlert({
      type: "success",
      message: `Vaulted! customerId: ${customerId} — `,
      link: { href: savedPaymentMethodsUrl, text: "Try the saved payment methods demo" },
    });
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

function renderAlert({ type, message, link }) {
  const alertComponentElement = document.querySelector("alert-component");
  if (!alertComponentElement) {
    return;
  }

  alertComponentElement.setAttribute("type", type);
  alertComponentElement.replaceChildren(document.createTextNode(message));
  if (link) {
    const anchor = document.createElement("a");
    anchor.href = link.href;
    anchor.textContent = link.text;
    alertComponentElement.appendChild(anchor);
  }
}
