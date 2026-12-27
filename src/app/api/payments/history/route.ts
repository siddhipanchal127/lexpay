
import { NextResponse } from "next/server";
import { z } from "zod";
import { pool } from "@/lib/db";
import { getSession } from "@/lib/auth";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export async function GET(request: Request) {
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

  const url = new URL(request.url);

  const parsed = querySchema.safeParse({
    page: url.searchParams.get("page") ?? "1",
    limit: url.searchParams.get("limit") ?? "10",
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid pagination parameters" },
      { status: 400 }
    );
  }

  const { page, limit } = parsed.data;
  const offset = (page - 1) * limit;

  try {
    const [historyResult, countResult] = await Promise.all([
      pool.query(
        `SELECT
           p.id AS payment_record_id,
           p.razorpay_payment_id,
           p.status AS payment_status,
           p.amount_paise,
           p.created_at AS payment_date,
           po.razorpay_order_id,
           po.status AS order_status,
           i.invoice_number,
           i.description AS invoice_description,
           i.currency
         FROM payments p
         JOIN payment_orders po ON po.id = p.payment_order_id
         JOIN invoices i ON i.id = po.invoice_id
         WHERE i.client_id = $1
         ORDER BY p.created_at DESC, p.id DESC
         LIMIT $2 OFFSET $3`,
        [session.clientId, limit, offset]
      ),

      pool.query(
        `SELECT COUNT(*)::int AS total
         FROM payments p
         JOIN payment_orders po ON po.id = p.payment_order_id
         JOIN invoices i ON i.id = po.invoice_id
         WHERE i.client_id = $1`,
        [session.clientId]
      ),
    ]);

    const total = countResult.rows[0].total;

    return NextResponse.json({
      payments: historyResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Payment history fetch failed:", error);

    return NextResponse.json(
      { error: "Unable to fetch payment history" },
      { status: 500 }
    );
  }
}
