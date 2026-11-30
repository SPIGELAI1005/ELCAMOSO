-- Do not apply to production until George explicitly approves this migration.
-- smile_ledger already has RLS with no policies (deny-all via the Data API),
-- but leftover GRANTs to anon/authenticated should still be revoked.
DO $$
BEGIN
  REVOKE ALL ON public.smile_ledger FROM anon, authenticated;
EXCEPTION WHEN undefined_object THEN
  NULL;
END $$;
