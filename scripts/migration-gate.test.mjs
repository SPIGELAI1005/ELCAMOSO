import test from "node:test";
import assert from "node:assert/strict";
import {
  assertMigrationPrefix,
  assertMigrationLedger,
  migrationGateConfig,
  readExpectedMigrations,
} from "./migration-gate.mjs";

test("non-production build never connects even if DATABASE_URL is present", () => {
  assert.deepEqual(
    migrationGateConfig({
      VERCEL_ENV: "preview",
      ELCAMOSO_ENV: "production",
      DATABASE_URL: "postgresql://test",
    }),
    { mode: "skip" },
  );
});
test("production fails closed without a usable DB", () => {
  assert.throws(() => migrationGateConfig({ VERCEL_ENV: "production" }), /requires/);
  assert.throws(
    () => migrationGateConfig({ ELCAMOSO_ENV: "production", DATABASE_URL: "https://test" }),
    /requires/,
  );
});
test("direct connection preferred; external migrations still require verification", () => {
  assert.deepEqual(
    migrationGateConfig({
      VERCEL_ENV: "production",
      DATABASE_URL: "postgresql://pool",
      DATABASE_URL_DIRECT: "postgresql://direct",
      MIGRATE_ON_BUILD: "verify-only",
    }),
    { mode: "verify-only", url: "postgresql://direct" },
  );
  assert.equal(
    migrationGateConfig({ MIGRATE_ON_BUILD: "1", DATABASE_URL: "postgresql://test" }).mode,
    "apply",
  );
});
test("production is verify-only even with a legacy migration opt-in", () => {
  for (const setting of [undefined, "1", "verify-only"]) {
    assert.equal(
      migrationGateConfig({
        VERCEL_ENV: "production",
        DATABASE_URL: "postgresql://test",
        MIGRATE_ON_BUILD: setting,
      }).mode,
      "verify-only",
    );
  }
});
test("checked-in migration journal is complete and ordered", async () => {
  const expected = await readExpectedMigrations();
  assert.ok(expected.length >= 21);
  assert.ok(expected.every((x) => /^[0-9a-f]{64}$/.test(x.hash)));
});
test("ledger rejects missing, mismatched and duplicate migration records", () => {
  const expected = [{ tag: "0000_example", when: 111, hash: "testhash" }];
  const valid = { created_at: "111", hash: "testhash" };
  assert.doesNotThrow(() => assertMigrationLedger(expected, [valid]));
  assert.throws(
    () => assertMigrationLedger(expected, [valid, { created_at: 222, hash: "extra" }]),
    /unexpected existing migration/,
  );
  assert.throws(() => assertMigrationLedger(expected, []), /0000_example/);
  assert.throws(
    () => assertMigrationLedger(expected, [{ ...valid, hash: "different" }]),
    /0000_example/,
  );
  assert.throws(
    () => assertMigrationLedger(expected, [valid, valid]),
    /unexpected existing migration/,
  );
  assert.equal(assertMigrationPrefix(expected, []), 0);
  assert.equal(assertMigrationPrefix(expected, [valid]), 1);
});

test("transaction applies the complete journal, is idempotent and rolls back a failed migration", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const { applyAndVerifyMigrations } = await import("./migration-gate.mjs");
  const db = new PGlite();
  // Adapt PGlite's transaction/query interface to the minimal postgres-js API
  // used by the gate; SQL, transactions, ledger and schema are real.
  const adapter = {
    begin: (run) =>
      db.transaction(async (connection) => {
        const tx = async (strings, ...values) => {
          const query = strings.reduce(
            (whole, fragment, index) => whole + (index ? "$" + index : "") + fragment,
            "",
          );
          return (await connection.query(query, values)).rows;
        };
        tx.unsafe = (statement) => connection.exec(statement);
        return run(tx);
      }),
  };
  try {
    const expected = await readExpectedMigrations();
    await applyAndVerifyMigrations(adapter, expected, "apply");
    await applyAndVerifyMigrations(adapter, expected, "apply");
    await applyAndVerifyMigrations(adapter, expected, "verify-only");
    const count = await db.query("SELECT COUNT(*)::int AS count FROM drizzle.__drizzle_migrations");
    assert.equal(count.rows[0].count, expected.length);
    const invalid = {
      tag: "9999_broken",
      when: expected.at(-1).when + 1,
      hash: "test",
      statements: ["CREATE TABLE rollback_probe (id int)", "INVALID SQL"],
    };
    await assert.rejects(() => applyAndVerifyMigrations(adapter, [...expected, invalid], "apply"));
    const probe = await db.query("SELECT to_regclass('public.rollback_probe') AS name");
    assert.equal(probe.rows[0].name, null);
    await assert.rejects(
      () => applyAndVerifyMigrations(adapter, [...expected, invalid], "verify-only"),
      /9999_broken/,
    );
  } finally {
    await db.close();
  }
});
