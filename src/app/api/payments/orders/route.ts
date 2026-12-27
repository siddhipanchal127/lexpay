
import { NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { createMockOrder } from "@/lib/payment-provider";

const schema = z.object({
  invoiceId: z.number().int().positive(),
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

  const idempotencyKey = request.headers.get("idempotency-key");

  if (!idempotencyKey || !/^[a-zA-Z0-9_-]{16,100}$/.test(idempotencyKey)) {
    return NextResponse.json(
      { error: "Valid idempotency-key header required" },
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
      { error: "Invalid invoice ID" },
      { status: 400 }
    );
  }

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    await client.query(
      "SELECT pg_advisory_xact_lock(hashtext($1))",
      [idempotencyKey]
    );

    const existing = await client.query(
      `SELECT po.id, po.invoice_id, po.razorpay_order_id,
              po.amount_paise, po.currency, po.status
       FROM payment_orders po
       INNER JOIN invoices i ON i.id = po.invoice_id
       WHERE po.idempotency_key = $1
         AND i.client_id = $2`,
      [idempotencyKey, session.clientId]
    );

    if (existing.rowCount) {
      const order = existing.rows[0];

      if (Number(order.invoice_id) !== body.data.invoiceId) {
        await client.query("ROLLBACK");
        transactionStarted = false;

        return NextResponse.json(
          { error: "Idempotency key already used for another invoice" },
          { status: 409 }
        );
      }

      await client.query("COMMIT");
      transactionStarted = false;

      return NextResponse.json({ order });
    }

    const invoice = await client.query(
      `SELECT id, amount_paise, currency, status
       FROM invoices
       WHERE id = $1 AND client_id = $2
       FOR UPDATE`,
      [body.data.invoiceId, session.clientId]
    );

    if (!invoice.rowCount) {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return NextResponse.json(
        { error: "Invoice not found" },
        { status: 404 }
      );
    }

    if (invoice.rows[0].status !== "pending") {
      await client.query("ROLLBACK");
      transactionStarted = false;

      return NextResponse.json(
        { error: "Invoice is not payable" },
        { status: 409 }
      );
    }

    const amount = Number(invoice.rows[0].amount_paise);
    const currency = invoice.rows[0].currency;

    if (!Number.isSafeInteger(amount) || amount <= 0 || currency !== "INR") {
      throw new Error("Invalid invoice amount or currency");
    }

    const mockOrder = createMockOrder(amount, currency);

    const saved = await client.query(
      `INSERT INTO payment_orders (
        invoice_id,
        razorpay_order_id,
        idempotency_key,
        amount_paise,
        currency,
        status
      )
      VALUES ($1, $2, $3, $4, $5, 'created')
      RETURNING id, invoice_id, razorpay_order_id,
                amount_paise, currency, status`,
      [
        body.data.invoiceId,
        mockOrder.id,
        idempotencyKey,
        amount,
        currency,
      ]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return NextResponse.json(
      { order: saved.rows[0] },
      { status: 201 }
    );
  } catch (error) {
    console.error("Payment order creation failed:", error);

    if (transactionStarted) {
      await client.query("ROLLBACK").catch(() => {});
    }

    return NextResponse.json(
      { error: "Unable to create payment order" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
