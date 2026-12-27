
import { NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { getAdminSession } from "@/lib/admin-auth";

const schema = z.object({
  paymentId: z.string().min(1).max(100),
  amountPaise: z.number().int().positive().optional(),
});

export async function POST(request: Request) {
  // Only authenticated administrators can process refunds.
  const admin = await getAdminSession();

  if (!admin) {
    return NextResponse.json(
      { error: "Admin access required" },
      { status: 403 }
    );
  }

  if (process.env.PAYMENT_PROVIDER !== "mock") {
    return NextResponse.json(
      { error: "Mock refund mode is disabled" },
      { status: 503 }
    );
  }

  const idempotencyKey = request.headers.get("idempotency-key");

  if (
    !idempotencyKey ||
    !/^[a-zA-Z0-9_-]{8,80}$/.test(idempotencyKey)
  ) {
    return NextResponse.json(
      { error: "A valid Idempotency-Key header is required" },
      { status: 400 }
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
      { error: "Invalid refund details" },
      { status: 400 }
    );
  }

  const { paymentId, amountPaise } = body.data;
  const mockRefundId = `rfnd_mock_${idempotencyKey}`;

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    const paymentResult = await client.query(
      `SELECT id, amount_paise, status
       FROM payments
       WHERE razorpay_payment_id = $1
       FOR UPDATE`,
      [paymentId]
    );

    if (!paymentResult.rowCount) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return NextResponse.json(
        { error: "Payment not found" },
        { status: 404 }
      );
    }

    const payment = paymentResult.rows[0];

    const existingRefund = await client.query(
      `SELECT id, payment_id, razorpay_refund_id,
              amount_paise, status
       FROM refunds
       WHERE razorpay_refund_id = $1`,
      [mockRefundId]
    );

    if (existingRefund.rowCount) {
      const refund = existingRefund.rows[0];

      if (String(refund.payment_id) !== String(payment.id)) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return NextResponse.json(
          { error: "Idempotency key already used" },
          { status: 409 }
        );
      }

      await client.query("COMMIT");
      transactionStarted = false;

      return NextResponse.json({
        status: "already_processed",
        refund,
      });
    }

    if (
      payment.status !== "captured" &&
      payment.status !== "partially_refunded"
    ) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return NextResponse.json(
        { error: "Payment is not refundable" },
        { status: 409 }
      );
    }

    const totalRefundResult = await client.query(
      `SELECT COALESCE(SUM(amount_paise), 0) AS total
       FROM refunds
       WHERE payment_id = $1
         AND status IN ('pending', 'processed')`,
      [payment.id]
    );

    const paidAmount = Number(payment.amount_paise);
    const alreadyRefunded = Number(totalRefundResult.rows[0].total);

    if (
      !Number.isSafeInteger(paidAmount) ||
      !Number.isSafeInteger(alreadyRefunded)
    ) {
      throw new Error("Invalid payment amount in database");
    }

    const remainingAmount = paidAmount - alreadyRefunded;
    const refundAmount = amountPaise ?? remainingAmount;

    if (
      !Number.isSafeInteger(refundAmount) ||
      refundAmount <= 0 ||
      refundAmount > remainingAmount
    ) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return NextResponse.json(
        {
          error:
            "Refund amount exceeds the remaining refundable amount",
        },
        { status: 400 }
      );
    }

    const refund = await client.query(
      `INSERT INTO refunds (
        payment_id,
        razorpay_refund_id,
        amount_paise,
        status
      )
      VALUES ($1, $2, $3, 'processed')
      RETURNING id, razorpay_refund_id, amount_paise, status`,
      [payment.id, mockRefundId, refundAmount]
    );

    const newTotalRefunded = alreadyRefunded + refundAmount;

    await client.query(
      `UPDATE payments
       SET status = $1
       WHERE id = $2`,
      [
        newTotalRefunded >= paidAmount
          ? "refunded"
          : "partially_refunded",
        payment.id,
      ]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return NextResponse.json(
      {
        status: "processed",
        refund: refund.rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    if (transactionStarted) {
      await client.query("ROLLBACK").catch(() => {});
    }

    console.error("Refund processing failed:", error);

    return NextResponse.json(
      { error: "Refund processing failed" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
