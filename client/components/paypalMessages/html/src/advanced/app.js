/**
Initializes the PayPal Web SDK and renders the PayPal message. Called when
the SDK script loads.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientId = await getBrowserSafeClientId();
    const sdkInstance = await window.paypal.createInstance({
      clientId,
      components: ["paypal-messages"],
    });
    createMessage(sdkInstance);
  } catch (error) {
    console.error(error);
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
Renders the PayPal message into the `#paypal-message` element once its
content is ready.

@async
@param {object} sdkInstance - The instance returned by `paypal.createInstance()`.
@returns {Promise<object>} The message content.
*/
async function createMessage(sdkInstance) {
  const messagesInstance = sdkInstance.createPayPalMessages();
  const messageElement = document.querySelector("#paypal-message");

  sdkInstance.createPayPalMessages({
    buyerCountry: "US",
    currencyCode: "USD",
  });

  const content = await messagesInstance.fetchContent({
    textColor: "MONOCHROME",
    onReady: (content) => {
      messageElement.setContent(content);
    },
  });

  return content;
}
