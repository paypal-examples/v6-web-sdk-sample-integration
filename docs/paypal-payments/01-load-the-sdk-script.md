# Step 1: Load the PayPal JS SDK script

Every integration starts by loading the v6 core script. It defines the global `window.paypal` object, which you use in the next steps to create the SDK instance.

Use `https://www.sandbox.paypal.com/web-sdk/v6/core` for sandbox and `https://www.paypal.com/web-sdk/v6/core` for production. See [Step 8: Go live](./08-go-live.md) for the full switch-over checklist.

## Ways to load the script

There are three ways to load the script.

### Option 1: Synchronous script tag (simplest)

A basic script tag with only the `src` attribute loads and executes synchronously. The browser pauses HTML parsing until the script has run, so `window.paypal` is available to any code that comes after the tag.

```html
<script src="https://www.sandbox.paypal.com/web-sdk/v6/core"></script>
<script>
  // verify the core script successfully loaded by logging the sdk version
  console.log(window.paypal.version); // for example, '6.74.0'
</script>
```

Trade-off: the page waits on the network request before it continues rendering.

### Option 2: Asynchronous script tag with `onload`

Add `async` to load the script without blocking page rendering. Because you can't know when it finishes, use the `onload` attribute to run a callback once the script has loaded and `window.paypal` is available. Don't use the SDK before this callback fires.

```html
<script>
  function onPayPalWebSdkLoaded() {
    // verify the core script successfully loaded by logging the sdk version
    console.log(window.paypal.version); // for example, '6.74.0'
  }
</script>
<script
  async
  src="https://www.sandbox.paypal.com/web-sdk/v6/core"
  onload="onPayPalWebSdkLoaded()"
></script>
```

This is the approach the plain HTML samples in this repo use.

> **Important:** With `onload="onPayPalWebSdkLoaded()"`, the callback must be a global function defined _before_ the PayPal `<script async>` tag executes. Don't add `defer`, `async`, or `type="module"` to the script that defines it — module scripts aren't added to `window`, and deferred scripts may run after a cached PayPal script has already fired `onload`. You can also add an `onerror` attribute to handle network or ad-blocker failures. If you use ES modules, a bundler, or TypeScript, use Option 3 instead.

### Option 3: `@paypal/paypal-js` loader (ES modules, bundlers, and TypeScript)

If your app uses npm, a bundler (such as Vite or webpack), ES modules, or TypeScript, install the official [`@paypal/paypal-js`](https://www.npmjs.com/package/@paypal/paypal-js) package. It provides `loadCoreSdkScript()`, which injects the `<script>` tag asynchronously, resolves to the SDK namespace object, and ships with TypeScript type definitions for the v6 SDK.

```bash
npm install @paypal/paypal-js
```

```js
import { loadCoreSdkScript } from "@paypal/paypal-js";

try {
  const paypal = await loadCoreSdkScript({
    environment: "sandbox", // change to "production" when going live
  });

  if (!paypal) {
    throw new Error("PayPal Core SDK script failed to load");
  }

  // verify the core script successfully loaded by logging the sdk version
  console.log(paypal.version); // for example, '6.74.0'
} catch (error) {
  console.error("Failed to load the PayPal JS SDK script", error);
}
```

Because `loadCoreSdkScript()` returns a promise, you don't need a global `onload` callback and can handle script load failures with standard `try`/`catch`. Use the returned `paypal` object in place of `window.paypal` in Step 2 (for example, `await paypal.createInstance(...)`).

See the [TypeScript one-time payment sample](../../client/components/paypalPayments/oneTimePayment/typescript/src/app.ts) for a complete example. If you're using React, [`@paypal/react-paypal-js`](https://www.npmjs.com/package/@paypal/react-paypal-js) wraps this loader in a `PayPalProvider` component (see the [React sample](../../client/prebuiltPages/react/README.md)).

## Script load options

These optional settings work with all three loading methods above.

### `debug=true`

Add `debug=true` to the script URL's query string (or pass `debug: true` to `loadCoreSdkScript()`) to turn on debug output from the SDK. Use it while developing and remove it before going to production.

```html
<script
  async
  src="https://www.sandbox.paypal.com/web-sdk/v6/core?debug=true"
  onload="onPayPalWebSdkLoaded()"
></script>
```

```js
const paypal = await loadCoreSdkScript({
  environment: "sandbox",
  debug: true,
});
```

### `data-namespace`

By default the SDK is exposed as `window.paypal`. Set the `data-namespace` attribute (or pass `dataNamespace` to `loadCoreSdkScript()`) to expose it as `window[namespace]` instead. This is useful when another script on the page already uses `window.paypal`, or when you need to load more than one copy of the SDK.

```html
<script
  async
  src="https://www.sandbox.paypal.com/web-sdk/v6/core"
  data-namespace="paypalV6"
  onload="onPayPalWebSdkLoaded()"
></script>
```

```js
function onPayPalWebSdkLoaded() {
  // window.paypal is NOT defined; use the namespace instead
  console.log(window.paypalV6.version);
}
```

With `loadCoreSdkScript()`, pass `dataNamespace` and use the resolved object directly:

```js
const paypalV6 = await loadCoreSdkScript({
  environment: "sandbox",
  dataNamespace: "paypalV6",
});
console.log(paypalV6.version);
```

### Summary

| Option (script tag)     | Option (`loadCoreSdkScript`) | Effect                                                        |
| ----------------------- | ---------------------------- | ------------------------------------------------------------- |
| Sandbox / live `src`    | `environment`                | `"sandbox"` or `"production"`                                 |
| `debug=true`            | `debug: true`                | Enables SDK debug output                                      |
| `data-namespace="name"` | `dataNamespace: "name"`      | SDK is available at `window[name]` instead of `window.paypal` |

## Next

Create the SDK instance in [Step 2: Create the SDK instance](./02-create-the-sdk-instance.md).
