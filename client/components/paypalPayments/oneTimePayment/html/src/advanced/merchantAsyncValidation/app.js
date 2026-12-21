/**
Initializes the PayPal Web SDK, checks PayPal eligibility, and sets up the
PayPal button. This function is invoked by the SDK script tag's "onload" event.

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
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      components: ["paypal-payments"],
      pageType: "checkout",
    });

    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "USD",
    });

    if (paymentMethods.isEligible("paypal")) {
      configurePayPalButton(sdkInstance);
    }
  } catch (error) {
    console.error(error);
  }
}

/**
Callbacks for the PayPal one-time payment session. The `createOrder` callback
runs the async validation before the order is created.

@type {object}
*/
const paymentSessionOptions = {
  /**
  Called by the SDK when the buyer clicks the button. Runs the async validation
  first, and only creates the order if validation passes.

  @async
  @function createOrder
  @returns {Promise<{ orderId: string }>} The id of the newly created order.
  @throws {Error} If the validation or the order creation fails.
  */
  async createOrder() {
    // runs after the click, while the SDK shows the loading screen
    await runAsyncValidation();
    return createOrder();
  },
  /**
  Called when the buyer approves the payment. Captures the order on the
  merchant server.

  @async
  @function onApprove
  @param {{ orderId: string }} data - The approved order.
  @returns {Promise<void>}
  */
  async onApprove(data) {
    console.log("onApprove", data);
    const orderData = await captureOrder({
      orderId: data.orderId,
    });
    renderAlert({
      type: "success",
      message: `Order successfully captured! ${JSON.stringify(data)}`,
    });
    console.log("Capture result", orderData);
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
Creates a PayPal one-time payment session, shows the PayPal button, and
starts the session when the buyer clicks it.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {Promise<void>}
*/
async function configurePayPalButton(sdkInstance) {
  const paypalPaymentSession = sdkInstance.createPayPalOneTimePaymentSession(
    paymentSessionOptions,
  );

  const paypalButton = document.querySelector("#paypal-button");
  paypalButton.removeAttribute("hidden");

  paypalButton.addEventListener("click", async () => {
    try {
      await paypalPaymentSession.start({
        presentationMode: "auto",
        loadingScreen: { label: "connecting" },
      });
    } catch (error) {
      console.error(error);
      renderAlert({ type: "danger", message: error.message });
    }
  });
}

/**
Async validation logic. Customize this function for your validation needs.
It resolves when the order may be created and rejects when it may not. The
delay and pass/fail result come from the form on the page.

@async
@returns {Promise<string>} A success message when validation passes.
@throws {Error} If the validation fails.
*/
async function runAsyncValidation() {
  const delayInput = document.querySelector("#validation-delay");
  const passCheckbox = document.querySelector("#validation-pass");

  const delay = parseInt(delayInput.value) || 0;
  const shouldPass = passCheckbox.checked;

  renderAlert({
    type: "info",
    message: `Running async validation with ${delay}ms delay...`,
  });
  console.log(`Running async validation with ${delay}ms delay...`);

  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (shouldPass) {
        resolve("Validation successful");
      } else {
        reject(new Error("Validation failed."));
      }
    }, delay);
  });
}

// TODO replace these:
/**
Shows an error message in the `.error-display` element.

@param {string} message - The message to show.
@returns {void}
*/
function showError(message) {
  const errorDiv = document.querySelector(".error-display");
  errorDiv.textContent = message;
  errorDiv.classList.add("show");
}

/**
Hides the error message shown by `showError()`.

@returns {void}
*/
function hideError() {
  const errorDiv = document.querySelector(".error-display");
  errorDiv.classList.remove("show");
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
Asks the merchant server to create the order. Called after the async
validation passes.

@async
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createOrder() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-one-time-payment",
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
  renderAlert({ type: "info", message: `Order successfully created: ${id}` });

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
