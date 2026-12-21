/**
The PayPal SDK instance. Shared with fastlane.js, which is loaded by a separate
script tag.

@type {object}
*/
let sdkInstance;
/**
The Fastlane component. Shared with fastlane.js, which is loaded by a separate
script tag.

@type {object}
*/
let fastlane;
/**
Initializes the PayPal Web SDK, creates the Fastlane component, and sets up the
Fastlane checkout. This function is invoked by the SDK script tag's "onload"
event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  try {
    const clientToken = await getBrowserSafeClientToken();

    // Shared with fastlane.js, which is loaded by a separate <script> tag.
    // eslint-disable-next-line unicorn/no-top-level-assignment-in-function
    sdkInstance = await window.paypal.createInstance({
      clientToken,
      pageType: "product-details",
      clientMetadataId: crypto.randomUUID(),
      components: ["fastlane"],
    });

    // Shared with fastlane.js, which is loaded by a separate <script> tag.
    // eslint-disable-next-line unicorn/no-top-level-assignment-in-function
    fastlane = await sdkInstance.createFastlane();
    setupFastlaneSdk();
  } catch (error) {
    renderAlert({
      type: "danger",
      message: "Failed to initialize the PayPal Web SDK",
    });
    console.error(error);
  }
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
    throw new Error("Failed to fetch client token");
  }
  const { accessToken } = await response.json();

  return accessToken;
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
