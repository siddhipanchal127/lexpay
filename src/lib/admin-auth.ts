import "server-only";

import { getSession } from "@/lib/auth";
import { pool } from "@/lib/db";

export async function getAdminSession() {
  const session = await getSession();

  if (!session) {
    return null;
  }

  const result = await pool.query(
    `SELECT id
     FROM clients
     WHERE id = $1
       AND email = $2
       AND role = 'admin'
     LIMIT 1`,
    [session.clientId, session.email]
  );

  if (result.rowCount !== 1) {
    return null;
  }

  return session;
}
