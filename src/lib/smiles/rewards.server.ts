/**
 * Server-only Smile rewards ledger. Every call fails soft: without DATABASE_URL or before
 * migration 0010 runs, reads return an empty status and writes award nothing.
 */
import { sql } from "drizzle-orm";
import { randomInt } from "node:crypto";

import { getDb } from "@/lib/db/client";
import { entitlementsForPlan } from "@/lib/entitlements/plans";
import { founderDriveUnlimitedUntilMs, FOUNDERS_PACK_GRANT_SOURCE } from "@/lib/founders/founders";
import {
  anonName,
  berlinDay,
  cappedAward,
  emptySmileStatus,
  higherSmileLevel,
  INVITE_MAX_MONTHS,
  leaderboardBadgeFor,
  mergeOwnedItems,
  REFERRAL_BONUS,
  REF_CODE_RE,
  shopItem,
  smileLevelWithFloor,
  themesUnlockedByLevel,
  type LeaderboardBadge,
  type SmileLevelName,
  type SmileStatus,
  weekStart,
} from "@/lib/smiles/rewards";
import { isRecentJourney, isRewardEligibleJourney, JOURNEY_SMILES } from "./policy";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EARN = sql`reason in ('card','share','streak','referral')`;
export const hasRewardsDb = (userId?: string) =>
  Boolean(process.env["DATABASE_URL"]) && (userId == null || UUID_RE.test(userId));

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
type Exec = Pick<Tx, "execute">;
const rows = async <T>(db: Exec, q: ReturnType<typeof sql>): Promise<T[]> => {
  const r = (await db.execute(q)) as unknown as T[] | { rows: T[] };
  return Array.isArray(r) ? r : r.rows; // postgres-js returns an array, PGlite { rows }
};

function soft<T>(label: string, fallback: T) {
  return (e: unknown): T => {
    console.error(`[smiles] ${label} failed`, e instanceof Error ? e.message : e);
    return fallback;
  };
}

/**
 * Founder 1.5× must be decided in the same database session as the award.
 * A separate cached loadFounderRecord (dynamic import, 10s memory, errors → not a Founder)
 * was missing the multiplier on live card awards.
 */
async function isFounderUser(db: Exec, userId: string): Promise<boolean> {
  try {
    const [r] = await rows<{ f: boolean }>(
      db,
      sql`select (founder_at is not null or founder_seat is not null) as f
          from users where id = ${userId}::uuid`,
    );
    return Boolean(r?.f);
  } catch {
    return false;
  }
}

async function readLevelFloor(db: Exec, userId: string): Promise<string | null> {
  try {
    const [r] = await rows<{ peak: string | null; level: string | null }>(
      db,
      sql`select smile_level_peak as peak, smile_level as level from users where id = ${userId}::uuid`,
    );
    return r?.peak ?? r?.level ?? null;
  } catch {
    try {
      const [r] = await rows<{ level: string | null }>(
        db,
        sql`select smile_level as level from users where id = ${userId}::uuid`,
      );
      return r?.level ?? null;
    } catch {
      return null;
    }
  }
}

async function writeTotals(
  db: Exec,
  userId: string,
  balance: number,
  levelName: SmileLevelName,
): Promise<void> {
  try {
    await db.execute(
      sql`update users set smile_total = ${balance}, smile_level = ${levelName}, smile_level_peak = ${levelName}
          where id = ${userId}::uuid`,
    );
  } catch {
    await db.execute(
      sql`update users set smile_total = ${balance}, smile_level = ${levelName}
          where id = ${userId}::uuid`,
    );
  }
}

async function earnedToday(db: Exec, userId: string, now: number): Promise<number> {
  const [r] = await rows<{ n: number }>(
    db,
    sql`select coalesce(sum(amount),0)::int as n from smile_ledger where user_id = ${userId} and ${EARN}
        and (created_at at time zone 'Europe/Berlin')::date = ${berlinDay(now)}::date`,
  );
  return Number(r?.n ?? 0);
}

async function refreshTotals(db: Exec, userId: string): Promise<void> {
  const [r] = await rows<{ bal: number; earned: number }>(
    db,
    sql`select coalesce(sum(amount),0)::int as bal,
        coalesce(sum(amount) filter (where ${EARN}),0)::int as earned
        from smile_ledger where user_id = ${userId}`,
  );
  const earned = Number(r?.earned ?? 0);
  const level = smileLevelWithFloor(earned, await readLevelFloor(db, userId));
  await writeTotals(db, userId, Number(r?.bal ?? 0), level.name);
}

