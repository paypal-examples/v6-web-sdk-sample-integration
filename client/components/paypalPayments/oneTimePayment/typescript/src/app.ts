import {
  loadCoreSdkScript,
  type SdkInstance,
  type OnApproveDataOneTimePayments,
  type OnCancelDataOneTimePayments,
  type OnErrorData,
  type FindEligibleMethodsGetDetails,
  type PayPalOneTimePaymentSessionOptions,
} from "@paypal/paypal-js";

import { createOrderApiCall, captureOrderApiCall } from "./orders";
import { renderAlert } from "./alert";

type AppSdkInstance = SdkInstance<["paypal-payments"]>;

const paypalGlobalNamespace = await loadCoreSdkScript({
  environment: "sandbox",
});

if (!paypalGlobalNamespace) {
  throw new Error("PayPal Core SDK script failed to load");
}

try {
  const clientId = await getBrowserSafeClientId();
  const sdkInstance = await paypalGlobalNamespace.createInstance({
    clientId,
    components: ["paypal-payments"],
    pageType: "checkout",
  });

  const paymentMethods = await sdkInstance.findEligibleMethods({
    currencyCode: "USD",
  });

  const paymentSessionOptions = getSharedPaymentSessionOptions();

  if (paymentMethods.isEligible("paypal")) {
    configurePayPalButton({ sdkInstance, paymentSessionOptions });
  }

  if (paymentMethods.isEligible("paylater")) {
    setupPayLaterButton({
      sdkInstance,
      paylaterPaymentMethodDetails: paymentMethods.getDetails("paylater"),
      paymentSessionOptions,
    });
  }

  if (paymentMethods.isEligible("credit")) {
    setupPayPalCreditButton({
      sdkInstance,
      creditPaymentMethodDetails: paymentMethods.getDetails("credit"),
      paymentSessionOptions,
    });
  }
} catch (error) {
  renderAlert({
    type: "danger",
    message: "Failed to initialize the PayPal Web SDK",
  });
  console.error(error);
}

/**
Creates a PayPal one-time payment session and shows the PayPal button. When
the buyer clicks it, the session is started.

@param {object} params
@param {AppSdkInstance} params.sdkInstance - The instance returned by `createInstance()`.
@param {PayPalOneTimePaymentSessionOptions} params.paymentSessionOptions - The
  callbacks for the session.
@returns {void}
*/
function configurePayPalButton({
  sdkInstance,
  paymentSessionOptions,
}: {
  sdkInstance: AppSdkInstance;
  paymentSessionOptions: PayPalOneTimePaymentSessionOptions;
}) {
  const paypalPaymentSession = sdkInstance.createPayPalOneTimePaymentSession(
    paymentSessionOptions,
  );

  const paypalButton = document.querySelector("#paypal-button");
  paypalButton?.removeAttribute("hidden");

  paypalButton?.addEventListener("click", async () => {
    try {
      await paypalPaymentSession.start();

      renderAlert({ type: "info", message: "Order successfully created" });
    } catch (error) {
      console.error(error);
    }
  });
}

/**
Creates a Pay Later one-time payment session and shows the Pay Later button,
if the button and the payment method details are available. When the buyer
clicks it, the session is started.

@param {object} params
@param {AppSdkInstance} params.sdkInstance - The instance returned by `createInstance()`.
@param {FindEligibleMethodsGetDetails<"paylater">} params.paylaterPaymentMethodDetails -
  The result of `paymentMethods.getDetails("paylater")`.
@param {PayPalOneTimePaymentSessionOptions} params.paymentSessionOptions - The
  callbacks for the session.
@returns {void}
*/
function setupPayLaterButton({
  sdkInstance,
  paylaterPaymentMethodDetails,
  paymentSessionOptions,
}: {
  sdkInstance: AppSdkInstance;
  paylaterPaymentMethodDetails: FindEligibleMethodsGetDetails<"paylater">;
  paymentSessionOptions: PayPalOneTimePaymentSessionOptions;
}) {
  const paylaterPaymentSession =
    sdkInstance.createPayLaterOneTimePaymentSession(paymentSessionOptions);

  const { productCode, countryCode } = paylaterPaymentMethodDetails;
  const paylaterButton = document.querySelector("#paylater-button");

  if (!(paylaterButton && productCode && countryCode)) {
    return;
  }

  paylaterButton.setAttribute("productCode", productCode);
  paylaterButton.setAttribute("countryCode", countryCode);
  paylaterButton?.removeAttribute("hidden");

  paylaterButton?.addEventListener("click", async () => {
    try {
      await paylaterPaymentSession.start();

      renderAlert({ type: "info", message: "Order successfully created" });
    } catch (error) {
      console.error(error);
    }
  });
}

