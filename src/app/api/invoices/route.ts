
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { pool } from "@/lib/db";

const querySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export async function GET(request: Request) {
  const session = await getSession();

  try {
    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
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

    const [invoiceResult, countResult] = await Promise.all([
      pool.query(
        `SELECT
           id AS invoice_id,
           invoice_number,
           description,
           amount_paise,
           currency,
           status,
           created_at
         FROM invoices
         WHERE client_id = $1
         ORDER BY created_at DESC, id DESC
         LIMIT $2 OFFSET $3`,
        [session.clientId, limit, offset]
      ),

      pool.query(
        `SELECT COUNT(*)::int AS total
         FROM invoices
         WHERE client_id = $1`,
        [session.clientId]
      ),
    ]);

    const total = countResult.rows[0].total;

    return NextResponse.json({
      status: "success",
      invoices: invoiceResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Invoice fetch failed:", error);

    return NextResponse.json(
      { error: "Unable to fetch invoices" },
      { status: 500 }
    );
  }
}
