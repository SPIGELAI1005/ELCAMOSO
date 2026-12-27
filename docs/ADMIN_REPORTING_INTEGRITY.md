# Admin reporting integrity — P0 safety follow-up (candidate only)

The public analytics health endpoint was configured on production during the owner audit. The authenticated dashboard totals were not accessed or reconciled. The earlier aggregation could delete raw records on a failed daily write, duplicate records when deletion failed, overwrite prior dates on late arrivals, and discard late events on the next compaction. These defects were reproduced with synthetic storage; historical production loss has not been established.

## Release contract

- Admin analytics GET and date-range changes perform only bounded listings and reads of usage blobs. No compaction, writes, deletes, recovery/backfill, billing changes, or migration execution. Admin overview access-audit insert remains intentional; existing authorization guards remain in place.
- Account admin GET returns 503 when database schema is missing; the approved build/release migration gate is the only migration path. No migration is introduced.
- Usage reports use UTC calendar days (7–90), zero-fill complete scans, count consecutive 7 days for WAU and the actual current UTC date for DAU. They merge late raw batches by the event date, not the receipt date.
- Month-scoped scan budget is 2,000 listed records per source (raw/daily), reads are bounded in groups of eight. Capped, failed and invalid records are flagged. Missing source is unavailable rather than a zero. Partial and legacy totals are estimates. Stale/error/range change clears the old snapshot; show read timestamp and source. No raw device IDs are returned in the admin report; client error messages are only returned as generic categories.
- Historical daily files cannot identify which raw records were consumed. Never add ambiguous raw files from the same receipt date as a legacy daily file; flag the overlap and preserve every blob for future reconciliation. Late raw events from a different, noncompacted receipt date merge into their correct event day. No claim that legacy values are accurate, recovered or deduplicated.
- Account statistics explicitly describe registered rows, stored subscription records, and valid login sessions (not online). Reported cockpit segments are not true listen time; reported drive endings are not all drives. Usage remains opt-in, delayed and browser-reported. Feedback category breakdown covers at most 500 latest items across dates, not the selected date range. Stripe sums account-wide captured EUR charges less refunds by charge creation date, not revenue recognition or MRR; test/live, scan limits and unsupported/mixed currencies are visible. No real Stripe requests were made in tests.

## Next stages (not in this candidate)

Implement durable idempotency/event and batch ids, acknowledged retry, reliable consent and actual audition vs drive/session instrumentation; isolate test traffic and bound ingest per actor across instances. Move to a durable scheduled aggregate/checkpoint ledger, retaining raw data until separately authorized reconciliation and retention policy. Product-level Stripe reconciliation, real paid active/churn/MRR and plan revenue; user journey conversion, listening retention, browser-confirmed audio and precise GPS failure status, not presumed garage or cabin playback. Distinct local Recently Played remains device-only. No raw GPS or user location upload. Review historical records with explicit authorization and preserve audit evidence.

## Acceptance

- Fixed Dec 27 UTC, one distinct device on Dec 20 and one on Dec 26, no events on Dec 27: complete source yields DAU=0, WAU=1, with calendar zero-fill. Missing source unavailable; partial/capped shown visibly.
- Late event from un-compacted receipt day merges into its event date; repeat reads are stable and cannot write/delete. Legacy receipt overlap excluded and flagged, not silently counted twice.
- Admin read failures must never trigger database schema migration. Maintain separate admin access audit and no-store.
- Production rollout and historical reconciliation require explicit release approval; real Tesla/iPhone testing and the preceding P0 release gates remain outstanding.
