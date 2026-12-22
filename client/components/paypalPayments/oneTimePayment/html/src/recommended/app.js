/**
Initializes the PayPal Web SDK, determines eligible payment methods,
and sets up the appropriate payment buttons. This function is invoked
by the SDK script tag's "onload" event.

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
    const clientId = await getBrowserSafeClientIdRequest();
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

    if (paymentMethods.isEligible("paylater")) {
      const paylaterPaymentMethodDetails =
        paymentMethods.getDetails("paylater");
      configurePayLaterButton(sdkInstance, paylaterPaymentMethodDetails);
    }

    if (paymentMethods.isEligible("credit")) {
      const paypalCreditPaymentMethodDetails =
        paymentMethods.getDetails("credit");
      configurePayPalCreditButton(
        sdkInstance,
        paypalCreditPaymentMethodDetails,
      );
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
Callbacks shared by the PayPal, Pay Later, and PayPal Credit one-time
payment sessions. Every session type accepts the same options, so they are
defined once and reused.
*/
const paymentSessionOptions = {
  /**
  Called by the SDK when the buyer clicks a button and `session.start()`
  runs. Asks the merchant server to create the order.
  
  @async
  @function createOrder
  @param {{ fundingSource: string }} data - The payment method the buyer
    clicked, for example `"paypal"`, `"paylater"` or `"credit"`.
  @returns {Promise<{ orderId: string }>} The id of the newly created order.
  */
  async createOrder(data) {
    console.log("createOrder", data);
    renderAlert({
      type: "info",
      message: `${data.fundingSource} button clicked, creating order...`,
    });
    const createOrderData = await createOrderRequest();
    renderAlert({
      type: "info",
      message: `Order successfully created: ${createOrderData.id}`,
    });
    console.log("Create order result", createOrderData);
    return { orderId: createOrderData.id };
  },
  /**
  Called when the buyer approves the payment. Captures the order on the
  merchant server.
  
  @async
  @function onApprove
  @param {{ orderId: string, payerId?: string, fundingSource: string }} data -
    The approved order, the id of the buyer who approved it, and the payment
    method they used.
  @returns {Promise<void>}
  */
  async onApprove(data) {
    console.log("onApprove", data);
    const captureOrderData = await captureOrderRequest({
      orderId: data.orderId,
    });
    renderAlert({
      type: "success",
      message: `Order successfully captured! ${JSON.stringify(data)}`,
    });
    console.log("Capture order result", captureOrderData);
  },
  /**
  Called when the buyer closes the checkout without approving the payment.
  
  @function onCancel
  @param {{ orderId?: string }} data
  */
  onCancel(data) {
    renderAlert({
      type: "warning",
      message: `onCancel() callback called ${data.orderId ?? ""}`,
    });
    console.log("onCancel", data);
  },
  /**
  Called when the SDK or one of the other callbacks hits an error.
  
  @function onError
  @param {Error} error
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
Creates a PayPal one-time payment session, shows the PayPal button, and
starts the session when the buyer clicks it.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {void}
*/
function configurePayPalButton(sdkInstance) {
  const paypalPaymentSession = sdkInstance.createPayPalOneTimePaymentSession(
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
Creates a Pay Later one-time payment session, shows the Pay Later button,
and starts the session when the buyer clicks it.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@param {{ productCode: string, countryCode: string }} paylaterPaymentMethodDetails -
  The result of `paymentMethods.getDetails("paylater")`.
@returns {void}
*/
function configurePayLaterButton(sdkInstance, paylaterPaymentMethodDetails) {
  const paylaterPaymentSession =
    sdkInstance.createPayLaterOneTimePaymentSession(paymentSessionOptions);

  const { productCode, countryCode } = paylaterPaymentMethodDetails;
  const paylaterButton = document.querySelector("#paylater-button");

  paylaterButton.productCode = productCode;
  paylaterButton.countryCode = countryCode;
  paylaterButton.removeAttribute("hidden");

  paylaterButton.addEventListener("click", async () => {
    dismissAlert();
    try {
      await paylaterPaymentSession.start();
    } catch (error) {
      renderAlert({
        type: "danger",
        message: `PayLater Button click failure: ${error.message}`,
      });
      console.error(error);
    }
  });
}

/**
Creates a PayPal Credit one-time payment session, shows the PayPal Credit
button, and starts the session when the buyer clicks it.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@param {{ countryCode: string }} paypalCreditPaymentMethodDetails -
  The result of `paymentMethods.getDetails("credit")`.
@returns {void}
*/
function configurePayPalCreditButton(
  sdkInstance,
  paypalCreditPaymentMethodDetails,
) {
  const paypalCreditPaymentSession =
    sdkInstance.createPayPalCreditOneTimePaymentSession(paymentSessionOptions);

  const { countryCode } = paypalCreditPaymentMethodDetails;
  const paypalCreditButton = document.querySelector("#paypal-credit-button");

  paypalCreditButton.countryCode = countryCode;
  paypalCreditButton.removeAttribute("hidden");

  paypalCreditButton.addEventListener("click", async () => {
    dismissAlert();
    try {
      await paypalCreditPaymentSession.start();
    } catch (error) {
      renderAlert({
        type: "danger",
        message: `Credit Button click failure: ${error.message}`,
      });
      console.error(error);
    }
  });
}

/**
Fetches the browser-safe client id from the merchant server.

@async
@returns {Promise<string>} The client id used to create the SDK instance.
@throws {Error} If the request fails.
*/
async function getBrowserSafeClientIdRequest() {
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
Asks the merchant server to create a PayPal order for the one-time payment.

@async
@returns {Promise<{ id: string }>} The created order.
@throws {Error} If the order could not be created.
*/
async function createOrderRequest() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-one-time-payment",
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

/**
Asks the merchant server to capture an approved order.

@async
@param {{ orderId: string }} params
@returns {Promise<object>} The capture result.
@throws {Error} If the order could not be captured.
*/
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
