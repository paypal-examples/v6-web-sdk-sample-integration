type OrderResponseMinimal = {
  id: string;
  status: string;
  links: {
    href: string;
    rel: string;
    method: string;
  }[];
};

/**
Asks the merchant server to create the order. It is passed to the session as
the `createOrder` callback.

@async
@returns {Promise<{ orderId: string }>} The id of the newly created order.
@throws {Error} If the order could not be created.
*/
export async function createOrderApiCall() {
  const response = await fetch(
    "/paypal-api/checkout/orders/create-order-for-one-time-payment",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    },
  );

  if (!response.ok) {
    throw new Error("Failed to create order");
  }

  const { id }: OrderResponseMinimal = await response.json();
  return { orderId: id };
}

/**
Asks the merchant server to capture an approved order.

@async
@param {{ orderId: string }} params
@returns {Promise<object>} The capture result.
@throws {Error} If the order could not be captured.
*/
export async function captureOrderApiCall({ orderId }: { orderId: string }) {
  const response = await fetch(
    `/paypal-api/checkout/orders/${orderId}/capture`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
    },
  );

  if (!response.ok) {
    throw new Error("Failed to capture order");
  }

  type OrderResponse = OrderResponseMinimal & {
    payer: Record<string, unknown>;
    paymentSource: Record<string, unknown>;
    purchaseUnits: Record<string, unknown>[];
  };

  const data: OrderResponse = await response.json();
  return data;
}
