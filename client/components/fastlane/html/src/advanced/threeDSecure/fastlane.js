// Must match the order total the server calculates (its default cart: 2 x 75.00 + 1 x 55.00).
const ORDER_AMOUNT = "205.00";
const ORDER_CURRENCY = "USD";

/**
Runs 3D Secure authentication for the Fastlane payment token. Resolves with the
token to use for the order, or undefined when the order must not be created.

@async
@param {string} paymentToken - The single-use payment token from Fastlane.
@returns {Promise<string | undefined>} The token to create the order with, or undefined when the order must not be created.
*/
async function authenticateWith3DS(paymentToken) {
  // A new helper per authentication, since it holds the state of one flow.
  const threeDomainSecure = sdkInstance.createFastlaneThreeDomainSecure();

  const isEligible = await threeDomainSecure.isEligible({
    amount: ORDER_AMOUNT,
    currency: ORDER_CURRENCY,
    nonce: paymentToken,
    // Always challenge so the demo shows the flow; omit to challenge only when the issuer requires it.
    threeDSRequested: true,
    transactionContext: {
      experience_context: {
        brand_name: "Demo Merchant",
        locale: "en-US",
        // Used if the challenge falls back to a full-page redirect.
        return_url: location.href,
        cancel_url: location.href,
      },
    },
  });

  if (!isEligible) {
    console.log("Card is not eligible for 3D Secure, continuing without it");
    return paymentToken;
  }

  // authenticationState: "succeeded" | "errored" | "cancelled"
  // liabilityShift (optional): "POSSIBLE" | "YES" | "NO" | "UNKNOWN"
  const { authenticationState, liabilityShift, nonce } =
    await threeDomainSecure.show();
  console.log("3DS result", { authenticationState, liabilityShift });

  if (authenticationState === "cancelled") {
    renderAlert({
      type: "warning",
      message: "3D Secure canceled. Try again or use a different card.",
    });
    return;
  }

  // Do not continue unless the buyer authenticated and liability may shift to the issuer.
  const isLiabilityMayShift =
    liabilityShift === "POSSIBLE" || liabilityShift === "YES";
  if (authenticationState !== "succeeded" || !isLiabilityMayShift) {
    renderAlert({
      type: "danger",
      message: `Payment failed 3D Secure check: "authenticationState: ${authenticationState}, liabilityShift: ${liabilityShift}"`,
    });
    return;
  }

  // The enriched token replaces the original one and carries the 3DS result.
  return nonce;
}

/**
Authenticates the payment token with 3D Secure, creates the order, and shows
the result. Called when the buyer submits the checkout form.

@async
@param {string} paymentToken - The single-use payment token from Fastlane.
@returns {Promise<void>}
*/
async function submitOrder(paymentToken) {
  try {
    const orderToken = await authenticateWith3DS(paymentToken);
    if (!orderToken) {
      return;
    }

    const orderResponse = await createOrder(orderToken);
    console.log("orderResponse:", orderResponse);

    if (orderResponse.status === "COMPLETED") {
      renderAlert({
        type: "success",
        message: "Order successfully captured!",
      });
    } else {
      renderAlert({
        type: "danger",
        message: "There was an issue processing your order. Please try again.",
      });
    }
  } catch (error) {
    renderAlert({
      type: "danger",
      message: `Payment flow error: ${error.message}`,
    });
    console.error(error);
  }
}

