/**
Initializes the PayPal Web SDK, determines whether Apple Pay is eligible,
and sets up the Apple Pay button. This function is invoked by the SDK
script tag's "onload" event.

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
      components: ["applepay-payments"],
      pageType: "checkout",
    });

    const isApplePaySDKAvailable =
      window.ApplePaySession && ApplePaySession.canMakePayments();

    if (!isApplePaySDKAvailable) {
      renderAlert({
        type: "warning",
        message: "ApplePay SDK is not available",
      });
      return;
    }

    const paymentMethods = await sdkInstance.findEligibleMethods({
      currencyCode: "USD",
      paymentFlow: "VAULT_WITH_PAYMENT",
    });

    if (paymentMethods.isEligible("applepay")) {
      const applePayPaymentMethodDetails =
        paymentMethods.getDetails("applepay");
      configureApplePayButton(sdkInstance, applePayPaymentMethodDetails);
    } else {
      renderAlert({ type: "warning", message: "ApplePay is not eligible" });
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
Creates the Apple Pay button and starts the Apple Pay session when the button
is clicked.

@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@param {object} applePayPaymentMethodDetails - The result of `paymentMethods.getDetails("applepay")`.
@returns {void}
*/
function configureApplePayButton(sdkInstance, applePayPaymentMethodDetails) {
  const paypalSdkApplePayPaymentSession =
    sdkInstance.createApplePayOneTimePaymentSession();

  const applePayButton = createApplePayButton();
  document.querySelector("#apple-pay-button-container").append(applePayButton);

  applePayButton.addEventListener("click", () => {
    try {
      startApplePaySession({
        paypalSdkApplePayPaymentSession,
        applePayPaymentMethodDetails,
      });
    } catch (error) {
      renderAlert({
        type: "danger",
        message: `Apple Pay Button click failure: ${error.message}`,
      });
      console.error(error);
    }
  });
}

/**
Starts an Apple Pay payment session for the order. Apple requires
`ApplePaySession.begin()` to run synchronously from the click handler, so this
function must not await anything before calling it.

@param {{ paypalSdkApplePayPaymentSession: object, applePayPaymentMethodDetails: object }} params
@returns {void}
*/
function startApplePaySession({
  paypalSdkApplePayPaymentSession,
  applePayPaymentMethodDetails,
}) {
  const paymentRequest = {
    ...paypalSdkApplePayPaymentSession.formatConfigForPaymentRequest(
      applePayPaymentMethodDetails.config,
    ),
    countryCode: "US",
    currencyCode: "USD",
    requiredBillingContactFields: ["name", "phone", "email", "postalAddress"],
    requiredShippingContactFields: [],
    total: {
      label: "Demo (Card is not charged)",
      // amount passed to ApplePay must match amount passed into the PayPal Order on the server-side
      amount: "20.00",
      type: "final",
    },
  };

  const appleSdkApplePayPaymentSession = new ApplePaySession(4, paymentRequest);

  /**
  Called by Apple Pay when the sheet opens. Validates the merchant with PayPal
  and passes the merchant session back to Apple Pay.

  @async
  @param {object} event - The Apple Pay event, which includes `validationURL`.
  @returns {Promise<void>}
  */
  appleSdkApplePayPaymentSession.onvalidatemerchant = async (event) => {
    try {
      const payload = await paypalSdkApplePayPaymentSession.validateMerchant({
        validationUrl: event.validationURL,
      });
      appleSdkApplePayPaymentSession.completeMerchantValidation(
        payload.merchantSession,
      );
    } catch (error) {
      renderAlert({
        type: "danger",
        message: `PayPal merchant validation failed: ${error.message}`,
      });
      console.error(error);
      appleSdkApplePayPaymentSession.abort();
    }
  };

  appleSdkApplePayPaymentSession.onpaymentmethodselected = () => {
    appleSdkApplePayPaymentSession.completePaymentMethodSelection({
      newTotal: paymentRequest.total,
    });
  };

  /**
  Called by Apple Pay after the buyer authorizes the payment. Creates the
  vaulted order, confirms it with the Apple Pay token, captures it, and
  completes the Apple Pay sheet.

  @async
  @param {object} event - The Apple Pay event, which includes `payment` with the token and contacts.
  @returns {Promise<void>}
  */
  appleSdkApplePayPaymentSession.onpaymentauthorized = async (event) => {
    try {
      const createOrderData = await createOrderRequest();
      renderAlert({
        type: "info",
        message: `Order successfully created: ${createOrderData.id}`,
      });
      console.log("Create order result", createOrderData);

      await paypalSdkApplePayPaymentSession.confirmOrder({
        orderId: createOrderData.id,
        token: event.payment.token,
        billingContact: event.payment.billingContact,
        shippingContact: event.payment.shippingContact,
      });

      const captureOrderData = await captureOrderRequest({
        orderId: createOrderData.id,
      });
      console.log("Capture order result", captureOrderData);

      appleSdkApplePayPaymentSession.completePayment({
        status: ApplePaySession.STATUS_SUCCESS,
      });
      renderAlert({
        type: "success",
        message: `Order successfully captured! ${createOrderData.id}`,
      });
    } catch (error) {
      appleSdkApplePayPaymentSession.completePayment({
        status: ApplePaySession.STATUS_FAILURE,
      });
      renderAlert({
        type: "danger",
        message: `Apple Pay payment failed: ${error.message}`,
      });
      console.error(error);
    }
  };

  appleSdkApplePayPaymentSession.addEventListener("cancel", () => {
    renderAlert({ type: "warning", message: "Apple Pay was canceled" });
  });

  appleSdkApplePayPaymentSession.begin();
}

/**
Creates the Apple Pay button element.

@returns {HTMLElement} The `<apple-pay-button>` element, not yet added to the page.
*/
function createApplePayButton() {
  const applePayButton = document.createElement("apple-pay-button");
  applePayButton.id = "apple-pay-button";
  applePayButton.setAttribute("buttonstyle", "black");
  applePayButton.setAttribute("type", "buy");
  applePayButton.setAttribute("locale", "en-US");

  applePayButton.style.setProperty("--apple-pay-button-width", "150px");
  applePayButton.style.setProperty("--apple-pay-button-height", "40px");
  applePayButton.style.setProperty("--apple-pay-button-border-radius", "5px");

  return applePayButton;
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
Asks the merchant server to create a PayPal order that vaults the buyer's
Apple Pay payment method.

@async
@returns {Promise<{ id: string }>} The created order.
@throws {Error} If the order could not be created.
*/
async function createOrderRequest() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-apple-pay-one-time-payment-with-vault",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        cart: [
          {
            // $20 amount (2 baseballs at $10 each)
            sku: "3xk9m4n2",
            quantity: 2,
          },
        ],
        currencyCode: "USD",
      }),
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
