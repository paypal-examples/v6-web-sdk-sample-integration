# Integrate the paypal-payments component

The goal of this step-by-step guide is to help you successfully integrate the `paypal-payments` component using the PayPal JS SDK. This is the recommended way to integrate `paypal-payments`.

By the end, your page can offer eligible PayPal payment methods and complete either a one-time payment or a save payment (vault) flow.

> **Note:** The one-time payment path in this guide teaches the most common pattern: an order created with `intent: "CAPTURE"` that is captured as soon as the buyer approves it, often called the **Pay Now** flow. The Orders API also supports `intent: "AUTHORIZE"`, which holds the funds so you can capture them later, for a different amount. This guide doesn't walk through that flow. See [Before you begin](./00-before-you-begin.md#which-payment-flow-this-guide-teaches).

## Steps

Start with [Before you begin](00-before-you-begin.md) to set up your PayPal app and the server endpoints this guide relies on.

1. [Load the PayPal JS SDK script](01-load-the-sdk-script.md)
2. [Create the SDK instance](02-create-the-sdk-instance.md)
3. [Find eligible payment methods](03-find-eligible-methods.md)
4. [Render the eligible buttons](04-render-eligible-buttons.md)
5. [Create the payment session](05-create-the-payment-session.md)
   - [One-time payment](05a-one-time-payment-session.md)
   - [Save payment](05b-save-payment-session.md)
6. [Connect payment sessions to buttons](06-connect-sessions-to-buttons.md)
7. [Put it all together](07-put-it-all-together.md)
   - [One-time payment](07a-one-time-payment-complete-example.md)
   - [Save payment](07b-save-payment-complete-example.md)
8. [Go live](08-go-live.md)

Follow the steps in order; each one builds on the previous one.
