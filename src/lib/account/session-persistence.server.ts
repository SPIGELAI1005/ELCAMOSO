/** Durable session authority. Never trust a signed client ticket without its live row. */
import { and, eq, gt, isNull, sql } from "drizzle-orm";

import { emailsAreSameAccount } from "@/lib/account/canonical-email";
import { hashToken, type AccountSession } from "@/lib/account/session-store";
import { getDb } from "@/lib/db/client";
import { accountSessions, users } from "@/lib/db/schema";

const UUID_PATTERN = "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$";
const UUID_RE = new RegExp(UUID_PATTERN, "i");

/** Persist before handing out a session ticket; do not silently recreate missing rows on read. */
export async function persistAccountSession(session: AccountSession): Promise<void> {
  if (!UUID_RE.test(session.userId)) throw new Error("Account unavailable. Please sign in again.");
  const db = getDb();
  await db.transaction(async (tx) => {
    // Match the exact durable user identity, and serialize against account deletion.
    const rows = await tx
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, session.userId))
      .for("update");
    const email = rows[0]?.email;
    if (!email || !emailsAreSameAccount(email, session.email)) {
      throw new Error("Account unavailable. Please sign in again.");
    }
    await tx.insert(accountSessions).values({
      tokenHash: hashToken(session.token),
      userId: session.userId,
      email: session.email,
      createdAt: new Date(session.createdAt),
      expiresAt: new Date(session.expiresAt),
    });
  });
}

/** Read the authoritative session and verify its account still exists. */
export async function readActiveAccountSession(
  rawToken: string,
  now = Date.now(),
): Promise<AccountSession | null> {
  const [row] = await getDb()
    .select({
      userId: accountSessions.userId,
      email: accountSessions.email,
      createdAt: accountSessions.createdAt,
      expiresAt: accountSessions.expiresAt,
      accountEmail: users.email,
    })
    .from(accountSessions)
    // Cast the guarded session-row text ID, not every users.id, to retain the users PK index.
    .innerJoin(
      users,
      sql`${users.id} = case when ${accountSessions.userId} ~* ${UUID_PATTERN} then ${accountSessions.userId}::uuid else null end`,
    )
    .where(
      and(
        eq(accountSessions.tokenHash, hashToken(rawToken)),
        isNull(accountSessions.revokedAt),
        gt(accountSessions.expiresAt, new Date(now)),
      ),
    )
    .limit(1);
  if (!row?.accountEmail || !emailsAreSameAccount(row.email, row.accountEmail)) return null;
  return {
    token: rawToken,
    userId: row.userId,
    email: row.email,
    createdAt: row.createdAt.getTime(),
    expiresAt: row.expiresAt.getTime(),
  };
}

/** Revoke only the present device's session. Account deletion separately erases every session. */
export async function revokeAccountSession(rawToken: string): Promise<void> {
  await getDb()
    .update(accountSessions)
    .set({ revokedAt: new Date() })
    .where(
      and(eq(accountSessions.tokenHash, hashToken(rawToken)), isNull(accountSessions.revokedAt)),
    );
}
