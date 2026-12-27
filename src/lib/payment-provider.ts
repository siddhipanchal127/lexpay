
import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "crypto";

function getMockSecret(): string {
  const secret = process.env.MOCK_PAYMENT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "MOCK_PAYMENT_SECRET must be configured with at least 32 characters"
    );
  }

  return secret;
}

export function createMockOrder(amount: number, currency = "INR") {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Invalid payment amount");
  }

  if (currency !== "INR") {
    throw new Error("Unsupported mock payment currency");
  }

  return {
    id: `order_mock_${randomUUID()}`,
    amount,
    currency,
    status: "created" as const,
  };
}

export function createMockSignature(
  orderId: string,
  paymentId: string
): string {
  return createHmac("sha256", getMockSecret())
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

export function verifyMockSignature(
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(signature)) {
    return false;
  }

  const expected = createMockSignature(orderId, paymentId);

  return timingSafeEqual(
    Buffer.from(expected, "hex"),
    Buffer.from(signature, "hex")
  );
}
