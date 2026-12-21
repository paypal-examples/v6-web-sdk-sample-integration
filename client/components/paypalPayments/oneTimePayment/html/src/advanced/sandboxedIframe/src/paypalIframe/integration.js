/**
Holds the state of the PayPal iframe, such as the active payment session.
*/
class PageState {
  state = {
    paymentSession: undefined,
  };

  get paymentSession() {
    return this.state.paymentSession;
  }

  set paymentSession(value) {
    this.state.paymentSession = value;
  }
}

const pageState = new PageState();

/**
Returns the origin of the merchant (parent) page, which is passed in the
iframe's `origin` query parameter.

@returns {string | null} The parent origin, or null if it was not passed.
*/
function getParentOrigin() {
  const parentOrigin = new URLSearchParams(location.search).get("origin");
  return parentOrigin;
}

/**
Listens for messages from the merchant page. A "close-payment-window" message
cancels the active payment session.

@returns {void}
*/
function setupPostMessageListener() {
  window.addEventListener("message", (event) => {
    // It's very important to check that the `origin` is expected to prevent XSS attacks!
    if (event.origin !== getParentOrigin()) {
      return;
    }

    const { eventName } = event.data;

    const statusContainer = document.querySelector("#postMessageStatus");
    statusContainer.innerHTML = JSON.stringify(event.data);

    if (eventName === "close-payment-window") {
      pageState.paymentSession?.cancel();
    }
  });
}

/**
Sends a message to the merchant (parent) page. The message is only delivered
to the parent origin.

@param {object} payload - The message to send, with `eventName` and optional `data`.
@returns {void}
*/
function sendPostMessageToParent(payload) {
  window.parent.postMessage(payload, getParentOrigin());
}

/**
Returns the presentation mode the buyer selected with the radio buttons.

@returns {string} The value of the checked "presentationMode" radio button.
*/
function getSelectedPresentationMode() {
  return document.querySelector("input[name='presentationMode']:checked").value;
}

/**
Notifies the merchant page whenever the buyer changes the presentation mode,
including the initially checked mode.

@returns {void}
*/
function setupPresentationModeRadio() {
  const selector = document.querySelectorAll("input[name='presentationMode']");
  for (const element of selector) {
    element.addEventListener("change", (event) => {
      const { target } = event;
      if (target.checked) {
        sendPostMessageToParent({
          eventName: "presentationMode-changed",
          data: { presentationMode: target.value },
        });
      }
    });

    if (element.checked) {
      sendPostMessageToParent({
        eventName: "presentationMode-changed",
        data: { presentationMode: element.value },
      });
    }
  }
}

/**
Shows the iframe's origin on the page.

@returns {void}
*/
function setupIframeOriginDisplay() {
  const origin = location.origin;
  document.querySelector("#iframeDomain").innerHTML = origin;
}

/**
Creates a PayPal one-time payment session and shows the PayPal button. When
the buyer clicks it, the session is started with the presentation mode and
loading options the buyer selected.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {Promise<void>}
*/
async function configurePayPalButton(sdkInstance) {
  pageState.paymentSession = sdkInstance.createPayPalOneTimePaymentSession({
    createOrder,
    /**
    Called when the buyer approves the payment. Captures the order on the
    merchant server, then tells the merchant page the payment was approved.

    @async
    @function onApprove
    @param {{ orderId: string }} data - The approved order.
    @returns {Promise<void>}
    */
    onApprove: async (data) => {
      const orderData = await captureOrder({
        orderId: data.orderId,
      });

      sendPostMessageToParent({
        eventName: "payment-flow-approved",
        data: orderData,
      });
    },
    /**
    Called when the buyer closes the checkout without approving the payment.
    Tells the merchant page the payment was canceled.

    @function onCancel
    @param {{ orderId?: string }} data - The order id, if the SDK provides one.
    */
    onCancel: (data) => {
      sendPostMessageToParent({
        eventName: "payment-flow-canceled",
        data: {
          orderId: data?.orderId,
        },
      });
    },
    /**
    Called when the SDK or one of the other callbacks hits an error. Tells the
    merchant page the payment was canceled.

    @function onError
    @param {{ orderId?: string }} data - The order id, if the SDK provides one.
    */
    onError: (data) => {
      sendPostMessageToParent({
        eventName: "payment-flow-canceled",
        data: {
          orderId: data?.orderId,
        },
      });
    },
  });

  const paypalButton = document.querySelector("#paypal-button");
  paypalButton.addEventListener("click", async () => {
    const paymentFlowConfig = {
      presentationMode: getSelectedPresentationMode(),
      fullPageOverlay: { enabled: false },
    };

    sendPostMessageToParent({
      eventName: "payment-flow-start",
      data: { paymentFlowConfig },
    });

    try {
      await pageState.paymentSession.start(paymentFlowConfig);
    } catch (error) {
      console.error(error);
    }
  });
}

/**
Initializes the PayPal Web SDK inside the PayPal iframe and sets up the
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
  if (window.setupComplete) {
    return;
  }

  setupPresentationModeRadio();
  setupIframeOriginDisplay();
  setupPostMessageListener();

  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      components: ["paypal-payments"],
      pageType: "checkout",
    });

    configurePayPalButton(sdkInstance);
  } catch (error) {
    console.error(error);
  }

  // Guards against configuring the page twice if this script runs again.
  // eslint-disable-next-line unicorn/no-global-object-property-assignment
  window.setupComplete = true;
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
Called by the SDK when the buyer clicks the button. Asks the merchant server
to create the order.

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
  if (!response.ok) {
    throw new Error("Failed to create order");
  }
  const { id } = await response.json();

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
