/**
Initializes the PayPal Web SDK, checks whether Google Pay is available, and
renders the Google Pay button when the buyer can pay with Google Pay. This
function is invoked by the SDK script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      components: ["googlepay-payments"],
      pageType: "checkout",
    });

    const isGooglePaySDKAvailable =
      window.google && google.payments.api.PaymentsClient;

    if (!isGooglePaySDKAvailable) {
      return renderAlert({
        type: "warning",
        message: "GooglePay SDK is not available",
      });
    }

    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "USD",
    });

    if (paymentMethods.isEligible("googlepay")) {
      const googlePayPaymentMethodDetails =
        paymentMethods.getDetails("googlepay");
      configureGooglePayButton(sdkInstance, googlePayPaymentMethodDetails);
    } else {
      renderAlert({ type: "warning", message: "GooglePay is not eligible" });
    }
  } catch (error) {
    console.error(error);
  }
}

/**
Builds the transaction info for the Google Pay payment request. The subtotal
and tax are derived from the purchase amount, which is shown as the total.

@param {string} purchaseAmount - The total amount, for example "10.00".
@param {string} countryCode - The country code from the Google Pay config.
@returns {object} The `transactionInfo` for the payment data request.
*/
function getGoogleTransactionInfo(purchaseAmount, countryCode) {
  const totalAmount = Number(purchaseAmount);
  const subtotal = (totalAmount * 0.9).toFixed(2);
  const tax = (totalAmount * 0.1).toFixed(2);

  return {
    displayItems: [
      {
        label: "Subtotal",
        type: "SUBTOTAL",
        price: subtotal,
      },
      {
        label: "Tax",
        type: "TAX",
        price: tax,
      },
    ],
    countryCode: countryCode,
    currencyCode: "USD",
    totalPriceStatus: "FINAL",
    totalPrice: purchaseAmount,
    totalPriceLabel: "Total",
  };
}

/**
Builds the Google Pay payment data request from the config returned by the SDK.

@async
@param {string} purchaseAmount - The total amount, for example "10.00".
@param {object} googlePayConfig - The config from `googlePaySession.formatConfigForPaymentRequest()`.
@returns {Promise<object>} The payment data request for `paymentsClient.loadPaymentData()`.
*/
async function getGooglePaymentDataRequest(purchaseAmount, googlePayConfig) {
  const {
    allowedPaymentMethods,
    merchantInfo,
    apiVersion,
    apiVersionMinor,
    countryCode,
  } = googlePayConfig;

  const baseRequest = {
    apiVersion,
    apiVersionMinor,
  };
  const paymentDataRequest = Object.assign({}, baseRequest);

  paymentDataRequest.allowedPaymentMethods = allowedPaymentMethods;
  paymentDataRequest.transactionInfo = getGoogleTransactionInfo(
    purchaseAmount,
    countryCode,
  );

  paymentDataRequest.merchantInfo = merchantInfo;
  paymentDataRequest.callbackIntents = ["PAYMENT_AUTHORIZATION"];

  return paymentDataRequest;
}

/**
Called by Google Pay after the buyer authorizes the payment. Creates the order,
confirms it with the Google Pay payment data, and captures it when no more
buyer action is required.

@async
@function onPaymentAuthorized
@param {string} purchaseAmount - The total amount, for example "10.00".
@param {object} paymentData - The payment data returned by Google Pay.
@param {object} googlePaySession - The session returned by `sdkInstance.createGooglePayOneTimePaymentSession()`.
@returns {Promise<{ transactionState: "SUCCESS" | "ERROR", error?: { message: string } }>} The result Google Pay uses to close the sheet.
*/
async function onPaymentAuthorized(
  purchaseAmount,
  paymentData,
  googlePaySession,
) {
  try {
    const id = await createOrder();

    const { status } = await googlePaySession.confirmOrder({
      orderId: id,
      paymentMethodData: paymentData.paymentMethodData,
    });

    if (status !== "PAYER_ACTION_REQUIRED") {
      const orderData = await captureOrder({ orderId: id });
      console.log(JSON.stringify(orderData, undefined, 2));
    }

    renderAlert({
      type: "success",
      message: "Completed order with GooglePay",
    });

    return { transactionState: "SUCCESS" };
  } catch (error) {
    console.error("Payment authorization error:", error);
    renderAlert({
      type: "danger",
      message: "Payment authorization error",
    });

    return {
      transactionState: "ERROR",
      error: {
        message: error.message,
      },
    };
  }
}

/**
Loads the Google Pay payment data when the Google Pay button is clicked.

@async
@param {string} purchaseAmount - The total amount, for example "10.00".
@param {object} paymentsClient - The `google.payments.api.PaymentsClient` instance.
@param {object} googlePayConfig - The config from `googlePaySession.formatConfigForPaymentRequest()`.
@returns {Promise<void>}
*/
async function onGooglePayButtonClick(
  purchaseAmount,
  paymentsClient,
  googlePayConfig,
) {
  try {
    const paymentDataRequest = await getGooglePaymentDataRequest(
      purchaseAmount,
      googlePayConfig,
    );

    await paymentsClient.loadPaymentData(paymentDataRequest);
  } catch (error) {
    console.error(error);
    renderAlert({
      type: "danger",
      message: "GooglePay failed to load payment data",
    });
  }
}

/**
Creates the Google Pay payment client and renders the Google Pay button when
Google Pay is ready to pay.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@param {object} googlePayPaymentMethodDetails - The result of `paymentMethods.getDetails("googlepay")`.
@returns {Promise<void>}
*/
async function configureGooglePayButton(
  sdkInstance,
  googlePayPaymentMethodDetails,
) {
  const googlePaySession = sdkInstance.createGooglePayOneTimePaymentSession();
  const purchaseAmount = "10.00";

  try {
    const paymentsClient = new google.payments.api.PaymentsClient({
      environment: "TEST", // Change to "PRODUCTION" for live transactions
      paymentDataCallbacks: {
        /**
        Called by Google Pay when the buyer authorizes the payment. Delegates to
        `onPaymentAuthorized()` with the purchase amount and Google Pay session.

        @async
        @param {object} paymentData - The payment data returned by Google Pay.
        @returns {Promise<object>} The transaction state for Google Pay.
        */
        onPaymentAuthorized: (paymentData) =>
          onPaymentAuthorized(purchaseAmount, paymentData, googlePaySession),
      },
    });

    const googlePayConfig = googlePaySession.formatConfigForPaymentRequest(
      googlePayPaymentMethodDetails.config,
    );

    const isReadyToPay = await paymentsClient.isReadyToPay({
      allowedPaymentMethods: googlePayConfig.allowedPaymentMethods,
      apiVersion: googlePayConfig.apiVersion,
      apiVersionMinor: googlePayConfig.apiVersionMinor,
    });

    if (isReadyToPay.result) {
      const button = paymentsClient.createButton({
        onClick: () =>
          onGooglePayButtonClick(
            purchaseAmount,
            paymentsClient,
            googlePayConfig,
          ),
      });

      document.querySelector("#googlepay-button-container").append(button);
    }
  } catch (error) {
    console.error("Setup error:", error);
    renderAlert({ type: "danger", message: "GooglePay setup error" });
  }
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
Asks the merchant server to create a PayPal order for the one-time payment.

@async
@returns {Promise<string>} The id of the newly created order.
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

  return id;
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
Shows a message in the page's `<alert-component>`.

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