/**
Creates a PayPal Credit one-time payment session and shows the PayPal Credit
button, if the button and the country code are available. When the buyer
clicks it, the session is started.

@param {object} params
@param {AppSdkInstance} params.sdkInstance - The instance returned by `createInstance()`.
@param {FindEligibleMethodsGetDetails<"credit">} params.creditPaymentMethodDetails -
  The result of `paymentMethods.getDetails("credit")`.
@param {PayPalOneTimePaymentSessionOptions} params.paymentSessionOptions - The
  callbacks for the session.
@returns {void}
*/
function setupPayPalCreditButton({
  sdkInstance,
  creditPaymentMethodDetails,
  paymentSessionOptions,
}: {
  sdkInstance: AppSdkInstance;
  creditPaymentMethodDetails: FindEligibleMethodsGetDetails<"credit">;
  paymentSessionOptions: PayPalOneTimePaymentSessionOptions;
}) {
  const paypalCreditPaymentSession =
    sdkInstance.createPayPalCreditOneTimePaymentSession(paymentSessionOptions);

  const { countryCode } = creditPaymentMethodDetails;
  const paypalCreditButton = document.querySelector("#paypal-credit-button");

  if (!(paypalCreditButton && countryCode)) {
    return;
  }

  paypalCreditButton.setAttribute("countryCode", countryCode);
  paypalCreditButton.removeAttribute("hidden");

  paypalCreditButton.addEventListener("click", async () => {
    try {
      await paypalCreditPaymentSession.start();

      renderAlert({ type: "info", message: "Order successfully created" });
    } catch (error) {
      console.error(error);
    }
  });
}

/**
Returns the callbacks shared by the PayPal, Pay Later, and PayPal Credit
one-time payment sessions. Every session type accepts the same options.

@returns {PayPalOneTimePaymentSessionOptions} The session callbacks.
*/
function getSharedPaymentSessionOptions() {
  return {
    createOrder: createOrderApiCall,
    /**
    Called when the buyer approves the payment. Captures the order on the
    merchant server.

    @async
    @function onApprove
    @param {OnApproveDataOneTimePayments} data - The approved order.
    @returns {Promise<void>}
    */
    async onApprove(data: OnApproveDataOneTimePayments) {
      console.log("onApprove", data);
      const orderData = await captureOrderApiCall({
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
    @param {OnCancelDataOneTimePayments} data - The order id, if the SDK provides one.
    */
    onCancel(data: OnCancelDataOneTimePayments) {
      console.log("onCancel", data);
      renderAlert({
        type: "warning",
        message: `onCancel() callback called ${data.orderId ?? ""}`,
      });
    },
    /**
    Called when the SDK or one of the other callbacks hits an error.

    @function onError
    @param {OnErrorData} error - The error that was thrown.
    */
    onError(error: OnErrorData) {
      console.log("onError", error);
      renderAlert({
        type: "danger",
        message: `onError() callback called: ${error}`,
      });
    },
  };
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
    throw new Error("Failed to fetch clientId");
  }

  type ClientIdResponse = {
    clientId: string;
  };

  const { clientId }: ClientIdResponse = await response.json();
  return clientId;
}
