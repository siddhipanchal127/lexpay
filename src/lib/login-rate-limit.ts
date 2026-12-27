import "server-only";

import { createHmac } from "node:crypto";
import { pool } from "@/lib/db";

const MAX_FAILED_ATTEMPTS = 5;
const WINDOW_MINUTES = 15;

function getIdentifierHash(email: string): string {
  const secret = process.env.SESSION_SECRET;

  if (!secret) {
    throw new Error("SESSION_SECRET is not configured");
  }

  return createHmac("sha256", secret)
    .update(`login-rate-limit:${email.trim().toLowerCase()}`)
    .digest("hex");
}

export async function isEmailLoginBlocked(
  email: string
): Promise<boolean> {
  const identifierHash = getIdentifierHash(email);

  const result = await pool.query(
    `SELECT 1
     FROM login_rate_limits
     WHERE scope = 'email'
       AND identifier_hash = $1
       AND blocked_until > NOW()
     LIMIT 1`,
    [identifierHash]
  );

  return result.rowCount !== null && result.rowCount > 0;
}

export async function recordEmailLoginFailure(
  email: string
): Promise<void> {
  const identifierHash = getIdentifierHash(email);

  await pool.query(
    `INSERT INTO login_rate_limits (
       scope,
       identifier_hash,
       failed_attempts,
       window_started_at,
       blocked_until,
       updated_at
     )
     VALUES (
       'email',
       $1,
       1,
       NOW(),
       NULL,
       NOW()
     )
     ON CONFLICT (scope, identifier_hash)
     DO UPDATE SET
       failed_attempts = CASE
         WHEN login_rate_limits.window_started_at
              <= NOW() - INTERVAL '${WINDOW_MINUTES} minutes'
         THEN 1
         ELSE login_rate_limits.failed_attempts + 1
       END,
       window_started_at = CASE
         WHEN login_rate_limits.window_started_at
              <= NOW() - INTERVAL '${WINDOW_MINUTES} minutes'
         THEN NOW()
         ELSE login_rate_limits.window_started_at
       END,
       blocked_until = CASE
         WHEN login_rate_limits.window_started_at
              <= NOW() - INTERVAL '${WINDOW_MINUTES} minutes'
         THEN NULL
         WHEN login_rate_limits.failed_attempts + 1
              >= ${MAX_FAILED_ATTEMPTS}
         THEN NOW() + INTERVAL '${WINDOW_MINUTES} minutes'
         ELSE login_rate_limits.blocked_until
       END,
       updated_at = NOW()`,
    [identifierHash]
  );
}

export async function clearEmailLoginFailures(
  email: string
): Promise<void> {
  const identifierHash = getIdentifierHash(email);

  await pool.query(
    `DELETE FROM login_rate_limits
     WHERE scope = 'email'
       AND identifier_hash = $1`,
    [identifierHash]
  );
}
