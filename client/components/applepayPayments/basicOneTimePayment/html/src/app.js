/**
Maps each country offered by the country selector to the currency used for
the order.

@type {Record<string, string>}
*/
const COUNTRY_TO_CURRENCY = { US: "USD", MX: "MXN", BR: "BRL" };

/**
Holds the currency for the next order. It is updated when the buyer changes
the country and read by the createOrder callback.

@type {{ currencyCode: string | undefined }}
*/
const orderState = { currencyCode: undefined };

/**
Initializes the PayPal Web SDK, creates the Apple Pay payment session, and
shows the Apple Pay button when the device can make Apple Pay payments. This
function is invoked by the SDK script tag's "onload" event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    // Using a clientToken (instead of a bare clientId) lets the Web SDK
    // derive the merchantId it needs internally from the token itself, so
    // there's no separate Merchant ID to configure for this example.
    const clientToken = await getBrowserSafeClientToken();
    const sdkInstance = await window.paypal.createInstance({
      clientToken,
      components: ["applepay-payments"],
      pageType: "checkout",
    });

    const countrySelect = document.querySelector("#country-select");
    const currencyDisplay = document.querySelector("#currency-display");
    orderState.currencyCode = COUNTRY_TO_CURRENCY[countrySelect.value];

    // The country/currency selector only affects what currency is used when
    // creating the order below; Apple Pay eligibility itself doesn't depend
    // on currency, so there's no need to re-run findEligibleMethods here.
    countrySelect.addEventListener("change", () => {
      orderState.currencyCode = COUNTRY_TO_CURRENCY[countrySelect.value];
      currencyDisplay.value = orderState.currencyCode;
    });

    const eligibility = await sdkInstance.findEligibleMethods();

    if (!eligibility.isEligible("basic_apple_pay")) {
      return renderAlert({
        type: "warning",
        message: "Basic Apple Pay is not eligible",
      });
    }

    const applePayPaymentSession =
      await sdkInstance.createBasicApplePayOneTimePaymentSession({
        /**
        Called by the SDK when the buyer starts a payment. Creates the order on
        the merchant server in the currency for the selected country.

        @async
        @function createOrder
        @returns {Promise<{ orderId: string }>} The id of the newly created order.
        */
        createOrder: () => createOrder(orderState.currencyCode),
        /**
        Called by the SDK when the buyer approves the payment. Captures the
        order on the merchant server.

        @async
        @function onApprove
        @param {{ orderId: string }} data - The approved order.
        @returns {Promise<void>}
        */
        onApprove: async ({ orderId }) => {
          console.log(`Payment approved, capturing order ${orderId}...`);
          const orderData = await captureOrder({ orderId });
          console.log(JSON.stringify(orderData, undefined, 2));
          renderAlert({
            type: "success",
            message: `Order captured successfully: ${orderId}`,
          });
        },
        /**
        Called by the SDK when the buyer cancels the payment.

        @function onCancel
        */
        onCancel: () => {
          renderAlert({ type: "info", message: "Payment cancelled" });
        },
        /**
        Called by the SDK when the payment fails.

        @function onError
        @param {Error} error - The error reported by the SDK.
        */
        onError: (error) => {
          console.error(error);
          renderAlert({
            type: "danger",
            message: `Payment error: ${error.message ?? error}`,
          });
        },
      });

    if (!(await applePayPaymentSession.canMakePayments())) {
      return renderAlert({
        type: "warning",
        message: "This device cannot make Apple Pay payments",
      });
    }

    document.querySelector("#payment-method-radio-group").hidden = false;
    configureApplePayButton(applePayPaymentSession);
  } catch (error) {
    console.error(error);
    renderAlert({
      type: "danger",
      message: `Failed to initialize Apple Pay: ${error.message ?? error}`,
    });
  }
}

/**
Creates the Apple Pay button and starts the payment session when the button
is clicked.

@param {object} applePayPaymentSession - The session returned by `sdkInstance.createBasicApplePayOneTimePaymentSession()`.
@returns {void}
*/
function configureApplePayButton(applePayPaymentSession) {
  const applePayButton = createApplePayButton();
  applePayButton.addEventListener("click", () =>
    onApplePayButtonClick(applePayPaymentSession),
  );
  document.querySelector("#apple-pay-button-container").append(applePayButton);
}

/**
Starts the Apple Pay payment session. The Web SDK then drives the Apple Pay
sheet on the buyer's behalf.

@async
@param {object} applePayPaymentSession - The session returned by `sdkInstance.createBasicApplePayOneTimePaymentSession()`.
@returns {Promise<void>}
*/
async function onApplePayButtonClick(applePayPaymentSession) {
  try {
    // The Web SDK drives the entire Apple Pay sheet (merchant validation,
    // payment method selection, and authorization) on your behalf.
    await applePayPaymentSession.start();
  } catch (error) {
    console.error(error);
    renderAlert({
      type: "danger",
      message: `Payment cancelled or failed: ${error.message ?? error}`,
    });
  }
}

/**
Creates the Apple Pay button element.

@returns {HTMLButtonElement} The button, not yet added to the page.
*/
function createApplePayButton() {
  const applePayButton = document.createElement("button");
  applePayButton.id = "apple-pay-button";
  applePayButton.textContent = "Checkout";
  return applePayButton;
}

/**
Fetches a browser-safe client token from the merchant server.

@async
@returns {Promise<string>} The access token used to create the SDK instance.
@throws {Error} If the request fails.
*/
async function getBrowserSafeClientToken() {
  const response = await fetch("/paypal-api/auth/browser-safe-client-token", {
    headers: {
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    const errorBody = await response.text();
    const message = `Failed to get browser-safe client token: ${response.status} ${response.statusText}${errorBody ? ` - ${errorBody}` : ""}`;
    renderAlert({ type: "danger", message });
    throw new Error(message);
  }

  const { accessToken } = await response.json();

  return accessToken;
}

/**
Asks the merchant server to create an order for the cart in the given
currency.

@async
@param {string | undefined} currencyCode - The currency of the order.
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createOrder(currencyCode) {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-one-time-payment",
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
        currencyCode,
      }),
    },
  );

  if (!response.ok) {
    const errorBody = await response.text();
    const message = `Failed to create order: ${response.status} ${response.statusText}${errorBody ? ` - ${errorBody}` : ""}`;
    renderAlert({ type: "danger", message });
    throw new Error(message);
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
    const errorBody = await response.text();
    const message = `Failed to capture order ${orderId}: ${response.status} ${response.statusText}${errorBody ? ` - ${errorBody}` : ""}`;
    renderAlert({ type: "danger", message });
    throw new Error(message);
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
