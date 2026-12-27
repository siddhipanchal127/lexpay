
import "server-only";
import Razorpay from "razorpay";

export function getRazorpayClient(): Razorpay {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new Error("Razorpay credentials are not configured");
  }

  if (!keyId.startsWith("rzp_test_")) {
    throw new Error("A valid Razorpay Test Mode key is required");
  }

  return new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });
}
