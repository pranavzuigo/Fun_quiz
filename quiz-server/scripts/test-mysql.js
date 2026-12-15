'use strict';

const { createMysqlPool } = require('../database/mysql');

async function main() {
  const pool = createMysqlPool({ connectionLimit: 2 });

  const conn = await pool.getConnection();
  try {
    await conn.ping();
    const [rows] = await conn.execute(
      "SELECT DATABASE() AS database_name, VERSION() AS server_version"
    );
    console.log(JSON.stringify({
      connected: true,
      database: rows[0].database_name,
      serverVersion: rows[0].server_version
    }, null, 2));
  } finally {
    conn.release();
    await pool.end();
  }
}

main().catch(error => {
  console.error(`MySQL connection failed: ${error.message}`);
  process.exitCode = 1;
});
