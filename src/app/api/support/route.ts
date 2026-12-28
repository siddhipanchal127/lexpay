import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { pool } from "@/lib/db";

const createTicketSchema = z.object({
  subject: z.string().trim().min(3).max(150),
  message: z.string().trim().min(10).max(5000),
});

export async function GET() {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    const result = await pool.query(
      `SELECT
         id,
         subject,
         message,
         status,
         created_at,
         updated_at
       FROM support_tickets
       WHERE client_id = $1
       ORDER BY created_at DESC, id DESC
       LIMIT 100`,
      [session.clientId]
    );

    return NextResponse.json({
      status: "success",
      tickets: result.rows,
    });
  } catch (error) {
    console.error("Support ticket fetch failed:", error);

    return NextResponse.json(
      { error: "Unable to load support requests" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();

    if (!session) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid request body" },
        { status: 400 }
      );
    }

    const parsed = createTicketSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Subject must be 3-150 characters and message 10-5000 characters.",
        },
        { status: 400 }
      );
    }

    const { subject, message } = parsed.data;

    const result = await pool.query(
      `INSERT INTO support_tickets (client_id, subject, message)
       VALUES ($1, $2, $3)
       RETURNING id, subject, message, status, created_at, updated_at`,
      [session.clientId, subject, message]
    );

    return NextResponse.json(
      {
        status: "success",
        message: "Support request submitted successfully.",
        ticket: result.rows[0],
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Support ticket creation failed:", error);

    return NextResponse.json(
      { error: "Unable to submit support request" },
      { status: 500 }
    );
  }
}