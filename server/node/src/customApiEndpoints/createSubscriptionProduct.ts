import { z } from "zod/v4";
import { getFullScopeAccessToken } from "./authorization";
import { CustomApiError } from "./customApiError";
import { BASE_URL } from "./constants";

const CreateSubscriptionProductOptionsSchema = z.object({
  name: z.string(),
  description: z.string(),
  type: z.string(),
  category: z.string(),
});

type CreateSubscriptionProductOptions = z.infer<
  typeof CreateSubscriptionProductOptionsSchema
>;

type CreateSubscriptionProductSuccessResponse = {
  id: string;
  name: string;
  description: string;
  type: string;
  category: string;
};

type CreateSubscriptionProductErrorResponse = {
  name: string;
  message: string;
  debug_id: string;
};

export async function createSubscriptionProduct(
  productDetails: CreateSubscriptionProductOptions,
) {
  const accessToken = await getFullScopeAccessToken();
  const data = CreateSubscriptionProductOptionsSchema.parse(productDetails);

  const response = await fetch(`${BASE_URL}/v1/catalogs/products`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify(data),
  });

  const result = await response.json();

  if (!response.ok) {
    const { message = "Failed to create subscription product" } =
      result as CreateSubscriptionProductErrorResponse;
    throw new CustomApiError({
      message,
      statusCode: response.status,
      result,
    });
  }

  return result as CreateSubscriptionProductSuccessResponse;
}