/**
Renders the Fastlane watermark and sets up the email lookup, then shows the
member or guest checkout experience. Called by `onPayPalWebSdkLoaded()` in
fastlaneSdkComponent.js.

@async
@returns {Promise<void>}
*/
async function setupFastlaneSdk() {
  fastlane.setLocale("en_us");

  const fastlaneWatermark = await fastlane.FastlaneWatermarkComponent({
    includeAdditionalInfo: true,
  });
  fastlaneWatermark.render("#watermark-container");

  const emailInput = document.querySelector("#email-input");
  const emailSubmitButton = document.querySelector("#email-submit-button");
  emailSubmitButton.addEventListener("click", async (event) => {
    event.preventDefault();

    const { customerContextId } = await fastlane.identity.lookupCustomerByEmail(
      emailInput.value,
    );

    let shouldRenderFastlaneMemberExperience = false;
    let profileData;
    if (customerContextId) {
      const response =
        await fastlane.identity.triggerAuthenticationFlow(customerContextId);

      if (response.authenticationState === "succeeded") {
        shouldRenderFastlaneMemberExperience = true;
        profileData = response.profileData;
      }
    }

    const emailForm = document.querySelector("#email-form");
    emailForm.setAttribute("hidden", true);

    const submitOrderButton = document.querySelector("#submit-button");
    submitOrderButton.removeAttribute("hidden");

    if (shouldRenderFastlaneMemberExperience) {
      renderFastlaneMemberExperience(profileData);
    } else {
      renderFastlaneGuestExperience();
    }
  });
}

/**
Displays the shipping address in the shipping display container.

@param {{ name: { fullName: string }, address: { adminArea2: string, adminArea1: string, postalCode: string } }} shippingAddress - The shipping address from the Fastlane profile.
@returns {void}
*/
function setShippingAddressDisplay(shippingAddress) {
  const {
    name: { fullName },
    address: { adminArea2, adminArea1, postalCode },
  } = shippingAddress;
  const shippingDisplayContainer = document.querySelector(
    "#shipping-display-container",
  );
  shippingDisplayContainer.removeAttribute("hidden");
  shippingDisplayContainer.innerHTML = `<b>${fullName}</b><br><b>${adminArea2}</b><br><b>${adminArea1}</b><br><b>${postalCode}</b>`;
}

/**
Renders the checkout for a Fastlane member, using the saved shipping address
and payment details.

@async
@param {object} profileData - The profile data returned by `fastlane.identity.triggerAuthenticationFlow()`.
@returns {Promise<void>}
*/
async function renderFastlaneMemberExperience(profileData) {
  if (profileData.shippingAddress) {
    setShippingAddressDisplay(profileData.shippingAddress);

    const changeAddressButton = document.querySelector(
      "#change-shipping-button",
    );

    changeAddressButton.removeAttribute("hidden");
    changeAddressButton.addEventListener("click", async () => {
      const { selectedAddress, selectionChanged } =
        await fastlane.profile.showShippingAddressSelector();

      if (!selectionChanged) {
        return;
      }

      profileData.shippingAddress = selectedAddress;
      setShippingAddressDisplay(profileData.shippingAddress);
    });

    const fastlanePaymentComponent = await fastlane.FastlanePaymentComponent({
      options: {},
      shippingAddress: profileData.shippingAddress,
    });

    fastlanePaymentComponent.render("#payment-container");

    const submitButton = document.querySelector("#submit-button");
    submitButton.addEventListener("click", async () => {
      const { id } = await fastlanePaymentComponent.getPaymentToken();
      await submitOrder(id);
    });
  } else {
    // Render your shipping address form
  }
}

/**
Renders the card form for a guest checkout.

@async
@returns {Promise<void>}
*/
async function renderFastlaneGuestExperience() {
  const cardTestingInfo = document.querySelector("#card-testing-info");
  cardTestingInfo.removeAttribute("hidden");

  const FastlanePaymentComponent = await fastlane.FastlanePaymentComponent({});
  await FastlanePaymentComponent.render("#card-container");

  const submitButton = document.querySelector("#submit-button");
  submitButton.addEventListener("click", async () => {
    const { id } = await FastlanePaymentComponent.getPaymentToken();
    await submitOrder(id);
  });
}

/**
Asks the merchant server to create an order with the single-use payment token.

@async
@param {string} paymentToken - The single-use payment token, which carries the 3D Secure result when authentication ran.
@returns {Promise<object>} The order response from the server.
@throws {Error} If the order could not be created.
*/
async function createOrder(paymentToken) {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-card-with-single-use-token",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        paymentToken,
      }),
    },
  );
  if (!response.ok) {
    throw new Error("Failed to create order");
  }
  const orderResponse = await response.json();

  return orderResponse;
}
