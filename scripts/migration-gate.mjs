import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Use the same timestamp and exact file hash as Drizzle's migration journal. */
export async function readExpectedMigrations(directory = "./drizzle/migrations") {
  const journal = JSON.parse(await readFile(join(directory, "meta", "_journal.json"), "utf8"));
  if (!Array.isArray(journal.entries) || journal.entries.length === 0) {
    throw new Error("Missing migration journal entries");
  }
  let previous = -Infinity;
  return Promise.all(
    journal.entries.map(async (entry) => {
      if (
        !Number.isSafeInteger(entry.when) ||
        entry.when <= previous ||
        typeof entry.tag !== "string" ||
        !/^\d{4}_[A-Za-z0-9_]+$/.test(entry.tag)
      ) {
        throw new Error("Invalid or out-of-order migration journal");
      }
      previous = entry.when;
      const body = await readFile(join(directory, entry.tag + ".sql"));
      return {
        tag: entry.tag,
        when: entry.when,
        hash: createHash("sha256").update(body).digest("hex"),
        statements: body
          .toString("utf8")
          .split("--> statement-breakpoint")
          .filter((statement) => statement.trim()),
      };
    }),
  );
}

/** Validate the existing prefix before applying new SQL; never silently skip or repair history. */
export function assertMigrationPrefix(expected, applied) {
  const ordered = [...applied].sort((a, b) => Number(a.created_at) - Number(b.created_at));
  for (let index = 0; index < ordered.length; index += 1) {
    const row = ordered[index];
    const migration = expected[index];
    if (!migration || Number(row.created_at) !== migration.when || row.hash !== migration.hash) {
      throw new Error(
        "Migration ledger missing or mismatched: " +
          (migration?.tag ?? "unexpected existing migration"),
      );
    }
  }
  return ordered.length;
}

/** A green build requires every expected migration, with its exact timestamp and hash. */
export function assertMigrationLedger(expected, applied) {
  const count = assertMigrationPrefix(expected, applied);
  if (count !== expected.length) {
    throw new Error(
      "Migration ledger missing or mismatched: " +
        expected
          .slice(count)
          .map((x) => x.tag)
          .join(", "),
    );
  }
}

/** A transaction-scoped lock serializes release builds even through transaction poolers.
 * Drizzle-compatible bookkeeping; all checked-in statements and ledger rows commit together.
 */
export async function applyAndVerifyMigrations(sql, expected, mode) {
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(1748304923, 10)`;
    if (mode === "apply") {
      await tx`CREATE SCHEMA IF NOT EXISTS drizzle`;
      await tx`CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`;
      const applied = await tx`select created_at, hash from drizzle.__drizzle_migrations`;
      const offset = assertMigrationPrefix(expected, applied);
      for (const migration of expected.slice(offset)) {
        for (const statement of migration.statements) await tx.unsafe(statement);
        await tx`insert into drizzle.__drizzle_migrations (hash, created_at) values (${migration.hash}, ${migration.when})`;
      }
    }
    const applied = await tx`select created_at, hash from drizzle.__drizzle_migrations`;
    assertMigrationLedger(expected, applied);
  });
}

export function migrationGateConfig(env) {
  const production = env.VERCEL_ENV
    ? env.VERCEL_ENV === "production"
    : env.ELCAMOSO_ENV === "production";
  const enabled = production || env.MIGRATE_ON_BUILD === "1";
  if (!enabled) return { mode: "skip" };
  const url = env.DATABASE_URL_DIRECT || env.POSTGRES_URL_NON_POOLING || env.DATABASE_URL;
  if (!url || !/^postgres(?:ql)?:\/\//.test(url)) {
    throw new Error("Migration gate requires a valid Postgres connection string");
  }
  // Production deployments only verify the approved migration ledger. Pending
  // migrations must be explicitly authorized and applied through the separate
  // migration pipeline. In particular, an inherited MIGRATE_ON_BUILD=1 cannot
  // turn a code-only production deployment into a schema change.
  return {
    mode: production || env.MIGRATE_ON_BUILD === "verify-only" ? "verify-only" : "apply",
    url,
  };
}
