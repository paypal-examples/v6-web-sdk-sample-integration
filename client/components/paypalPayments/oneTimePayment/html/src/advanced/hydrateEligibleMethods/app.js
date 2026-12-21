/**
Initializes the PayPal Web SDK with the eligibility response from the
merchant's custom eligibility API, then sets up the payment buttons that are
eligible. This function is invoked by the SDK script tag's "onload" event.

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
    // custom eligibility api call that happen server-side or client-side
    // before the SDK is loaded
    const customEligibilityResponse = await customFindEligibleMethods({
      customer: {
        // leverage your own service to derive the customer's country code from their IP Address,
        // or retrieve it from the user's profile if they are already authenticated.
        country_code: "US",
      },
      preferences: {
        payment_flow: "ONE_TIME_PAYMENT",
        payment_source_constraint: {
          constraint_type: "INCLUDE",
          payment_sources: [
            "PAYPAL",
            "PAYPAL_PAY_LATER",
            "PAYPAL_CREDIT",
            "VENMO",
            "ADVANCED_CARDS",
          ],
        },
      },
      purchase_units: [{ amount: { currency_code: "USD" } }],
    });

    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      components: ["paypal-payments"],
      pageType: "checkout",
    });

    const paymentMethods = await sdkInstance.hydrateEligibleMethods(
      customEligibilityResponse,
    );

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

@type {object}
*/
const paymentSessionOptions = {
  createOrder,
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
    renderAlert({
      type: "warning",
      message: `onCancel() callback called ${data.orderId ?? ""}`,
    });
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

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@param {{ productCode: string, countryCode: string }} paylaterPaymentMethodDetails -
  The result of `paymentMethods.getDetails("paylater")`.
@returns {Promise<void>}
*/
async function configurePayLaterButton(
  sdkInstance,
  paylaterPaymentMethodDetails,
) {
  const paylaterPaymentSession =
    sdkInstance.createPayLaterOneTimePaymentSession(paymentSessionOptions);

  const { productCode, countryCode } = paylaterPaymentMethodDetails;
  const paylaterButton = document.querySelector("#paylater-button");

  paylaterButton.productCode = productCode;
  paylaterButton.countryCode = countryCode;
  paylaterButton.removeAttribute("hidden");

  paylaterButton.addEventListener("click", async () => {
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

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@param {{ countryCode: string }} paypalCreditPaymentMethodDetails -
  The result of `paymentMethods.getDetails("credit")`.
@returns {Promise<void>}
*/
async function configurePayPalCreditButton(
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
Sends the customer and purchase details to the merchant server's custom
eligibility API. The response is passed to `sdkInstance.hydrateEligibleMethods()`.

@async
@param {object} findEligibleMethodsPayload - The customer, preferences and
  purchase units for the eligibility check.
@returns {Promise<object | undefined>} The eligibility response, or undefined
  if the request failed.
*/
async function customFindEligibleMethods(findEligibleMethodsPayload) {
  try {
    const response = await fetch("/paypal-api/payments/find-eligible-methods", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(findEligibleMethodsPayload),
    });
    if (!response.ok) {
      throw new Error("Failed to find eligible methods");
    }
    const jsonResponse = await response.json();
    console.log(jsonResponse);
    renderAlert({
      type: "info",
      message: "Custom Eligibility API call is successful",
    });

    return jsonResponse;
  } catch {
    renderAlert({ type: "danger", message: "Custom Eligibility API failed" });
  }
}

/**
Called by the SDK when the buyer clicks a button and `session.start()` runs.
Asks the merchant server to create the order.

@async
@function createOrder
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

  return { orderId: data.id };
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
