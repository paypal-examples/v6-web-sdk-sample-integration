import {
  PaymentTokenResponse,
  PaypalPaymentTokenUsageType,
  VaultController,
  VaultCardVerificationMethod,
  VaultInstructionAction,
  VaultTokenRequestType,
} from "@paypal/paypal-server-sdk";
import { z } from "zod/v4";
import { randomUUID } from "node:crypto";
import type { Request, Response } from "express";

import { client } from "../paypalServerSdkClient";

const vaultController = new VaultController(client);

export async function createSetupTokenForPayPalSavePaymentRouteHandler(
  request: Request,
  response: Response,
) {
  const setupTokenRequestBody = {
    paymentSource: {
      paypal: {
        experienceContext: {
          cancelUrl: request.get("referer") ?? "https://www.example.com/cancel",
          returnUrl:
            request.get("referer") ?? "https://www.example.com/success",
          vaultInstruction: VaultInstructionAction.OnPayerApproval,
        },
        usageType: PaypalPaymentTokenUsageType.Merchant,
      },
    },
  };

  const { result, statusCode } = await vaultController.createSetupToken({
    body: setupTokenRequestBody,
    paypalRequestId: randomUUID(),
  });

  response.status(statusCode).json(result);
}

export async function createSetupTokenForCardSavePaymentRouteHandler(
  request: Request,
  response: Response,
) {
  const setupTokenRequestBody = {
    paymentSource: {
      card: {
        experienceContext: {
          cancelUrl: request.get("referer") ?? "https://www.example.com/cancel",
          returnUrl:
            request.get("referer") ?? "https://www.example.com/success",
        },
        verificationMethod: VaultCardVerificationMethod.ScaWhenRequired,
        usageType: PaypalPaymentTokenUsageType.Merchant,
      },
    },
  };

  const { result, statusCode } = await vaultController.createSetupToken({
    body: setupTokenRequestBody,
    paypalRequestId: randomUUID(),
  });

  response.status(statusCode).json(result);
}

export async function createPaymentTokenRouteHandler(
  request: Request,
  response: Response,
) {
  const { vaultSetupToken } = z
    .object({
      vaultSetupToken: z.string(),
    })
    .parse(request.body);

  const { result, statusCode } = await vaultController.createPaymentToken({
    paypalRequestId: randomUUID(),
    body: {
      paymentSource: {
        token: {
          id: vaultSetupToken,
          type: VaultTokenRequestType.SetupToken,
        },
      },
    },
  });

  if (result.id) {
    // This payment token id is a long-lived value for making
    // future payments when the buyer is not present.
    // PayPal recommends storing this value in your database
    // and NOT returning it back to the browser.
    await savePaymentTokenToDatabase(result);
    // NOTE: only the customerId is returned to the browser, for local
    // testing of the saved payment methods flow. The payment token id
    // (vault ID) must stay server-side.
    response.status(statusCode).json({
      status: "SUCCESS",
      description: "Payment token saved to database for future transactions",
      customerId: result.customer?.id,
    });
  } else {
    response.status(statusCode).json({
      status: "ERROR",
      description: "Failed to create payment token",
    });
  }
}

const VaultStatusQuerySchema = z.object({
  customerId: z.string().min(1),
});

// Reports whether a customer has vaulted payment methods. Payment token
// ids (vault IDs) and links are intentionally omitted from the response.
export async function getVaultStatusRouteHandler(
  request: Request,
  response: Response,
) {
  const { customerId } = VaultStatusQuerySchema.parse(request.query);

  const { result, statusCode } = await vaultController.listCustomerPaymentTokens(
    { customerId },
  );

  const paymentTokens = result.paymentTokens ?? [];
  const paymentSources = [
    ...new Set(
      paymentTokens.flatMap((token) => Object.keys(token.paymentSource ?? {})),
    ),
  ];

  response.status(statusCode).json({
    customerId,
    hasVaultedPaymentMethod: paymentTokens.length > 0,
    paymentSources,
  });
}

async function savePaymentTokenToDatabase(
  _paymentTokenResponse: PaymentTokenResponse,
) {
  // TODO: implement saving the paymentToken to your database for future transactions
}
