// Set when the buyer approves an order through the saved payment method
// component. The submit button captures this order.
let approvedOrderId;

// The active session. It is replaced each time the buyer sets a new
// customer ID, and the component's click listener (attached once) always
// starts the most recent session.
let editSavedPaymentSession;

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
    approvedOrderId = undefined;
    editSavedPaymentSession = undefined;
    document.querySelector("#saved-payment-method").setAttribute("hidden", "");

    const targetCustomerId = document
      .querySelector("#target-customer-id")
      .value.trim();

    // Only render the PayPal icon/text and component once a customer ID
    // is set; otherwise the alert takes their place.
    document
      .querySelector(".buttons-container")
      .toggleAttribute("hidden", !targetCustomerId);

    if (!targetCustomerId) {
      renderAlert({
        type: "warning",
        message: "Enter a target customer ID and click Set.",
      });
      return;
    }

    const clientToken = await getBrowserSafeClientTokenRequest({
      targetCustomerId,
    });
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

    configureSavedPaymentMethodComponent(sdkInstance);
  } catch (error) {
    renderAlert({
      type: "danger",
      message: `Failed to initialize the PayPal Web SDK: ${error.message}`,
    });
    console.error(error);
  }
}

const paymentSessionOptions = {
  // The order does not include a vault ID. The session resolves the
  // saved payment method from the target customer ID in the client token.
  async createOrder(data) {
    console.log("createOrder", data);
    const createOrderData = await createOrderRequest();
    renderAlert({
      type: "info",
      message: `Order successfully created: ${createOrderData.id}`,
    });
    console.log("Create order result", createOrderData);
    return { orderId: createOrderData.id };
  },
  commit: false,
  async onApprove(data) {
    console.log("onApprove", data);
    approvedOrderId = data.orderId;
    renderAlert({
      type: "success",
      message: `Payment method successfully updated for order ${data.orderId} — click "Submit Order" to capture it.`,
    });
  },
  onCancel(data) {
    renderAlert({
      type: "warning",
      message: `onCancel() callback called ${data.orderId ?? ""}`,
    });
    console.log("onCancel", data);
  },
  onError(error) {
    renderAlert({
      type: "danger",
      message: `onError() callback called: ${error.message}`,
    });
    console.log("onError", error);
  },
};

function configureSavedPaymentMethodComponent(sdkInstance) {
  editSavedPaymentSession = sdkInstance.createPayPalEditSavedPaymentSession(
    paymentSessionOptions,
  );

  // Credit messaging is set up for every new SDK instance, so this must
  // run before the early return below.
  sdkInstance.createPayPalMessages({
    buyerCountry: "US",
    currencyCode: "USD",
  });

  const savedPaymentMethodComponent = document.querySelector(
    "#saved-payment-method",
  );
  savedPaymentMethodComponent.removeAttribute("hidden");

  // This function runs again each time the buyer sets a new customer ID,
  // but the click listener only needs to be attached once.
  if (savedPaymentMethodComponent.dataset.listenerAttached) {
    return;
  }
  savedPaymentMethodComponent.dataset.listenerAttached = "true";

  savedPaymentMethodComponent.addEventListener("click", async () => {
    try {
      await editSavedPaymentSession.start();
    } catch (error) {
      renderAlert({
        type: "danger",
        message: `Saved Payment Method click failure: ${error.message}`,
      });
      console.error(error);
    }
  });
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

    const captureOrderData = await captureOrderRequest({
      orderId: approvedOrderId,
    });
    approvedOrderId = undefined;
    renderAlert({
      type: "success",
      message: `Order successfully captured! ${captureOrderData.id}`,
    });
    console.log("Capture order result", captureOrderData);
  } catch (error) {
    renderAlert({
      type: "danger",
      message: `Order submit failed: ${error.message}`,
    });
    console.error(error);
  } finally {
    submitButton.disabled = false;
  }
}

// The server looks up the customer's PayPal vault ID and includes it in
// the client token. The vault ID is never sent to the browser.
async function getBrowserSafeClientTokenRequest({ targetCustomerId }) {
  const queryParams = new URLSearchParams({
    customerId: targetCustomerId,
    paymentSource: "paypal",
  });

  const response = await fetch(
    `/paypal-api/auth/browser-safe-client-token-for-customer?${queryParams.toString()}`,
    {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
      },
    },
  );
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data?.error ?? "Failed to fetch client token");
  }

  return data.accessToken;
}

async function createOrderRequest() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-paypal-saved-payment-methods",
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
      `Order creation failed ${data ? JSON.stringify(data) : ""}`,
    );
  }

  return data;
}

async function captureOrderRequest({ orderId }) {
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
    throw new Error(`Order capture failed ${data?.name ?? ""}`);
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
