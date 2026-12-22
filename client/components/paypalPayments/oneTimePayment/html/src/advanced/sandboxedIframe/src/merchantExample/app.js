/**
Holds the state of the merchant page, such as the presentation mode reported
by the PayPal iframe and the last message it sent.
*/
class PageState {
  state = {
    presentationMode: undefined,
    lastPostMessage: undefined,
    merchantDomain: undefined,
  };

  constructor() {
    this.merchantDomain = location.origin;
  }

  set presentationMode(value) {
    this.state.presentationMode = value;
    const element = document.querySelector("#presentationMode");
    element.innerHTML = value;
  }

  get presentationMode() {
    return this.state.presentationMode;
  }

  set lastPostMessage(event) {
    const statusContainer = document.querySelector("#postMessageStatus");
    statusContainer.innerHTML = JSON.stringify(event.data);
    this.state.lastPostMessage = event;
  }

  get lastPostMessage() {
    return this.state.lastPostMessage;
  }

  set merchantDomain(value) {
    document.querySelector("#merchantDomain").innerHTML = value;
    this.state.merchantDomain = value;
  }
}

const pageState = new PageState();

/**
Updates the merchant page's overlay when the PayPal iframe reports a payment
flow event in the "popup" presentation mode.

@param {MessageEvent} event - The message event sent by the PayPal iframe.
@returns {void}
*/
function popupPresentationModePostMessageHandler(event) {
  const { eventName } = event.data;
  const overlay = document.querySelector("#overlayContainer");

  switch (eventName) {
    case "payment-flow-start": {
      overlay.showModal();

      break;
    }
    case "payment-flow-approved": {
      overlay.close();

      break;
    }
    case "payment-flow-canceled": {
      overlay.close();

      break;
    }
    case "payment-flow-error": {
      overlay.close();

      break;
    }
    // No default
  }
}

/**
Expands or collapses the iframe when the PayPal iframe reports a payment flow
event in the "modal" presentation mode.

@param {MessageEvent} event - The message event sent by the PayPal iframe.
@returns {void}
*/
function modalPresentationModePostMessageHandler(event) {
  const { eventName } = event.data;
  const iframe = document.querySelector("#iframeWrapper");

  switch (eventName) {
    case "payment-flow-start": {
      iframe.classList.add("fullWindow");

      break;
    }
    case "payment-flow-approved": {
      iframe.classList.remove("fullWindow");

      break;
    }
    case "payment-flow-canceled": {
      iframe.classList.remove("fullWindow");

      break;
    }
    case "payment-flow-error": {
      iframe.classList.remove("fullWindow");

      break;
    }
    // No default
  }
}

/**
Listens for messages from the PayPal iframe and routes them to the handler for
the current presentation mode. Messages from any origin other than the PayPal
iframe are ignored.

@returns {void}
*/
function configurePostMessageListener() {
  window.addEventListener("message", (event) => {
    // It's very important to check that the `origin` is expected to prevent XSS attacks!
    if (event.origin !== "http://localhost:3000") {
      return;
    }

    pageState.lastPostMessage = event;
    const { eventName, data } = event.data;

    const { presentationMode } = pageState;

    if (eventName === "presentationMode-changed") {
      const { presentationMode } = data;
      pageState.presentationMode = presentationMode;
    } else if (presentationMode === "popup") {
      popupPresentationModePostMessageHandler(event);
    } else if (presentationMode === "modal") {
      modalPresentationModePostMessageHandler(event);
    }
  });
}

/**
Wires the overlay's close buttons so that closing the overlay also tells the
PayPal iframe to close its payment window.

@returns {void}
*/
function configureOverlay() {
  const overlay = document.querySelector("#overlayContainer");

  const hideOverlay = () => {
    overlay.close();
    sendPostMessageToChild({ eventName: "close-payment-window" });
  };

  const closeCTA = document.querySelector("#overlayCloseButtonCTA");
  closeCTA.addEventListener("click", hideOverlay);

  const closeBackdrop = document.querySelector("#overlayCloseButtonBackdrop");
  closeBackdrop.addEventListener("click", hideOverlay);
}

/**
Sets up the merchant page once its script has loaded. This function is invoked
by the script tag's "onload" event, and it does nothing if the page is already
set up.

@function onLoad
@returns {void}
*/
function onLoad() {
  if (window.setupComplete) {
    return;
  }

  configureOverlay();
  configurePostMessageListener();

  // Guards against configuring the page twice if this script runs again.
  // eslint-disable-next-line unicorn/no-global-object-property-assignment
  window.setupComplete = true;
}

/**
Sends a message to the PayPal iframe. The message is only delivered to the
iframe's origin.

@param {object} payload - The message to send, with `eventName` and optional `data`.
@returns {void}
*/
function sendPostMessageToChild(payload) {
  const iframe = document.querySelector("#iframeWrapper");
  const childOrigin = new URL(iframe.getAttribute("src")).origin;
  iframe.contentWindow.postMessage(payload, childOrigin);
}
