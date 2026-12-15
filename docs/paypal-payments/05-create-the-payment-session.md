# Step 5: Create the payment session

A payment session connects a button to the checkout flow. Which session you create depends on the flow. Choose the one you're integrating:

- [**One-time payment**](./05a-one-time-payment-session.md): the buyer pays for an order.
- [**Save payment**](./05b-save-payment-session.md): the buyer saves (vaults) their payment method for future use, without a purchase.

| Flow             | Payment method   | Method on `sdkInstance`                            |
| ---------------- | ---------------- | -------------------------------------------------- |
| One-time payment | PayPal           | `createPayPalOneTimePaymentSession(options)`       |
| One-time payment | PayPal Pay Later | `createPayLaterOneTimePaymentSession(options)`     |
| One-time payment | PayPal Credit    | `createPayPalCreditOneTimePaymentSession(options)` |
| Save payment     | PayPal           | `createPayPalSavePaymentSession(options)`          |
| Save payment     | PayPal Credit    | `createPayPalCreditSavePaymentSession(options)`    |

## Next

Start each session when the buyer clicks its button in [Step 6: Connect payment sessions to buttons](./06-connect-sessions-to-buttons.md).
