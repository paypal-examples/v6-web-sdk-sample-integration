/**
Initializes the PayPal Web SDK and sets up the guest payment button. Called
when the SDK script loads.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      components: ["paypal-guest-payments"],
    });

    configureGuestPaymentButton(sdkInstance);
  } catch (error) {
    console.error(error);
  }
}

/**
Creates the guest payment session with the shipping callbacks, then sets up
the checkout button to start it on click.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {Promise<void>}
*/
async function configureGuestPaymentButton(sdkInstance) {
  try {
    await sdkInstance.findEligibleMethods({
      currencyCode: "USD",
    });

    const paypalGuestPaymentSession =
      await sdkInstance.createPayPalGuestOneTimePaymentSession({
        createOrder,
        onApprove,
        onCancel,
        onWarn,
        onError,
        onShippingAddressChange,
        onShippingOptionsChange,
      });

    document
      .querySelector("#paypal-basic-card-button")
      .addEventListener("click", onClick);

    async function onClick() {
      try {
        const startOptions = {
          presentationMode: "auto",
        };
        await paypalGuestPaymentSession.start(startOptions);
      } catch (error) {
        console.error(error);
      }
    }
  } catch (error) {
    console.error(error);
  }
}

/**
Called by the SDK when the buyer approves the payment. Captures the order on
the merchant server and shows the result.

@async
@function onApprove
@param {{ orderId: string }} data - The approved order.
@returns {Promise<void>}
*/
async function onApprove(data) {
  console.log("onApprove", data);
  const orderData = await captureOrder({
    orderId: data.orderId,
  });
  renderAlert({
    type: "success",
    message: `Order successfully captured! ${JSON.stringify(data)}`,
  });
  console.log("Capture result", orderData);
}

/**
Called by the SDK when the buyer closes the checkout without approving the
payment.

@function onCancel
@param {{ orderId?: string }} data - Details of the cancelled checkout.
@returns {void}
*/
function onCancel(data) {
  renderAlert({ type: "warning", message: "onCancel() callback called" });
  console.log("onCancel", data);
}

/**
Called by the SDK when it reports a warning.

@function onWarn
@param {unknown} error - The warning reported by the SDK.
@returns {void}
*/
function onWarn(error) {
  renderAlert({
    type: "warning",
    message: `onWarn() callback called: ${error}`,
  });
  console.log("onWarn", error);
}

/**
Called by the SDK when an error occurs during checkout.

@function onError
@param {Error} error - The error reported by the SDK.
@returns {void}
*/
function onError(error) {
  renderAlert({
    type: "danger",
    message: `onError() callback called: ${error}`,
  });
  console.log("onError", error);
}

/**
Called by the SDK when the buyer changes the shipping address. It can
validate the address and recalculate taxes and shipping costs. This example
throws an error for any address outside the US.

@function onShippingAddressChange
@param {{ shippingAddress?: { countryCode?: string }, errors?: Record<string, string> }} data - Details of the address the buyer selected.
@returns {void}
@throws {Error} If the address is outside the US.
*/
function onShippingAddressChange(data) {
  console.log("onShippingAddressChange", data);

  const countryCode = data?.shippingAddress?.countryCode ?? "US";
  if (countryCode !== "US") {
    throw new Error(data?.errors?.COUNTRY_ERROR);
  }
}

/**
Called by the SDK when the buyer selects a shipping option. It can
recalculate taxes and shipping costs. This example throws an error for the
unavailable shipping method.

@function onShippingOptionsChange
@param {{ selectedShippingOption?: { id?: string }, errors?: Record<string, string> }} data - Details of the option the buyer selected.
@returns {void}
@throws {Error} If the selected shipping method is unavailable.
*/
function onShippingOptionsChange(data) {
  console.log("onShippingOptionsChange", data);

  const selectedShippingOption = data?.selectedShippingOption?.id;
  if (selectedShippingOption === "SHIP_UNV") {
    throw new Error(data?.errors?.METHOD_UNAVAILABLE);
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
Called by the SDK when checkout starts. Asks the merchant server to create
an order that collects shipping details.

@async
@function createOrder
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createOrder() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-one-time-payment-with-shipping",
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
@param {{ orderId: string }} params - The id of the order to capture.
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
Shows a message in the page's `<alert-component>`, if the page has one.

@param {{ type: "success" | "info" | "warning" | "danger", message: string }} params - The alert type and message.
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
