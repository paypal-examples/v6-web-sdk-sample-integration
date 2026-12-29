import { beforeEach, describe, expect, test, vi } from "vitest";
import request from "supertest";
import express, { type Express } from "express";

import {
  clientTokenRouteHandler,
  clientTokenForCustomerRouteHandler,
  clientIdRouteHandler,
} from "./authRouteHandler";

const { requestTokenMock, listCustomerPaymentTokensMock } = vi.hoisted(() => ({
  requestTokenMock: vi.fn(),
  listCustomerPaymentTokensMock: vi.fn(),
}));

vi.mock("@paypal/paypal-server-sdk", async () => {
  const actual = await vi.importActual("@paypal/paypal-server-sdk");
  requestTokenMock.mockResolvedValue({
    statusCode: 200,
    result: {
      accessToken: "fakeValue",
      expiresIn: 900,
      scope:
        "https://uri.paypal.com/services/payments/orders/client_sdk_orders_api https://uri.paypal.com/services/payments/client-payments-eligibility",
      tokenType: "Bearer",
    },
  });

  return {
    ...actual,
    OAuthAuthorizationController: vi.fn(
      class {
        requestToken = requestTokenMock;
      },
    ),
    VaultController: vi.fn(
      class {
        listCustomerPaymentTokens = listCustomerPaymentTokensMock;
      },
    ),
  };
});

describe("clientTokenRouteHandler", () => {
  let app: Express;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.get(
      "/paypal-api/auth/browser-safe-client-token",
      clientTokenRouteHandler,
    );
  });

  test("should return a successful response", async () => {
    const response = await request(app).get(
      "/paypal-api/auth/browser-safe-client-token",
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual(
      expect.objectContaining({
        accessToken: "fakeValue",
        expiresIn: 900,
      }),
    );
  });
});

describe("clientTokenForCustomerRouteHandler", () => {
  let app: Express;
  const path = "/paypal-api/auth/browser-safe-client-token-for-customer";

  beforeEach(() => {
    app = express();
    app.get(path, clientTokenForCustomerRouteHandler);
    requestTokenMock.mockClear();
    listCustomerPaymentTokensMock.mockReset();
    listCustomerPaymentTokensMock.mockResolvedValue({
      statusCode: 200,
      result: {
        paymentTokens: [
          { id: "card-token", paymentSource: { card: {} } },
          { id: "first-paypal", paymentSource: { paypal: {} } },
          { id: "second-paypal", paymentSource: { paypal: {} } },
        ],
      },
    });
  });

  test("should use the first vault id for the payment source without returning it", async () => {
    const response = await request(app).get(
      `${path}?customerId=cust123&paymentSource=paypal`,
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual(
      expect.objectContaining({ accessToken: "fakeValue" }),
    );
    expect(JSON.stringify(response.body)).not.toContain("first-paypal");
    expect(requestTokenMock).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        target_customer_id: "cust123",
        "claims[]": "vault_id:first-paypal",
      }),
    );
  });

  test("should return 404 when no token exists for the payment source", async () => {
    const response = await request(app).get(
      `${path}?customerId=cust123&paymentSource=venmo`,
    );

    expect(response.status).toBe(404);
    expect(requestTokenMock).not.toHaveBeenCalled();
  });

  test("should reject a missing paymentSource", async () => {
    const response = await request(app).get(`${path}?customerId=cust123`);
    expect(response.status).toBeGreaterThanOrEqual(400);
  });
});

describe("clientIdRouteHandler", () => {
  let app: Express;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.get("/paypal-api/auth/browser-safe-client-id", clientIdRouteHandler);
  });

  test("should return a successful response", async () => {
    const response = await request(app).get(
      "/paypal-api/auth/browser-safe-client-id",
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual(
      expect.objectContaining({
        clientId: expect.any(String),
      }),
    );
  });
});
