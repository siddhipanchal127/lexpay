
import { NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { verifyMockSignature } from "@/lib/payment-provider";

const schema = z.object({
  orderId: z.string().min(1).max(100),
  paymentId: z.string().min(1).max(100),
  signature: z.string().regex(/^[a-f0-9]{64}$/i),
});

export async function POST(request: Request) {
  const session = await getSession();

  if (!session) {
    return NextResponse.json(
      { error: "Authentication required" },
      { status: 401 }
    );
  }

  if (process.env.PAYMENT_PROVIDER !== "mock") {
    return NextResponse.json(
      { error: "Mock payment mode is disabled" },
      { status: 503 }
    );
  }

  let body;

  try {
    body = schema.safeParse(await request.json());
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400 }
    );
  }

  if (!body.success) {
    return NextResponse.json(
      { error: "Invalid payment verification details" },
      { status: 400 }
    );
  }

  const { orderId, paymentId, signature } = body.data;

  if (!verifyMockSignature(orderId, paymentId, signature)) {
    return NextResponse.json(
      { error: "Invalid payment signature" },
      { status: 400 }
    );
  }

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    const orderResult = await client.query(
      `SELECT
         po.id,
         po.invoice_id,
         po.amount_paise,
         po.status,
         i.status AS invoice_status
       FROM payment_orders po
       INNER JOIN invoices i ON i.id = po.invoice_id
       WHERE po.razorpay_order_id = $1
         AND i.client_id = $2
       FOR UPDATE OF po, i`,
      [orderId, session.clientId]
    );

    if (!orderResult.rowCount) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return NextResponse.json(
        { error: "Payment order not found" },
        { status: 404 }
      );
    }

    const order = orderResult.rows[0];

    const existingPayment = await client.query(
      `SELECT id, razorpay_payment_id, status, amount_paise
       FROM payments
       WHERE payment_order_id = $1`,
      [order.id]
    );

    if (existingPayment.rowCount) {
      const payment = existingPayment.rows[0];

      if (payment.razorpay_payment_id !== paymentId) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return NextResponse.json(
          { error: "Order already has a different payment" },
          { status: 409 }
        );
      }

      await client.query("COMMIT");
      transactionStarted = false;

      return NextResponse.json({
        status: "already_verified",
        payment,
      });
    }

    if (
      order.status !== "created" ||
      order.invoice_status !== "pending"
    ) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return NextResponse.json(
        { error: "Order or invoice is no longer payable" },
        { status: 409 }
      );
    }

    const payment = await client.query(
      `INSERT INTO payments (
        payment_order_id,
        razorpay_payment_id,
        status,
        amount_paise
      )
      VALUES ($1, $2, 'captured', $3)
      RETURNING id, razorpay_payment_id, status, amount_paise`,
      [order.id, paymentId, order.amount_paise]
    );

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

    await client.query("COMMIT");
    transactionStarted = false;

    return NextResponse.json({
      status: "verified",
      payment: payment.rows[0],
    });
  } catch (error) {
    console.error("Payment verification failed:", error);

    if (transactionStarted) {
      await client.query("ROLLBACK").catch(() => {});
    }

    return NextResponse.json(
      { error: "Payment verification failed" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
