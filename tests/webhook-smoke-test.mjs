import { createHmac } from "node:crypto";

const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

if (!secret) {
  throw new Error("Webhook secret is not configured");
}

const rawBody = JSON.stringify({
  event: "refund.processed",
  payload: {
    refund: {
      entity: {
        id: "rfnd_mock_lexpay-refund-test-20261220",
        payment_id: "pay_mock_test_20261220",
        amount: 2500000
      }
    }
  }
});

const signature = createHmac("sha256", secret)
  .update(rawBody)
  .digest("hex");

async function testWebhook() {
  const url = "http://localhost:3000/api/payments/webhook";

  for (let i = 1; i <= 2; i++) {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": signature,
        "x-razorpay-event-id": "evt_lexpay_refund_test_002"
      },
      body: rawBody
    });

    console.log(`Request ${i}: HTTP ${response.status}`);
    console.log(await response.json());
  }
}

testWebhook().catch((error) => {
  console.error("Webhook test failed:", error.message);
  process.exitCode = 1;
});
