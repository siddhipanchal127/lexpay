
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { pool } from "@/lib/db";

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
      `SELECT id, full_name, email
       FROM clients
       WHERE id = $1 AND email = $2
       LIMIT 1`,
      [session.clientId, session.email]
    );

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: "Customer account not found" },
        { status: 401 }
      );
    }

    return NextResponse.json({
      status: "success",
      customer: result.rows[0],
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to verify session" },
      { status: 500 }
    );
  }
}
