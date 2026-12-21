/**
The Fastlane component. Shared with fastlane.js, which is loaded by a separate
script tag.

@type {object}
*/
let fastlane;
/**
Creates the PayPal SDK instance and the Fastlane component, then sets up the
Fastlane checkout. This function is invoked by the SDK script tag's "onload"
event.

@async
@function onPayPalWebSdkLoaded
@returns {Promise<void>}
*/
async function onPayPalWebSdkLoaded() {
  const clientToken = await getBrowserSafeClientToken();

  const sdkInstance = await window.paypal.createInstance({
    clientToken,
    pageType: "product-details",
    clientMetadataId: crypto.randomUUID(),
    components: ["fastlane"],
  });

  // Shared with fastlane.js, which is loaded by a separate <script> tag.
  // eslint-disable-next-line unicorn/no-top-level-assignment-in-function
  fastlane = await sdkInstance.createFastlane();
  setupFastlaneSdk();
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
