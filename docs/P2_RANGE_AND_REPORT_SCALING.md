# P2 first-sound range benchmark and read-only report scalability

## Quick Start: corrected test, no audio change

The earlier local adapter served the entire 1,455,164-byte, 44.5-second `feel-a-machine.m4a` with HTTP 200 even when the browser requested a byte range. The existing M4A has a 1,446,002-byte mdat at offset 36 and a 9,126-byte moov metadata atom near the end (offset 1,446,038). It is not fast-start organized, so a no-range response can force the metadata wait.

Re-ran actual built Quick Start in fresh Chromium mobile-sized guest contexts, 390×844, 3× CPU, 100ms latency, 200 kB/s download, 75 kB/s upload, no service worker, analytics/cloud off. Same exact existing file and playback control; only the loopback adapter's range behavior differed. Measured from clicking **Listen without GPS** until the browser's Sample playing indicator.

| Adapter | Two cold times | Browser request pattern |
| --- | --- | --- |
| Ignores Range (200) | 7.655s, 7.609s | bytes=0- returned full file |
| Honors Range (206) | 0.942s, 0.940s | bytes=0-, tail bytes=1441792-, continuation bytes=32768- |

The previous ~7.6s result was reproduced by the range-ignorant adapter, not evidence that the actual Vercel release is slow. The range-aware local test plays within ~1s under the same simulated link, so there is no justification to alter this recording or protected profiles for that measurement. No production/CDN or physical hardware claim. Verify the actual host's response headers/206 behavior and a real iPhone/Tesla later; use the optional local `scripts/measure-quick-start-range.mjs` after a preview build to reproduce. No audio bytes, licensing metadata or gain changed.

## Report accuracy at higher raw-batch counts

The old raw report scanned by month in pathname order. A busy early date in the same month could consume the entire 2,000-record listing budget despite being outside the selected 7-day range. This could hide recent data behind a partial chart.

- List exact UTC receipt-day prefixes within the requested range plus the prior boundary day, newest-first bounded waves (8 dates, up to 200 entries per request, max 160 raw pages, max 2,000 processed raw references). Give adjacent dates their first page before paging a dense date in the same wave; preserve read concurrency 8 and immutable read-only adapter.
- Explicit receipt-date listing coverage (requested / complete / partial / unscanned), alongside the existing partial-source reasons. A listing is not proof of complete event-day metrics: delayed batches may contribute to earlier dates. The UI warns that observed/omitted activity is not a verified zero. Synthetic actual Admin panel rendered and verified this warning at 1280 and 390px. Existing legacy overlap and day-report semantics remain intact.
- Synthetic cases prove a 2,001-record unrelated earlier day cannot starve the recent window; a genuinely dense window stays at 2,000 reads and includes an adjacent date. No old data changed or deleted. Day sharding costs more list calls for sparse long ranges but bounds waste, makes recent figures more representative and never pretends that the scan cap provides full scale.

## Durable aggregate design / future gated rollout

A further durable scale improvement should use transactional relational ingestion with a new explicitly approved schema, not mutate historical Blob files on dashboard reads:

1. Introduce a new protocol version and batch ledger keyed by stable batch ID and canonical content hash. Validate field bounds/minimization as now. Within one DB transaction, insert the new immutable ledger/staging event rows and update per-day metrics only if the ledger insertion wins; retries acknowledge only matching prior content. Preserve existing rolling global/actor rate limits and do not call production DB or apply a migration in preview.
2. Maintain per-day metric dimensions and a unique UTC day/anonymous device association (not account identity) for exact deduplicated DAU/WAU **within accepted opt-in data**. Avoid summing distinct counts across days or storage sources. Count actual event timestamps rather than receipt day. Keep Drive vs parked-audition separate, and exclude known tests.
3. At cutover, old v1/v2 clients and pending batches continue the existing Blob protocol. Only new v3 batches use the transactional ledger; never double count a batch from both stores. Combine new DB and old Blob summaries by metric and union anonymous devices for distinct counts. Report source, as-of, partial/read failures, and explicit overlap uncertainty for unreconciled legacy summaries.
4. Backfill immutable modern raw batches later with a checkpoint ledger and small separately approved reconciliation jobs; preserve original raw/legacy daily files. Do not silently reconstruct missing history or replay migrations. Set retention and deletion policy explicitly, minimize the retained identity and encrypt/access-control stores. Add PGlite concurrency, duplicate/content-conflict, partial failure, late-day, cross-source dedup, replay and privacy tests, then synthetic load tests in isolated infrastructure.
5. The migration and any real backfill/checkpoint producer require a separate release decision, verified backups, dry-run, migration ledger checks and staging acceptance. Production remains verify-only. This read-only increment does not introduce or apply a schema change, make production writes or claim enterprise load capacity.
