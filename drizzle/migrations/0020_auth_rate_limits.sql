-- Do not apply to production until George explicitly approves this migration.
-- Durable OTP, promo, and drive-log rate limits shared across serverless instances.
-- The server uses DATABASE_URL (table owner, bypasses RLS). No Data API access.
CREATE TABLE IF NOT EXISTS "auth_rate_limits" (
  "scope" text NOT NULL,
  "key_hash" text NOT NULL,
  "events_json" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "last_at" timestamptz,
  "locked_until" timestamptz,
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("scope", "key_hash")
);
--> statement-breakpoint
ALTER TABLE "auth_rate_limits" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
DO $$
BEGIN
  REVOKE ALL ON public.auth_rate_limits FROM anon, authenticated;
EXCEPTION WHEN undefined_object THEN
  NULL;
END $$;
