// The customer ID currently in use. When the buyer never clicks the saved
// payment method component, the submit button uses it to create an order
// (the server looks up the vault ID).
let activeCustomerId;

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
    .addEventListener("click", initializeSdkForCustomer);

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

  await initializeSdkForCustomer();
}

async function initializeSdkForCustomer() {
  try {
    // Changing the customer invalidates any order approved for the
    // previous customer and any session built from their client token.
    approvedOrderId = undefined;
    activeCustomerId = undefined;
    editSavedPaymentSession = undefined;
    // Hide the icon, text, saved payment method component and credit
    // messaging together; they are revealed together once ready.
    const savedPaymentMethodsContainer = document.querySelector(
      ".paypal-saved-payment-methods-container",
    );
    savedPaymentMethodsContainer.removeAttribute("data-loading");
    savedPaymentMethodsContainer.setAttribute("hidden", "");
    document.querySelector("#saved-payment-method").setAttribute("hidden", "");

    const targetCustomerId = document
      .querySelector("#target-customer-id")
      .value.trim();

    if (!targetCustomerId) {
      renderAlert({
        type: "warning",
        message: "Enter a target customer ID and click Set.",
      });
      return;
    }

    activeCustomerId = targetCustomerId;

    // Reserve the container's height (invisibly) while loading so the
    // content below does not jump when everything renders.
    savedPaymentMethodsContainer.removeAttribute("hidden");
    savedPaymentMethodsContainer.setAttribute("data-loading", "");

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

    configureSavedPaymentMethodsComponent(sdkInstance);
  } catch (error) {
    renderAlert({
      type: "danger",
      message: `Failed to configure the PayPal Web SDK: ${error.message}`,
    });
    console.error(error);
  } finally {
    // Loading did not finish (ineligible or error): drop the reserved
    // space so the alert is shown in its place.
    const savedPaymentMethodsContainer = document.querySelector(
      ".paypal-saved-payment-methods-container",
    );
    if (savedPaymentMethodsContainer.hasAttribute("data-loading")) {
      savedPaymentMethodsContainer.removeAttribute("data-loading");
      savedPaymentMethodsContainer.setAttribute("hidden", "");
    }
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
      type: "info",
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

function configureSavedPaymentMethodsComponent(sdkInstance) {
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
  // Reveal everything at the same time, only after the session and
  // messaging are ready. Until then (or on any failure) the alert is
  // shown in this spot instead.
  savedPaymentMethodComponent.removeAttribute("hidden");
  document
    .querySelector(".paypal-saved-payment-methods-container")
    .removeAttribute("data-loading");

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
    if (!activeCustomerId) {
      renderAlert({
        type: "warning",
        message: "Enter a target customer ID and click Set first.",
      });
      return;
    }

    let orderId = approvedOrderId;
    let orderData;

    if (!orderId) {
      // The buyer never clicked the saved payment method component, so
      // create the order directly. The server looks up the vault ID, and
      // the order can come back COMPLETED with nothing left to capture.
      const createOrderData = await createOrderRequest({
        customerId: activeCustomerId,
      });
      orderId = createOrderData.id;
      if (createOrderData.status === "COMPLETED") {
        orderData = createOrderData;
      }
    }

    if (!orderData) {
      orderData = await captureOrderRequest({ orderId });
    }

    approvedOrderId = undefined;
    renderAlert({
      type: "success",
      message: `Order successfully captured! ${orderData.id}`,
    });
    console.log("Capture order result", orderData);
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

async function createOrderRequest({ customerId } = {}) {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-paypal-saved-payment-methods",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(customerId ? { customerId } : {}),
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
