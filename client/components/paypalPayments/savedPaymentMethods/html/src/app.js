// The vault ID is a long-lived server-side value and is never exposed to
// the browser. The client only identifies the buyer by target customer ID.
let targetCustomerId = "";

// Set when the buyer approves an order through the saved payment method
// component. The submit button captures this order instead of creating
// a new one.
let approvedOrderId = null;

async function onPayPalWebSdkLoaded() {
  document
    .querySelector("#set-customer-config")
    .addEventListener("click", initializePayPal);

  document
    .querySelector("#submit-button")
    .addEventListener("click", onSubmitOrder);

  // Prefill the target customer ID from ?customerId=... (e.g. when
  // arriving from the Save Payment demo).
  const customerIdFromUrl = new URLSearchParams(window.location.search).get(
    "customerId",
  );
  if (customerIdFromUrl) {
    document.querySelector("#target-customer-id").value =
      customerIdFromUrl.trim();
  }

  await initializePayPal();
}

async function initializePayPal() {
  try {
    // Changing the customer invalidates any order approved for the
    // previous customer and any session built from their client token.
    approvedOrderId = null;
    resetSavedPaymentMethod();

    targetCustomerId = document
      .querySelector("#target-customer-id")
      .value.trim();

    if (!targetCustomerId) {
      renderAlert({
        type: "warning",
        message: "Enter a target customer ID and click Set.",
      });
      return;
    }

    await showVaultStatus(targetCustomerId);

    const clientToken = await getBrowserSafeClientToken({ targetCustomerId });
    const sdkInstance = await window.paypal.createInstance({
      clientToken,
      components: ["paypal-saved-payment-methods", "paypal-messages"],
    });

    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "USD",
    });

    if (!paymentMethods.isEligible("paypal")) {
      renderAlert({
        type: "warning",
        message: "PayPal is not eligible for this customer.",
      });
      return;
    }

    const { canBeVaulted } = paymentMethods.getDetails("paypal");
    if (!canBeVaulted) {
      renderAlert({
        type: "warning",
        message: "PayPal cannot be vaulted for this customer.",
      });
      return;
    }

    configurePayPalButton(sdkInstance);
  } catch (error) {
    console.error(error);
    renderAlert({
      type: "danger",
      message: `Failed to initialize PayPal: ${error.message}`,
    });
  }
}

// Hides the saved payment method component and drops the active session
// so nothing from a previous customer remains usable.
function resetSavedPaymentMethod() {
  editSavedPaymentSession = undefined;
  document.querySelector("#saved-payment-method").setAttribute("hidden", "");
}

const paymentSessionOptions = {
  // The order does not include a vault ID. The session resolves the
  // saved payment method from the target customer ID in the client token.
  createOrder,
  commit: false,
  async onApprove(data) {
    console.log("onApprove", data);
    approvedOrderId = data.orderId;
    renderAlert({
      type: "success",
      message: `Payment method successfully updated for order ${data.orderId} — click "Submit Order" to capture it. ${JSON.stringify(data)}`,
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

// Tracks the active session so the click handler (attached once) always
// uses the most recently configured SDK instance.
let editSavedPaymentSession;

async function configurePayPalButton(sdkInstance) {
  editSavedPaymentSession = sdkInstance.createPayPalEditSavedPaymentSession(
    paymentSessionOptions,
  );

  // Set up credit messaging for every new SDK instance, not just the
  // first one (the listener guard below returns early on re-Set).
  sdkInstance.createPayPalMessages({
    buyerCountry: "US",
    currencyCode: "USD",
  });

  const savedPaymentMethodComponent = document.querySelector(
    "#saved-payment-method",
  );
  savedPaymentMethodComponent.removeAttribute("hidden");

  if (savedPaymentMethodComponent.dataset.listenerAttached) {
    return;
  }
  savedPaymentMethodComponent.dataset.listenerAttached = "true";

  savedPaymentMethodComponent.addEventListener("click", async () => {
    try {
      await editSavedPaymentSession.start();
    } catch (error) {
      console.error(error);
    }
  });
}

// Server-side check of the customer's vault. The response never includes
// vault IDs, only whether something is vaulted and which payment sources.
async function showVaultStatus(customerId) {
  const response = await fetch(
    `/paypal-api/vault/status?customerId=${encodeURIComponent(customerId)}`,
  );
  if (!response.ok) {
    renderAlert({
      type: "warning",
      message: `Unable to check vault status (HTTP ${response.status})`,
    });
    return;
  }
  const { hasVaultedPaymentMethod, paymentSources } = await response.json();
  renderAlert({
    type: hasVaultedPaymentMethod ? "info" : "warning",
    message: hasVaultedPaymentMethod
      ? `Customer has vaulted payment methods: ${paymentSources.join(", ")}`
      : "No vaulted payment methods found for this customer",
  });
}

async function getBrowserSafeClientToken({ targetCustomerId } = {}) {
  const queryParams = new URLSearchParams();
  if (targetCustomerId) {
    queryParams.append("targetCustomerId", targetCustomerId);
  }

  const response = await fetch(
    `/paypal-api/auth/browser-safe-client-token?${queryParams.toString()}`,
    {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    },
  );
  if (!response.ok) {
    throw new Error("Failed to fetch client token");
  }
  const { accessToken } = await response.json();

  return accessToken;
}

async function createOrder() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-paypal-saved-payment-methods",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    },
  );
  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      `Order creation failed ${data ? JSON.stringify(data) : ""}`,
    );
  }

  renderAlert({
    type: "info",
    message: `Order successfully created: ${data.id}`,
  });

  // `status` and `responseBody` are extra fields consumed by
  // onSubmitOrder() — the payment session only reads `orderId`.
  return { orderId: data.id, status: data.status, responseBody: data };
}

async function onSubmitOrder() {
  const submitButton = document.querySelector("#submit-button");
  submitButton.disabled = true;

  try {
    if (!approvedOrderId) {
      renderAlert({
        type: "warning",
        message:
          "No order to submit — click the saved payment method to approve an order first.",
      });
      return;
    }

    const captureData = await captureOrder({ orderId: approvedOrderId });

    approvedOrderId = null;
    console.log("Capture result", captureData);
    renderAlert({
      type: "success",
      message: `Order successfully captured! ${JSON.stringify(captureData)}`,
    });
  } catch (error) {
    console.error(error);
    renderAlert({
      type: "danger",
      message: `Order submit failed: ${error.message}`,
    });
  } finally {
    submitButton.disabled = false;
  }
}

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
  const data = await response.json();

  if (!response.ok) {
    throw new Error(`Order capture failed ${data ? JSON.stringify(data) : ""}`);
  }

  return data;
}

function renderAlert({ type, message }) {
  const alertComponentElement = document.querySelector("alert-component");
  if (!alertComponentElement) {
    return;
  }

  alertComponentElement.setAttribute("type", type);
  alertComponentElement.innerText = message;
}
