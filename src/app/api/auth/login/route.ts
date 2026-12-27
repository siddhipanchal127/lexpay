import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { pool } from "@/lib/db";
import { createSession } from "@/lib/auth";
import {
  isEmailLoginBlocked,
  recordEmailLoginFailure,
  clearEmailLoginFailures,
} from "@/lib/login-rate-limit";

const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(72),
});

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const { password } = parsed.data;

    const isBlocked = await isEmailLoginBlocked(email);

    if (isBlocked) {
      return NextResponse.json(
        { error: "Too many failed login attempts. Try again later." },
        { status: 429 }
      );
    }

    const result = await pool.query(
      `SELECT id, email, password_hash
       FROM clients
       WHERE email = $1
       LIMIT 1`,
      [email]
    );

    const client = result.rows[0];

    if (
      !client ||
      !client.password_hash ||
      typeof client.password_hash !== "string"
    ) {
      await recordEmailLoginFailure(email);

      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    const passwordMatches = await bcrypt.compare(
      password,
      client.password_hash
    );

    if (!passwordMatches) {
      await recordEmailLoginFailure(email);

      return NextResponse.json(
        { error: "Invalid email or password" },
        { status: 401 }
      );
    }

    await clearEmailLoginFailures(email);
    await createSession(Number(client.id), client.email);

    return NextResponse.json({
      status: "success",
      message: "Login successful",
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to process login" },
      { status: 500 }
    );
  }
}
