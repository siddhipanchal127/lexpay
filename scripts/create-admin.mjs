import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import pg from "pg";

const { Pool } = pg;

const email = "admin@lexpay.test";
const fullName = "LexPay Administrator";
const password = randomBytes(32).toString("base64url");

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not configured.");
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 1,
});

try {
  const passwordHash = await bcrypt.hash(password, 12);

  const result = await pool.query(
    `INSERT INTO clients (full_name, email, password_hash, role)
     VALUES ($1, $2, $3, 'admin')
     ON CONFLICT (email)
     DO UPDATE SET
       full_name = EXCLUDED.full_name,
       password_hash = EXCLUDED.password_hash,
       role = 'admin'
     RETURNING id, email, role`,
    [fullName, email, passwordHash]
  );

  writeFileSync(
    ".admin-password.txt",
    `Email: ${email}\nPassword: ${password}\n`,
    { encoding: "utf8", mode: 0o600 }
  );

  console.log("Admin account created successfully.");
  console.log("Admin ID:", result.rows[0].id);
  console.log("Admin Email:", result.rows[0].email);
  console.log("Admin Role:", result.rows[0].role);
  console.log("Password saved in protected local file.");
} catch (error) {
  console.error("Admin setup failed:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
