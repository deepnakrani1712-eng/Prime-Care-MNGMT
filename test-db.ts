import { Pool } from "pg";

async function run() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  const res = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name='users'");
  console.log(res.rows);
  process.exit(0);
}
run();
