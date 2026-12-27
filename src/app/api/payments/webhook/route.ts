
import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { pool } from "@/lib/db";

function verifyWebhookSignature(
  rawBody: string,
  signature: string,
  secret: string
): boolean {
  if (!/^[a-f0-9]{64}$/i.test(signature)) return false;

  const expected = createHmac("sha256", secret)
    .update(rawBody)
    .digest();

  const received = Buffer.from(signature, "hex");

  return (
    received.length === expected.length &&
    timingSafeEqual(received, expected)
  );
}

type WebhookPayload = {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: unknown;
        order_id?: unknown;
        amount?: unknown;
      };
    };
    refund?: {
      entity?: {
        id?: unknown;
        payment_id?: unknown;
        amount?: unknown;
      };
    };
  };
};

const SUPPORTED_EVENTS = new Set([
  "payment.captured",
  "payment.failed",
  "refund.processed",
  "refund.failed",
]);

export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!secret) {
    return NextResponse.json(
      { error: "Webhook secret is not configured" },
      { status: 503 }
    );
  }

  const signature = request.headers.get("x-razorpay-signature");
  const eventId = request.headers.get("x-razorpay-event-id");

  if (
    !signature ||
    !eventId ||
    eventId.length > 150 ||
    !/^[a-zA-Z0-9_-]+$/.test(eventId)
  ) {
    return NextResponse.json(
      { error: "Invalid webhook headers" },
      { status: 400 }
    );
  }

  const contentLength = Number(
    request.headers.get("content-length") ?? 0
  );

  if (contentLength > 1_000_000) {
    return NextResponse.json(
      { error: "Webhook payload too large" },
      { status: 413 }
    );
  }

  let rawBody: string;

  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { error: "Unable to read webhook body" },
      { status: 400 }
    );
  }

  if (Buffer.byteLength(rawBody, "utf8") > 1_000_000) {
    return NextResponse.json(
      { error: "Webhook payload too large" },
      { status: 413 }
    );
  }

  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    return NextResponse.json(
      { error: "Invalid webhook signature" },
      { status: 400 }
    );
  }

  let payload: WebhookPayload;

  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload" },
      { status: 400 }
    );
  }

  if (typeof payload.event !== "string") {
    return NextResponse.json(
      { error: "Missing event type" },
      { status: 400 }
    );
  }

  // Unknown events are acknowledged to avoid unnecessary retries.
  if (!SUPPORTED_EVENTS.has(payload.event)) {
    return NextResponse.json({
      status: "ignored",
      event: payload.event,
    });
  }

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    const inserted = await client.query(
      `INSERT INTO webhook_events (
        razorpay_event_id,
        event_type,
        payload
      )
      VALUES ($1, $2, $3::jsonb)
      ON CONFLICT (razorpay_event_id) DO NOTHING
      RETURNING id`,
      [eventId, payload.event, rawBody]
    );

    if (!inserted.rowCount) {
      await client.query("COMMIT");
      transactionStarted = false;

      return NextResponse.json({
        status: "duplicate_ignored",
      });
    }

    if (
      payload.event === "payment.captured" ||
      payload.event === "payment.failed"
    ) {
      const payment = payload.payload?.payment?.entity;

      const orderId = payment?.order_id;
      const paymentId = payment?.id;
      const amount = payment?.amount;

      if (
        typeof orderId !== "string" ||
        typeof paymentId !== "string" ||
        typeof amount !== "number" ||
        !Number.isSafeInteger(amount) ||
        amount <= 0
      ) {
        throw new Error("Invalid payment event data");
      }

      const orderResult = await client.query(
        `SELECT id, invoice_id, amount_paise, status
         FROM payment_orders
         WHERE razorpay_order_id = $1
         FOR UPDATE`,
        [orderId]
      );

      if (!orderResult.rowCount) {
        throw new Error("Payment order not found");
      }

      const order = orderResult.rows[0];

      if (Number(order.amount_paise) !== amount) {
        throw new Error("Payment amount mismatch");
      }

      const newStatus =
        payload.event === "payment.captured"
          ? "captured"
          : "failed";

      const paymentResult = await client.query(
        `INSERT INTO payments (
          payment_order_id,
          razorpay_payment_id,
          status,
          amount_paise
        )
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (razorpay_payment_id)
        DO UPDATE SET
          status = CASE
            WHEN payments.status IN ('refunded', 'partially_refunded')
              THEN payments.status
            WHEN payments.status = 'captured'
              THEN 'captured'
            WHEN EXCLUDED.status = 'captured'
              THEN 'captured'
            ELSE 'failed'
          END
        WHERE payments.payment_order_id = EXCLUDED.payment_order_id
          AND payments.amount_paise = EXCLUDED.amount_paise
        RETURNING id, status`,
        [order.id, paymentId, newStatus, amount]
      );

      if (!paymentResult.rowCount) {
        throw new Error("Payment mapping or amount mismatch");
      }

      const finalPaymentStatus = paymentResult.rows[0].status;

      if (finalPaymentStatus === "captured") {
        await client.query(
          `UPDATE payment_orders
           SET status = 'paid'
           WHERE id = $1`,
          [order.id]
        );

        await client.query(
          `UPDATE invoices
           SET status = 'paid'
           WHERE id = $1`,
          [order.invoice_id]
        );
      } else if (
        finalPaymentStatus === "failed" &&
        order.status === "created"
      ) {
        await client.query(
          `UPDATE payment_orders
           SET status = 'failed'
           WHERE id = $1`,
          [order.id]
        );
      }
    }

    if (
      payload.event === "refund.processed" ||
      payload.event === "refund.failed"
    ) {
      const refund = payload.payload?.refund?.entity;

      const refundId = refund?.id;
      const paymentId = refund?.payment_id;
      const amount = refund?.amount;

      if (
        typeof refundId !== "string" ||
        typeof paymentId !== "string" ||
        typeof amount !== "number" ||
        !Number.isSafeInteger(amount) ||
        amount <= 0
      ) {
        throw new Error("Invalid refund event data");
      }

      const refundStatus =
        payload.event === "refund.processed"
          ? "processed"
          : "failed";

      const refundResult = await client.query(
        `UPDATE refunds
         SET status = CASE
           WHEN status = 'processed' THEN 'processed'
           ELSE $1
         END
         WHERE razorpay_refund_id = $2
           AND amount_paise = $3
           AND payment_id = (
             SELECT id
             FROM payments
             WHERE razorpay_payment_id = $4
           )
         RETURNING payment_id`,
        [refundStatus, refundId, amount, paymentId]
      );

      if (!refundResult.rowCount) {
        throw new Error("Refund not found or details mismatch");
      }

      const linkedPaymentId = refundResult.rows[0].payment_id;

      await client.query(
        `UPDATE payments
         SET status = CASE
           WHEN (
             SELECT COALESCE(SUM(amount_paise), 0)
             FROM refunds
             WHERE payment_id = payments.id
               AND status = 'processed'
           ) >= payments.amount_paise
             THEN 'refunded'
           WHEN (
             SELECT COALESCE(SUM(amount_paise), 0)
             FROM refunds
             WHERE payment_id = payments.id
               AND status = 'processed'
           ) > 0
             THEN 'partially_refunded'
           ELSE 'captured'
         END
         WHERE id = $1`,
        [linkedPaymentId]
      );
    }

    await client.query(
      `UPDATE webhook_events
       SET processed_at = NOW()
       WHERE razorpay_event_id = $1`,
      [eventId]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return NextResponse.json({ status: "processed" });
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK").catch(() => {});
    }

    console.error("Webhook processing failed:", error);

    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
