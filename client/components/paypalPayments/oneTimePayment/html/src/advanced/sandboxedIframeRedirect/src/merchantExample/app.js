/**
Holds the state of the merchant page, such as the last message received from
the partner iframe.
*/
class PageState {
  state = {
    lastPostMessage: undefined,
    merchantDomain: undefined,
  };

  constructor() {
    this.merchantDomain = location.origin;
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
The origin of the partner iframe. Messages from any other origin are ignored.

@type {string}
*/
const PARTNER_IFRAME_ORIGIN = "http://localhost:3000";

/**
Builds the URL of the partner iframe, including the merchant origin and this
page's URL.

@returns {string} The partner iframe URL.
*/
function buildIframeSource() {
  // `returnTo` lets the iframe's SDK instance check/resume the redirect flow
  // against this page's URL once PayPal redirects back here. It's passed on
  // every load, not just after a real return; the SDK's hasReturned() decides
  // whether it's actually a resume.
  const parameters = new URLSearchParams({
    origin: location.origin,
    returnTo: location.href,
  });

  return `${PARTNER_IFRAME_ORIGIN}/?${parameters.toString()}`;
}

/**
Listens for messages from the partner iframe. A "redirect-requested" message
makes this page navigate to the PayPal `redirectURL`, because the iframe cannot
navigate the top-level page itself.

@returns {void}
*/
function configurePostMessageListener() {
  window.addEventListener("message", (event) => {
    // It's very important to check that the `origin` is expected to prevent XSS attacks!
    if (event.origin !== PARTNER_IFRAME_ORIGIN) {
      return;
    }

    pageState.lastPostMessage = event;
    const { eventName, data } = event.data;

    if (eventName === "redirect-requested") {
      // The iframe cannot navigate the top-level page itself (it's sandboxed
      // and cross-origin), so this merchant page performs the redirect on its
      // behalf.
      location.assign(data.redirectURL);
    }
  });
}

/**
Loads the partner iframe and starts listening for its messages. This function
is invoked by the script tag's "onload" event, and it does nothing if the page
is already set up.

@function onLoad
@returns {void}
*/
function onLoad() {
  if (window.setupComplete) {
    return;
  }

  document.querySelector("#iframeWrapper").src = buildIframeSource();
  configurePostMessageListener();

  // Guards against configuring the page twice if this script runs again.
  // eslint-disable-next-line unicorn/no-global-object-property-assignment
  window.setupComplete = true;
}
