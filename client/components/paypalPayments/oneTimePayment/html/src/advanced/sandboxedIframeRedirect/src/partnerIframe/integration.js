/**
Holds the state of the partner iframe, such as the active payment session.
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
Returns the merchant page's URL, which is passed in the iframe's `returnTo`
query parameter. The iframe's SDK instance uses it to check and resume the
redirect flow. PayPal appends the redirect flow's query params to the merchant
page's URL, not to this iframe's URL, since the merchant page is what actually
left and came back.

@returns {string | null} The merchant page URL, or null if it was not passed.
*/
function getReturnToUrl() {
  return new URLSearchParams(location.search).get("returnTo");
}

/**
Listens for messages from the merchant (parent) page and shows the last
message received.

@returns {void}
*/
function setupPostMessageListener() {
  window.addEventListener("message", (event) => {
    // It's very important to check that the `origin` is expected to prevent XSS attacks!
    if (event.origin !== getParentOrigin()) {
      return;
    }

    const statusContainer = document.querySelector("#postMessageStatus");
    statusContainer.innerHTML = JSON.stringify(event.data);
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
Shows the iframe's origin on the page.

@returns {void}
*/
function setupIframeOriginDisplay() {
  document.querySelector("#iframeDomain").innerHTML = location.origin;
}

/**
Callbacks for the PayPal one-time payment session. Each callback forwards the
result to the merchant page with a postMessage.

@type {object}
*/
const paymentSessionOptions = {
  createOrder: createRedirectOrder,
  /**
  Called when the buyer approves the payment. Captures the order and tells the
  merchant page the payment was approved.

  @async
  @function onApprove
  @param {{ orderId: string }} data - The approved order.
  @returns {Promise<void>}
  */
  async onApprove(data) {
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
  onCancel(data) {
    sendPostMessageToParent({
      eventName: "payment-flow-canceled",
      data: { orderId: data?.orderId },
    });
  },
  /**
  Called when the SDK or one of the other callbacks hits an error. Tells the
  merchant page the payment hit an error.

  @function onError
  @param {{ orderId?: string }} data - The order id, if the SDK provides one.
  */
  onError(data) {
    sendPostMessageToParent({
      eventName: "payment-flow-error",
      data: { orderId: data?.orderId },
    });
  },
};

/**
Shows the PayPal button. When the buyer clicks it, the session is started in
the redirect presentation mode. The redirect is left to the merchant page, so
the `redirectURL` is sent to it with a postMessage.

@param {object} paymentSession - The PayPal one-time payment session.
@returns {void}
*/
function configurePayPalButton(paymentSession) {
  const paypalButton = document.querySelector("#paypal-button");
  paypalButton.removeAttribute("hidden");

  paypalButton.addEventListener("click", async () => {
    sendPostMessageToParent({ eventName: "payment-flow-start" });

    try {
      const { redirectURL } = await paymentSession.start({
        presentationMode: "redirect",
        // `autoRedirect` must be disabled, since, by default, the SDK performs the
        // redirect itself via `window.top.location.assign()`, which a cross-origin
        // sandboxed iframe cannot do without the `allow-top-navigation` sandbox
        // permission.
        autoRedirect: { enabled: false },
      });

      if (redirectURL) {
        sendPostMessageToParent({
          eventName: "redirect-requested",
          data: { redirectURL },
        });
      }
    } catch (error) {
      console.error(error);
      sendPostMessageToParent({
        eventName: "payment-flow-error",
        data: { message: String(error) },
      });
    }
  });
}

/**
Initializes the PayPal Web SDK inside the partner iframe. If the buyer is
returning from a PayPal redirect, the payment is resumed. Otherwise, the
PayPal button is set up. This function is invoked by the SDK script tag's
"onload" event.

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

  setupIframeOriginDisplay();
  setupPostMessageListener();

  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      components: ["paypal-payments"],
      pageType: "checkout",
    });

    pageState.paymentSession = sdkInstance.createPayPalOneTimePaymentSession(
      paymentSessionOptions,
    );

    const returnToUrl = getReturnToUrl();
    if (pageState.paymentSession.hasReturned(returnToUrl)) {
      sendPostMessageToParent({ eventName: "payment-flow-resuming" });
      await pageState.paymentSession.resume(returnToUrl);
    } else {
      configurePayPalButton(pageState.paymentSession);
    }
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
to create a PayPal order that redirects the buyer back to the merchant page.

@async
@function createRedirectOrder
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
async function createRedirectOrder() {
  const merchantReturnUrl = getReturnToUrl();

  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-paypal-one-time-payment-with-redirect",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        returnUrl: merchantReturnUrl,
        cancelUrl: merchantReturnUrl,
      }),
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
