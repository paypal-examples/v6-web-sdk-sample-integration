# Step 1: Load the PayPal JS SDK script

Every integration starts by loading the v6 core script. It defines the global `window.paypal` object, which you use in the next steps to create the SDK instance.

Use `https://www.sandbox.paypal.com/web-sdk/v6/core` for sandbox and `https://www.paypal.com/web-sdk/v6/core` for production. See [Step 8: Go live](./08-go-live.md) for the full switch-over checklist.

## Ways to load the script

There are two ways to load the script.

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

This is the approach the samples in this repo use.

## Script load options

These optional settings work with either loading method above.

### `debug=true`

Add `debug=true` to the script URL's query string to turn on debug output from the SDK. Use it while developing and remove it before going to production.

```html
<script
  async
  src="https://www.sandbox.paypal.com/web-sdk/v6/core?debug=true"
  onload="onPayPalWebSdkLoaded()"
></script>
```

### `data-namespace`

By default the SDK is exposed as `window.paypal`. Set the `data-namespace` attribute to expose it as `window[namespace]` instead. This is useful when another script on the page already uses `window.paypal`, or when you need to load more than one copy of the SDK.

```html
<script
  async
  src="https://www.sandbox.paypal.com/web-sdk/v6/core"
  data-namespace="paypalV6"
  onload="onPayPalWebSdkLoaded()"
></script>
```

```js
async function onPayPalWebSdkLoaded() {
  // window.paypal is NOT defined; use the namespace instead
  console.log(window.paypalV6.version);
}
```

### Summary

| Option                  | Where                            | Effect                                                        |
| ----------------------- | -------------------------------- | ------------------------------------------------------------- |
| `debug=true`            | Query string on the script `src` | Enables SDK debug output                                      |
| `data-namespace="name"` | Attribute on the `<script>` tag  | SDK is available at `window[name]` instead of `window.paypal` |

## Next

Create the SDK instance in [Step 2: Create the SDK instance](./02-create-the-sdk-instance.md).
