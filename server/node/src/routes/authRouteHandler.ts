import { OAuthAuthorizationController } from "@paypal/paypal-server-sdk";
import { z } from "zod/v4";
import type { Request, Response } from "express";

import { client } from "../paypalServerSdkClient";

const { DOMAINS, PAYPAL_SANDBOX_CLIENT_ID, PAYPAL_SANDBOX_CLIENT_SECRET } =
  process.env;

const oAuthAuthorizationController = new OAuthAuthorizationController(client);

const ClientTokenQuerySchema = z.object({
  targetCustomerId: z.string().optional(),
  vaultId: z.string().optional(),
});

// the OAuthToken interface is too general
// this type is specific to the "client_token" response type
type ClientToken = {
  accessToken: string;
  expiresIn: number;
  scope: string;
  tokenType: string;
};

export async function clientTokenRouteHandler(
  request: Request,
  response: Response,
) {
  const auth = Buffer.from(
    `${PAYPAL_SANDBOX_CLIENT_ID}:${PAYPAL_SANDBOX_CLIENT_SECRET}`,
  ).toString("base64");

  const { targetCustomerId, vaultId } = ClientTokenQuerySchema.parse(
    request.query,
  );
  let claimKey = "vault_id";
  if (vaultId?.startsWith("B-")) {
    claimKey = "billing_agreement_id";
  }

  const fieldParameters = {
    response_type: "client_token",
    // the Fastlane component requires this domains[] parameter
    ...(DOMAINS && { "domains[]": DOMAINS }),
    // Saved Payment Methods requires either vaultId or targetCustomerId
    ...(targetCustomerId && { target_customer_id: targetCustomerId }),
    ...(vaultId && { "claims[]": `${claimKey}:${vaultId}` }),
  };

  const { result, statusCode } =
    await oAuthAuthorizationController.requestToken(
      {
        authorization: `Basic ${auth}`,
      },
      fieldParameters,
    );

  const { accessToken, expiresIn, scope, tokenType } = result;
  const transformedResult: ClientToken = {
    accessToken,
    // convert BigInt value to a Number
    expiresIn: Number(expiresIn),
    scope: String(scope),
    tokenType,
  };

  response.status(statusCode).json(transformedResult);
}

/*
 * For convenience, this route returns the PayPal Client ID to the front-end.
 * This way the .env file can be the single source of truth for the Client ID.
 * It is safe for merchant developers to hardcode Client ID values in front-end JavaScript/HTML files.
 */
export function clientIdRouteHandler(_request: Request, response: Response) {
  const { PAYPAL_SANDBOX_CLIENT_ID } = process.env;

  if (!PAYPAL_SANDBOX_CLIENT_ID) {
    throw new Error(
      "PAYPAL_SANDBOX_CLIENT_ID environment variable is not defined",
    );
  }
  response.status(200).json({ clientId: PAYPAL_SANDBOX_CLIENT_ID });
}