async function lockUser(tx: Exec, userId: string) {
  // Never insert an email-less users row here — that can get a second Founder seat.
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"smiles:" + userId}))`);
}

async function insertEntry(
  tx: Exec,
  e: {
    userId: string;
    amount: number;
    reason: string;
    ref: string;
    sound?: string | null;
    country?: string | null;
  },
): Promise<boolean> {
  const r = await rows<{ id: string }>(
    tx,
    sql`insert into smile_ledger (user_id, amount, reason, ref, sound, country)
        values (${e.userId}, ${e.amount}, ${e.reason}, ${e.ref}, ${e.sound ?? null}, ${e.country ?? null})
        on conflict do nothing returning id`,
  );
  return r.length > 0;
}

// Do not backfill redeemable points from cards: the historical card score was
// supplied by the browser and is not an authoritative ledger entry.
/** The debit/qualification marker and entitlement grant belong in the same
 * transaction. Retain permanent and longer existing grants; the caller holds
 * the per-account advisory lock. No independent DB connection is acquired.
 */
async function grantSmileDrivePlusInTx(
  tx: Exec,
  userId: string,
  days: number,
  source: string,
  now: number,
): Promise<boolean> {
  const account = await rows<{ founder_at: Date | string | null }>(
    tx,
    sql`select founder_at from users where id = ${userId}::uuid for update`,
  );
  if (!account.length) throw new Error("Missing reward account");
  const ents = [...entitlementsForPlan("DRIVE_COMPLETE")];
  const grants = await rows<{
    entitlement: string;
    expires_at: Date | string | null;
    source: string | null;
    created_at: Date | string;
  }>(
    tx,
    sql`select entitlement, expires_at, source, created_at from entitlement_grants
      where user_id = ${userId}::uuid and kind = 'promo_entitlement' for update`,
  );
  const targetGrants = grants.filter((g) => ents.some((e) => e === g.entitlement));
  if (ents.every((ent) => targetGrants.some((g) => g.entitlement === ent && g.expires_at === null)))
    return false;
  const time = (d: Date | string | null | undefined) => (d == null ? null : new Date(d).getTime());
  const founderTimes = grants
    .filter((g) => g.source === FOUNDERS_PACK_GRANT_SOURCE)
    .map((g) => time(g.created_at))
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const founderUntil = founderDriveUnlimitedUntilMs({
    founderAt: time(account[0]?.founder_at),
    purchasedAt: founderTimes.length ? Math.min(...founderTimes) : null,
  });
  const ends = targetGrants
    .map((g) => time(g.expires_at))
    .filter((v): v is number => v !== null && Number.isFinite(v));
  const expiresAt = new Date(Math.max(now, founderUntil ?? now, ...ends) + days * 86_400_000);
  for (const entitlement of ents) {
    await tx.execute(sql`insert into entitlement_grants (user_id, kind, entitlement, expires_at, source)
      values (${userId}::uuid, 'promo_entitlement', ${entitlement}, ${expiresAt.toISOString()}::timestamptz, ${source})
      on conflict (user_id, kind, entitlement) where entitlement is not null
      do update set expires_at = case when entitlement_grants.expires_at is null then null
          else greatest(entitlement_grants.expires_at, excluded.expires_at) end, updated_at = now()`);
  }
  return true;
}

async function invalidateRewardBilling(...userIds: string[]): Promise<void> {
  try {
    const { invalidateDurableBillingCache } = await import("@/lib/billing/durable-state.server");
    for (const id of userIds) invalidateDurableBillingCache(id);
  } catch {
    // Committed durable grants remain authoritative if cache invalidation fails.
  }
}

function randomCode(): string {
  const a = "abcdefghjkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < 8; i++) s += a[randomInt(a.length)];
  return s;
}

export async function getSmileStatus(userId: string, now = Date.now()): Promise<SmileStatus> {
  if (!hasRewardsDb(userId)) return emptySmileStatus();
  try {
    const db = getDb();
    const [u] = await rows<{ handle: string | null; code: string | null }>(
      db,
      sql`select smile_handle as handle, smile_ref_code as code from users where id = ${userId}::uuid`,
    );
    let code = u?.code ?? null;
    if (u && !code) {
      const candidate = randomCode();
      await db
        .execute(
          sql`update users set smile_ref_code = ${candidate}
          where id = ${userId}::uuid and smile_ref_code is null`,
        )
        .catch(() => undefined);
      const [current] = await rows<{ code: string | null }>(
        db,
        sql`select smile_ref_code as code from users where id = ${userId}::uuid`,
      );
      code = current?.code ?? null;
    }
    const [r] = await rows<{ bal: number; earned: number }>(
      db,
      sql`select coalesce(sum(amount),0)::int as bal,
          coalesce(sum(amount) filter (where ${EARN}),0)::int as earned
          from smile_ledger where user_id = ${userId}`,
    );
    const owned = await rows<{ ref: string }>(
      db,
      sql`select ref from smile_ledger where user_id = ${userId} and reason = 'redeem' and ref like 'theme-%'`,
    );
    const [inv] = await rows<{ id: string; ref: string }>(
      db,
      sql`select id::text as id, ref from smile_ledger where user_id = ${userId} and reason = ${INVITE_REWARD_REASON}
          and created_at > now() - interval '30 days' order by created_at desc limit 1`,
    );
    const [ic] = await rows<{ n: number }>(
      db,
      sql`select count(*)::int as n from smile_ledger where user_id = ${userId} and reason = ${INVITE_REWARD_REASON} and ref <> ${userId}`,
    );
    const invites = Number(ic?.n ?? 0);
    if (!u) return emptySmileStatus();
    const balance = Number(r?.bal ?? 0);
    const earned = Number(r?.earned ?? 0);
    let activeTheme: string | null = null;
    try {
      const [t] = await rows<{ t: string | null }>(
        db,
        sql`select smile_theme as t from users where id = ${userId}::uuid`,
      );
      activeTheme = t?.t ?? null;
    } catch {
      /* migration 0011 not applied yet: client falls back to localStorage */
    }
    const level = smileLevelWithFloor(earned, await readLevelFloor(db, userId));
    return {
      available: true,
      balance,
      earned,
      level,
      earnedToday: await earnedToday(db, userId, now),
      refCode: code,
      handle: u?.handle ?? null,
      owned: mergeOwnedItems(
        owned.map((o) => o.ref),
        level.name,
      ),
      activeTheme,
      inviteReward: inv
        ? {
            id: inv.id,
            role:
              inv.ref === userId
                ? "friend"
                : invites > INVITE_MAX_MONTHS
                  ? "inviter-capped"
                  : "inviter",
          }
        : null,
      inviteMonths: Math.min(invites, INVITE_MAX_MONTHS),
    };
  } catch (e) {
    return soft("status", emptySmileStatus())(e);
  }
}

export interface AwardResult {
  awarded: number;
  streak: number;
  status: SmileStatus;
}

/** One fixed award per account per Berlin day. The browser summary is not
 * authenticated vehicle telemetry; the server decides the award and binds it
 * to a stored card, a verified account, and a durable, bounded ledger.
 */
export async function awardCard(
  userId: string,
  card: {
    journeyId: string;
    distanceKm: number;
    sound: string;
    country: string | null;
    durationMs?: number | undefined;
    movingMs?: number | undefined;
    completedAt?: number | undefined;
  },
  now = Date.now(),
): Promise<AwardResult> {
  const none = async () => ({ awarded: 0, streak: 0, status: await getSmileStatus(userId, now) });
  if (!hasRewardsDb(userId)) return { awarded: 0, streak: 0, status: emptySmileStatus() };
  if (
    !isRecentJourney(card.completedAt, now) ||
    !isRewardEligibleJourney(card.distanceKm * 1000, card.durationMs, card.movingMs)
  )
    return none();
  try {
    const awarded = await getDb().transaction(async (tx) => {
      await lockUser(tx, userId);
      const [account] = await rows<{ email: string | null }>(
        tx,
        sql`select email from users where id = ${userId}::uuid`,
      );
      if (!account?.email) return 0;
      // Do not pay a duplicate, even if its card is edited or removed. Limit
      // daily awards independently of the supplied journey ID or score.
      const duplicate = await rows<{ id: string }>(
        tx,
        sql`select id from smile_ledger where user_id = ${userId} and reason = 'card'
          and (ref = ${card.journeyId} or (created_at at time zone 'Europe/Berlin')::date = ${berlinDay(now)}::date) limit 1`,
      );
      if (duplicate.length) return 0;
      const [saved] = await rows<{ id: string }>(
        tx,
        sql`select id from smiles_cards where user_id = ${userId} and journey_id = ${card.journeyId}`,
      );
      if (!saved) return 0;
      const amount = cappedAward(
        JOURNEY_SMILES,
        await earnedToday(tx, userId, now),
        await isFounderUser(tx, userId),
      );
      if (amount <= 0) return 0;
      const recorded = await insertEntry(tx, {
        userId,
        amount,
        reason: "card",
        ref: card.journeyId,
        sound: card.sound,
        country: card.country,
      });
      if (!recorded) return 0;
      await refreshTotals(tx, userId);
      return amount;
    });
    // Also retries an earlier qualification whose transaction rolled back.
    // Qualification remains idempotent and uses only existing ledger entries.
    await qualifyReferral(userId);
    return { awarded, streak: 0, status: await getSmileStatus(userId, now) };
  } catch (e) {
    return soft("award", { awarded: 0, streak: 0, status: emptySmileStatus() })(e);
  }
}

/** Compatibility with old clients. Sharing is optional, never a point claim. */
export async function awardShare(
  userId: string,
  _journeyId: string,
  now = Date.now(),
): Promise<AwardResult> {
  return { awarded: 0, streak: 0, status: await getSmileStatus(userId, now) };
}

/** New account arrived via ?ref=code. Link only; rewards require qualification. */
export async function applyReferral(userId: string, code: string): Promise<boolean> {
  if (!hasRewardsDb(userId) || !REF_CODE_RE.test(code)) return false;
  try {
    const applied = await getDb().transaction(async (tx) => {
      await lockUser(tx, userId);
      const [me] = await rows<{ by: string | null; fresh: boolean }>(
        tx,
        sql`select smile_referred_by as by, (email is not null and created_at > now() - interval '3 days') as fresh from users where id = ${userId}::uuid`,
      );
      if (!me || me.by || !me.fresh) return false;
      const [ref] = await rows<{ id: string }>(
        tx,
        sql`select id::text as id from users where smile_ref_code = ${code} and email is not null and created_at < (select created_at from users where id = ${userId}::uuid)`,
      );
      if (!ref || ref.id === userId) return false;
      const linked = await rows<{ id: string }>(
        tx,
        sql`update users set smile_referred_by = ${ref.id}
            where id = ${userId}::uuid and smile_referred_by is null returning id`,
      );
      return linked.length > 0;
    });
    if (applied) await qualifyReferral(userId);
    return applied;
  } catch (e) {
    return soft("referral", false)(e);
  }
}

export const INVITE_DRIVE_PLUS_DAYS = 30;

export const INVITE_REWARD_REASON = "invite_driveplus";

/**
 * Friend qualifies once: referred (fresh account, not self), email confirmed (users.email is only
 * set from a verified identity) and at least one real drive (a 'card' ledger row, which is only
 * written for >= 1 km, >= 1 min). Then both get 1 month of Drive+, stacked. Idempotent via the
 * ledger unique index (user_id, reason, ref): the friend's id is the ref on both rows.
 */
export async function qualifyReferral(
  friendId: string,
  now = Date.now(),
): Promise<{ inviter: string; inviterGotDrivePlus: boolean } | null> {
  if (!hasRewardsDb(friendId)) return null;
  try {
    const inviter = await getDb().transaction(async (tx) => {
      const [f] = await rows<{ by: string | null; email: string | null }>(
        tx,
        sql`select smile_referred_by as by, email from users where id = ${friendId}::uuid`,
      );
      if (!f?.by || f.by === friendId || !f.email) return null;
      const drove = await rows<{ id: string }>(
        tx,
        sql`select id from smile_ledger where user_id = ${friendId} and reason = 'card' and amount > 0 limit 1`,
      );
      if (!drove.length) return null;
      for (const id of [friendId, f.by].sort()) await lockUser(tx, id);
      const ok = await insertEntry(tx, {
        userId: f.by,
        amount: 0,
        reason: INVITE_REWARD_REASON,
        ref: friendId,
      });
      if (!ok) return null; // already rewarded for this friend
      await insertEntry(tx, {
        userId: friendId,
        amount: 0,
        reason: INVITE_REWARD_REASON,
        ref: friendId,
      });
      const [c] = await rows<{ n: number }>(
        tx,
        sql`select count(*)::int as n from smile_ledger where user_id = ${f.by} and reason = ${INVITE_REWARD_REASON} and ref <> ${f.by}`,
      );
      const inviterGets = Number(c?.n ?? 0) <= INVITE_MAX_MONTHS;
      if (inviterGets) {
        const amount = cappedAward(
          REFERRAL_BONUS,
          await earnedToday(tx, f.by, now),
          await isFounderUser(tx, f.by),
        );
        // Historical immediately credited referrals already have this ref;
        // the unique ledger key prevents a second award at qualification.
        if (amount > 0)
          await insertEntry(tx, { userId: f.by, amount, reason: "referral", ref: friendId });
        await refreshTotals(tx, f.by);
      }
      for (const id of inviterGets ? [f.by, friendId] : [friendId])
        await grantSmileDrivePlusInTx(
          tx,
          id,
          INVITE_DRIVE_PLUS_DAYS,
          `smile-invite:${friendId}`,
          now,
        );
      return { id: f.by, inviterGets };
    });
    if (!inviter) return null;
    await invalidateRewardBilling(inviter.id, friendId);
    return { inviter: inviter.id, inviterGotDrivePlus: inviter.inviterGets };
  } catch (e) {
    return soft("invite reward", null)(e);
  }
}

export type RedeemResult = { ok: true; status: SmileStatus } | { ok: false; error: string };

export async function redeemItem(
  userId: string,
  itemId: string,
  now = Date.now(),
): Promise<RedeemResult> {
  const item = shopItem(itemId);
  if (!item || item.soon) return { ok: false, error: "Not in the shop yet." };
  if (!hasRewardsDb(userId))
    return { ok: false, error: "Smile Shop is warming up. Try again soon." };
  try {
    const res = await getDb().transaction(async (tx) => {
      await lockUser(tx, userId);
      const [tot] = await rows<{ bal: number; earned: number }>(
        tx,
        sql`select coalesce(sum(amount),0)::int as bal,
            coalesce(sum(amount) filter (where ${EARN}),0)::int as earned
            from smile_ledger where user_id = ${userId}`,
      );
      const level = smileLevelWithFloor(Number(tot?.earned ?? 0), await readLevelFloor(tx, userId));
      const included = Boolean(
        item.unlockLevel && themesUnlockedByLevel(level.name).includes(item.id),
      );
      if (
        included ||
        (item.kind === "theme" && themesUnlockedByLevel(level.name).includes(item.id))
      )
        return "Already yours.";
      if (item.unlockLevel && item.cost <= 0) return `Reach ${item.unlockLevel} to unlock.`;
      if (Number(tot?.bal ?? 0) < item.cost) return "Not enough smiles yet.";
      const ref = item.kind === "theme" ? item.id : `${item.id}:${berlinDay(now)}`;
      const already = await rows<{ id: string }>(
        tx,
        sql`select id from smile_ledger where user_id = ${userId}
        and reason = 'redeem' and ref = ${ref}`,
      );
      if (already.length) return "Already yours.";
      if (item.kind === "drive_plus_trial") {
        const granted = await grantSmileDrivePlusInTx(tx, userId, 3, `smile-shop:${ref}`, now);
        if (!granted) return "Already yours.";
      }
      if (!(await insertEntry(tx, { userId, amount: -item.cost, reason: "redeem", ref })))
        throw new Error("Duplicate redemption");
      await refreshTotals(tx, userId);
      return null;
    });
    if (res) return { ok: false, error: res };
    if (item.kind === "drive_plus_trial") await invalidateRewardBilling(userId);
    return { ok: true, status: await getSmileStatus(userId, now) };
  } catch (e) {
    return soft<RedeemResult>("redeem", { ok: false, error: "Could not redeem right now." })(e);
  }
}

export async function setSmileHandle(userId: string, handle: string | null): Promise<boolean> {
  if (!hasRewardsDb(userId)) return false;
  try {
    const db = getDb();
    const updated = await rows<{ h: string | null }>(
      db,
      sql`update users set smile_handle = ${handle} where id = ${userId}::uuid returning smile_handle as h`,
    );
    return updated.length > 0;
  } catch (e) {
    return soft("handle", false)(e);
  }
}

export interface BoardRow {
  name: string;
  smiles: number;
  me: boolean;
  level: SmileLevelName;
  badge: LeaderboardBadge;
}
export interface BoardGroup {
  key: string;
  rows: BoardRow[];
}
export interface Leaderboard {
  weekOf: string;
  byCountry: BoardGroup[];
  bySound: BoardGroup[];
}

/** Weekly (Monday, Berlin) leaderboard. Shows handles or anonymous names, never emails. */
export async function getLeaderboard(
  viewerId: string | null,
  now = Date.now(),
): Promise<Leaderboard> {
  const weekOf = weekStart(now);
  const empty = { weekOf, byCountry: [], bySound: [] };
  if (!hasRewardsDb()) return empty;
  try {
    const db = getDb();
    let viewerHandle: string | null = null;
    if (viewerId && UUID_RE.test(viewerId)) {
      const [viewer] = await rows<{ h: string | null }>(
        db,
        sql`select smile_handle as h from users where id = ${viewerId}::uuid`,
      ).catch(() => []);
      viewerHandle = viewer?.h ?? null;
    }
    const mine = (uid: string) => viewerId != null && uid.toLowerCase() === viewerId.toLowerCase();
    const since = sql`(l.created_at at time zone 'Europe/Berlin')::date >= ${weekOf}::date`;
    const load = async (col: "country" | "sound") => {
      type Row = {
        k: string;
        uid: string;
        handle: string | null;
        n: number;
        level: string | null;
        peak: string | null;
      };
      const base = (withPeak: boolean) =>
        withPeak
          ? sql`select coalesce(l.${sql.raw(col)}, '—') as k, l.user_id as uid, u.smile_handle as handle,
                u.smile_level as level, u.smile_level_peak as peak, sum(l.amount)::int as n
                from smile_ledger l left join users u on lower(u.id::text) = lower(l.user_id)
                where ${EARN} and ${since}
                group by 1, 2, 3, 4, 5 order by n desc limit 200`
          : sql`select coalesce(l.${sql.raw(col)}, '—') as k, l.user_id as uid, u.smile_handle as handle,
                u.smile_level as level, null as peak, sum(l.amount)::int as n
                from smile_ledger l left join users u on lower(u.id::text) = lower(l.user_id)
                where ${EARN} and ${since}
                group by 1, 2, 3, 4 order by n desc limit 200`;
      let data: Row[];
      try {
        data = await rows<Row>(db, base(true));
      } catch {
        data = await rows<Row>(db, base(false));
      }
      const groups = new Map<string, BoardRow[]>();
      for (const d of data) {
        const g = groups.get(d.k) ?? [];
        const isMe = mine(d.uid);
        const level = higherSmileLevel(d.level, d.peak);
        if (g.length < 5)
          g.push({
            name: (isMe ? viewerHandle : null) || d.handle || anonName(d.uid),
            smiles: Number(d.n),
            me: isMe,
            level,
            badge: leaderboardBadgeFor(level),
          });
        groups.set(d.k, g);
      }
      return [...groups.entries()]
        .map(([key, r]) => ({ key, rows: r }))
        .sort((a, b) => (b.rows[0]?.smiles ?? 0) - (a.rows[0]?.smiles ?? 0))
        .slice(0, 6);
    };
    return { weekOf, byCountry: await load("country"), bySound: await load("sound") };
  } catch (e) {
    return soft<Leaderboard>("leaderboard", empty)(e);
  }
}

/** Store the active card theme; only owned themes (or default). False if not stored. */
export async function setSmileTheme(userId: string, themeId: string): Promise<boolean> {
  if (!hasRewardsDb(userId)) return false;
  try {
    const db = getDb();
    if (themeId !== "default") {
      const own = await rows<{ id: string }>(
        db,
        sql`select id from smile_ledger where user_id = ${userId} and reason = 'redeem' and ref = ${themeId}`,
      );
      const [tot] = await rows<{ earned: number }>(
        db,
        sql`select coalesce(sum(amount) filter (where ${EARN}),0)::int as earned
            from smile_ledger where user_id = ${userId}`,
      );
      const level = smileLevelWithFloor(Number(tot?.earned ?? 0), await readLevelFloor(db, userId));
      const included = themesUnlockedByLevel(level.name).includes(themeId);
      if (!own.length && !included) return false;
    }
    await db.execute(sql`update users set smile_theme = ${themeId} where id = ${userId}::uuid`);
    return true;
  } catch (e) {
    return soft("theme", false)(e);
  }
}
