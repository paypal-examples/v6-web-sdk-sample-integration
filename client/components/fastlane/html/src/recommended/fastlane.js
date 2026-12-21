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

      const orderResponse = await createOrder(id);
      console.log("orderResponse:", orderResponse);

      alert(
        orderResponse.status === "COMPLETED"
          ? "Order completed successfully! Check console for details."
          : "There was an issue processing your order. Please try again.",
      );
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

    const orderResponse = await createOrder(id);
    console.log("orderResponse:", orderResponse);

    alert(
      orderResponse.status === "COMPLETED"
        ? "Order completed successfully! Check console for details."
        : "There was an issue processing your order. Please try again.",
    );
  });
}

/**
Asks the merchant server to create an order with the single-use payment token.

@async
@param {string} paymentToken - The single-use payment token from Fastlane.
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
