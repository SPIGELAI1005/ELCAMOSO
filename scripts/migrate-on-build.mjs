/** Vercel release gate. Non-production builds never need live database credentials. */
import {
  applyAndVerifyMigrations,
  migrationGateConfig,
  readExpectedMigrations,
} from "./migration-gate.mjs";

try {
  const config = migrationGateConfig(process.env);
  if (config.mode === "skip") {
    console.log("[migrate-on-build] skipped (non-production build)");
  } else {
    const expected = await readExpectedMigrations();
    const postgres = (await import("postgres")).default;
    const sql = postgres(config.url, { max: 1, prepare: false, connect_timeout: 15 });
    try {
      await applyAndVerifyMigrations(sql, expected, config.mode);
      console.log(`[migrate-on-build] verified ${expected.length} migrations`);
    } finally {
      await sql.end();
    }
  }
} catch (error) {
  // Avoid logging database URLs, query parameters, or potentially sensitive SQL.
  console.error(
    "[migrate-on-build] FAILED; release blocked. Check database connectivity and the migration ledger.",
  );
  if (
    error instanceof Error &&
    /^(Migration ledger missing or mismatched|Migration gate requires|Invalid or out-of-order|Missing migration journal)/.test(
      error.message,
    )
  ) {
    console.error(error.message);
  }
  process.exitCode = 1;
}
