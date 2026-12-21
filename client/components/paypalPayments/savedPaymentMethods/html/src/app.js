/**
Holds the vault configuration set by the buyer via the "Set" button.

@type {{ vaultId: string, targetCustomerId: string }}
*/
const vaultConfig = {
  vaultId: "",
  targetCustomerId: "",
};

/**
Set when the buyer approves an order through the saved payment method
component. The submit button captures this order instead of creating a new
one.

@type {{ approvedOrderId: string | undefined }}
*/
const pageState = { approvedOrderId: undefined };

/**
Binds the page's buttons, then initializes PayPal for the vault configuration
in the form. This function is invoked by the SDK script tag's "onload" event.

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
  document
    .querySelector("#set-vault-config")
    .addEventListener("click", initializePayPal);

  document
    .querySelector("#submit-button")
    .addEventListener("click", onSubmitOrder);

  await initializePayPal();
}

/**
Reads the vault configuration from the form, creates an SDK instance with a
client token for that configuration, and sets up the saved payment method
button. It runs on load and each time the buyer clicks "Set".

@async
@returns {Promise<void>}
*/
async function initializePayPal() {
  try {
    // Changing the vault configuration invalidates any order approved
    // under the previous configuration.
    pageState.approvedOrderId = undefined;

    vaultConfig.vaultId = document.querySelector("#vault-id").value.trim();
    vaultConfig.targetCustomerId = document
      .querySelector("#target-customer-id")
      .value.trim();

    const clientToken = await getBrowserSafeClientToken({
      targetCustomerId: vaultConfig.targetCustomerId,
      vaultId: vaultConfig.vaultId,
    });
    const sdkInstance = await window.paypal.createInstance({
      clientToken,
      components: ["paypal-saved-payment-methods", "paypal-messages"],
    });

    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "USD",
    });

    const { canBeVaulted } = paymentMethods.getDetails("paypal");

    if (canBeVaulted && paymentMethods.isEligible("paypal")) {
      configurePayPalButton(sdkInstance);
    }
  } catch (error) {
    console.error(error);
  }
}

/**
Callbacks for the PayPal edit saved payment session.

@type {object}
*/
const paymentSessionOptions = {
  // The order for the popup flow must NOT include the vault ID:
  // creating an order with payment_source.paypal.vault_id charges it
  // immediately (COMPLETED), which the buyer-approval popup can't
  // work with. The session resolves the saved payment method from
  // the client token instead.
  createOrder,
  commit: false,
  /**
  Called when the buyer approves the order. Stores the approved order id so
  the submit button can capture it.

  @async
  @function onApprove
  @param {{ orderId: string }} data - The approved order.
  @returns {Promise<void>}
  */
  async onApprove(data) {
    console.log("onApprove", data);
    pageState.approvedOrderId = data.orderId;
    renderAlert({
      type: "success",
      message: `Payment method successfully updated for order ${data.orderId} — click "Submit Order" to capture it. ${JSON.stringify(data)}`,
    });
  },
  /**
  Called when the buyer closes the checkout without approving the payment.

  @function onCancel
  @param {{ orderId?: string }} data - The order id, if the SDK provides one.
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
      message: `onError() callback called: ${error}`,
    });
    console.log("onError", error);
  },
};

/**
Tracks the active session so the click handler (attached once) always uses
the most recently configured SDK instance.

@type {{ session: object | undefined }}
*/
const editSavedPaymentSessionState = { session: undefined };

/**
Creates the edit saved payment session and shows the saved payment method
button. The click listener is attached only once, and the session it uses is
updated on every call. It also sets up credit messaging.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {Promise<void>}
*/
async function configurePayPalButton(sdkInstance) {
  editSavedPaymentSessionState.session =
    sdkInstance.createPayPalEditSavedPaymentSession(paymentSessionOptions);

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
      await editSavedPaymentSessionState.session.start();
    } catch (error) {
      console.error(error);
    }
  });

  // Set up credit messaging
  sdkInstance.createPayPalMessages({
    buyerCountry: "US",
    currencyCode: "USD",
  });
}

/**
Fetches a browser-safe client token from the merchant server. The token is
scoped to the target customer and vault when they are provided.

@async
@param {{ targetCustomerId?: string, vaultId?: string }} [params] - The customer
  and vault to scope the token to.
@returns {Promise<string>} The client token used to create the SDK instance.
@throws {Error} If the request fails.
*/
async function getBrowserSafeClientToken({ targetCustomerId, vaultId } = {}) {
  const queryParameters = new URLSearchParams();
  if (targetCustomerId) {
    queryParameters.append("targetCustomerId", targetCustomerId);
  }
  if (vaultId) {
    queryParameters.append("vaultId", vaultId);
  }

  const response = await fetch(
    `/paypal-api/auth/browser-safe-client-token?${queryParameters.toString()}`,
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

/**
Called by the SDK when the buyer clicks the saved payment method button. Asks
the merchant server to create an order, using the vault ID when one is set.

@async
@function createOrder
@param {{ vaultId?: string }} [params] - The vault ID to create the order with.
@returns {Promise<{ orderId: string, status: string, responseBody: object }>}
  The new order's id and status, and the full response body.
@throws {Error} If the order could not be created.
*/
async function createOrder({ vaultId } = {}) {
  const body = {};
  if (vaultId) {
    body.vaultId = vaultId;
  }

  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-paypal-saved-payment-methods",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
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

/**
Captures the order for the "Submit Order" button. It captures the order the
buyer approved in the saved payment method component. If there is none, it
creates an order with the vault ID and captures it, unless the order is
already completed.

@async
@returns {Promise<void>}
*/
async function onSubmitOrder() {
  const submitButton = document.querySelector("#submit-button");
  submitButton.disabled = true;

  try {
    if (!pageState.approvedOrderId && !vaultConfig.vaultId) {
      renderAlert({
        type: "warning",
        message:
          "No order to submit — set a vault ID, or click the saved payment method to approve an order first.",
      });
      return;
    }

    let orderId = pageState.approvedOrderId;
    let captureData;

    if (!orderId) {
      // Creating an order with a vault ID charges the saved payment
      // method in the same call, so the order can come back COMPLETED
      // with nothing left to capture.
      const createResult = await createOrder({ vaultId: vaultConfig.vaultId });
      orderId = createResult.orderId;
      if (createResult.status === "COMPLETED") {
        captureData = createResult.responseBody;
      }
    }

    if (!captureData) {
      captureData = await captureOrder({ orderId });
    }

    pageState.approvedOrderId = undefined;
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
  const data = await response.json();

  if (!response.ok) {
    throw new Error(`Order capture failed ${data ? JSON.stringify(data) : ""}`);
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
