# ELCAMOSO — Memory Bank & Changelog

Living document for product context, recent architecture decisions, and a dated changelog.
Canonical product rules still live in `elcamoso-comprehensive-spec.md`. Update **both** when direction or architecture changes.

**Last updated:** 2026-11-09 (Sign up CTA, yearly switch, 0016 welcome, German withdrawal/cancel)

---

## Memory bank

### Product identity (do not drift)

| Item                    | Value                                                                            |
| ----------------------- | -------------------------------------------------------------------------------- |
| Consumer name           | **ELCAMOSO** (do not spell out the acronym in UI; About/docs only)               |
| Expansion               | ELectric CAr MOtion SOund                                                        |
| Tagline                 | Your EV. Your Sound. More Emotion.                                               |
| Landing supporting line | Feel the e-motion in your electrical motion.                                     |
| Mark                    | **O )))** only (no cars, lightning, exhaust, speakers, racing flags, OEM brands) |
| Wordmark                | `E L C A M O S O` (Outfit, wide tracking; Latin A for cross-browser consistency) |
| UI language             | Sound Profile, Drive Mode, Motion (never oscillator / LFO / VST in UI)           |
| Privacy                 | Motion data on-device unless user explicitly opts into cloud                     |

**Product positioning:** ELCAMOSO is both a live motion-sound experience and a silence-first creative journey recorder. Core language: **“Hear it now. Or hear it later.”** Live sound is optional; a quiet drive can become Engine, Symphony, World, Fusion, or a condensed Drive Song after arrival.

### Stack

- TanStack Start + React 19 + Vite
- Router: `@tanstack/react-router` (not `react-router-dom`)
- Tailwind v4 via `src/styles.css` `@theme`
- Web Audio API only for sound
- Settings: localStorage + versioned `sanitizeSettings`
- Cloud (if any): ELCAMOSO Cloud — never say “Supabase” in user-facing copy

### Routes

`/`, `/onboarding`, `/drive`, `/explore`, `/demo`, `/sounds`, `/symphony`, `/worlds`, `/fusion`, `/studio`, `/garage`, `/rewards` (Sound Spin; `ELCAMOSO_REWARDS_ENABLED`), `/journeys`, `/journeys/$journeyId` (Replay/Remix + separate Drive Song), `/calibrate`, `/settings`, `/story` (product story), `/about` (redirect → `/story`), `/science` (Science of ELCAMOSO composition model), `/pricing`, `/legal` (+ impressum, privacy, cookies, terms, accessibility), `/auth/account/callback` (magic link), `/auth/account/google/callback` (Google OAuth, server GET), `/upgrade/$token`, `/pair`, `/pair/$token` (Tesla↔phone QR claim), `/connect/$sessionId` (legacy join), `/share/drive/$shareId` (Drive Song share, noindex + OG), `/api/og` + `/api/og/drive-song/$shareId` (social cards), `/debug` (dev-only; includes `/debug/og` social card preview, `/debug/calibration` road-test lab, `/debug` Realism V2 A/B). Header: Drive (red) · **Sounds** (red profile picker by plan / testing unlock; Browse all · Studio · Garage) · Explore (Explore, Demo) · About (Story, Science).

### SEO / Social cards

- Central SEO: `src/lib/seo/*` — canonical always `https://www.elcamoso.com`
- Concept: lead with **Turn motion into sound** / tagline; Experience vocabulary; index marketing only. Docs: `docs/SEO.md`
- Social cards: `src/lib/og/*` via Satori + resvg-wasm. Docs: `docs/SOCIAL_CARD_SYSTEM.md`, `docs/SEO.md`
- Hero stills: `/hero/sound-profiles/{id}.png` from Cars No Branding; alts via `profileHeroImageAlt`
- **Motion Signature:** `src/lib/motion-signature/` + `MotionSignature` component — deterministic energy-derived visual fingerprint for Drive Song / Journey / future Garage & Reel
- **Silent Capture:** `driveOutputMode` + `src/lib/journey-trace/` — record motion without audio; replay/reinterpret later. Docs: `docs/SILENT_CAPTURE.md`, `docs/JOURNEY_TRACE.md`
- **Native Companion:** Capacitor 8.5.2 iOS/Android shells + `src/lib/motion-capture/` provider boundary. Native capture persists coordinate-free chunks across lock/background and imports/deduplicates into JourneyTrace. Docs: `docs/NATIVE_COMPANION.md`.
- Static fallbacks: `public/og/*.png` · fonts: `assets/fonts/Outfit-*.ttf`

### Account / auth (current)

- **Magic link** + **Google OAuth** + **Supabase email OTP** (six-digit code; `signInWithOtp` / `verifyOtp` type `email`).
- Session: HttpOnly cookie `elcamoso_account_session` (Secure in production, SameSite=Lax). Profile UX in localStorage is `{ userId, email, expiresAt }` only — no session token, no Google/Supabase tokens.
- Server-only env: `GOOGLE_*`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `ELCAMOSO_EMAIL_OTP_ENABLED`. Docs: `docs/account-google-oauth.md`, `docs/account/EMAIL_OTP_SETUP.md`, `docs/account/IDENTITY_MIGRATION_PLAN.md`.
- **Continue with Google** only when all three Google env vars are set; email OTP when Supabase URL+anon key are set.
- Production Google redirect URI is fixed: `https://www.elcamoso.com/auth/account/google/callback`.
- Tesla vehicle OAuth remains separate (`docs/dynamic-drive/tesla-oauth-env.md`).
- Cross-tab logout via BroadcastChannel + storage event. Free profiles remain usable signed-out; premium follows entitlement lease policy.

### Sound architecture (current)

- Web Audio only. Improved strategies + Dynamic Drive layered synth for virtual-transmission profiles.
- **Realism V2.2 (default for combustion):** continuous, DC-blocked worklet combustion excitation with per-cycle jitter, per-fire noise burst and rate compensation → formants/body resonance + RPM-tracking engine-order resonators + 70 ms decorrelated pipe IR; Powertrain-authored RPM/load/shift phases plus the shared Dynamic Drive transient scheduler (torque cut → thump → reengage bark; rev-match / overrun / turbo on the full tier). Worklet readiness is **per AudioContext** (`WeakSet`) - a global flag used to drop every later context to the fallback. A/B vs Current on `/debug`. See `docs/AUDIO_REALISM_V2.md`.
- **Combustion contract v1 (2026-10-11):** worklet AudioParams use finite reads (zero is valid; `firingHz=0` schedules no new fires). Architecture codes: 0 even · 1 lope · 2 flat-six · 3 cross-plane · 4 v-twin · 5 single · **6 flat-plane-v8** (`architecture-contract.ts` + `combustion-processor.js`). Race Car uses code 6. Rally Turbo 3 still uses lope code 1 as an explicit unresolved shortcut. `supportRatios`/`supportWeights` are crank-order metadata; live resonators consume them only with `VITE_COMBUSTION_PROFILE_ORDER_BANDS=1` (default off = legacy ½/1/2 × firing-order bands). Engine-sim reference: `docs/audio/engine-sim-reference/`.
- **Combustion topology pilot (opt-in):** `VITE_COMBUSTION_TOPOLOGY_PILOT` enables explicit 720° cylinder schedules + collector routing + primary delays for `american-muscle-v8` / `race-car` only (`combustion-topology.ts` → worklet message). Default off. Remaining: pressure-shaped pulses, per-collector IRs, roll-out to other combustion IDs.
- Loudness staging rule for V2: the excitation carries timbre, the combustion bus carries load loudness; cruise → full-load span target 12–16 dB. Do not compound load gains across stages.
- Road Feel V3 master gain / perceptual volume remains authoritative for cabin loudness.

- **Built-in Sound Profiles:** **47** (22 original + 25 expansion in `src/lib/sound/profiles-expansion.ts`)
- Default synthesis path: **improved** (`src/lib/sound/realism/`); original kept for A/B on `/debug`
- **UI categories** (`PROFILE_CATEGORIES`): Classic, Motorsport, Future, Nautical, Aviation, Machines, Nature, Heritage, Musical, Festive, Playful, Garage
- **Technical families** (engine, not UI chips): `physical` | `designed` | `environmental` | `musical` — see `src/lib/sound/realism/families.ts`
- Optional profile metadata: `motionModel`, `sourceMode`
- DSP primitives: `src/lib/sound/dsp/` (+ `layers-extra.ts` for expansion)
- Strategies: `strategies.ts` + `strategies-extra.ts`
- Loudness balance: `src/lib/sound/realism/loudness.ts`
- Typed acoustic specs: `src/lib/sound/profile-specs` (`getAcousticProfileSpec` / `allCatalogAcousticProfileSpecs`) — metadata only, including Prompt 02 `recipe` (cycle/VT/layers/sample/headroom/listening); `family` mirrors runtime routing, `packageFamily` records INDEX intent when mismatched (`docs/FAMILY_CLASSIFICATION_MISMATCHES.md`). Recipes unused by live audio until a later renderer flag.
- Virtual drivetrain: `PowertrainSimulator` + `settings.shiftMapPreset` (legacy/city/touring/sport); City default gated by `VITE_CITY_SHIFT_PRESET`. Shift sequence IDs on `VirtualPowertrainState.shiftEvent`.
- **Drive Audio V3 / raw mechanical (opt-in):** `VITE_DRIVE_AUDIO_V3` + `realismEngine:"v3"` for pilots `american-muscle-v8` / `flat-six-sport` only (`src/lib/sound/realism/v3`). Overlay on HybridCombustionSynth; Current/V2 unchanged when flag off. Listening **pending**.
- **Hybrid sample layer (Prompt 05):** `src/lib/sound/realism/samples` — typed recording manifests, bounded cache/loader, procedural fallback. `SOUND_ASSET_CATALOG` empty → all combustion profiles **awaiting-assets**. Acquisition brief: `docs/audio/SAMPLE_ACQUISITION_BRIEF.md`. Granular synthesis deferred.
- **Shift events (Prompt 06):** `src/lib/sound/realism/shift-events` — consumes `shiftEvent.sequenceId` once; audio-clock choreography; per-profile engagement; `shiftFeel.shiftIntensity` (0 = no clacks). Suspend/resume discards stale events. Listening pending.
- **Catalog tuning (Prompt 07):** `src/lib/sound/realism/catalog-tuning` — 57 distinct overlays; wired into `acousticEngineForProfile` + `profileExperienceConfig`. Acceptance: `docs/audio/RAW_MECHANICAL_AUDIO_ACCEPTANCE.md`. Matrix: `docs/audio/profile-upgrade-matrix-prompt-07.md`. Listening/device **unverified**; samples still awaiting.
- **Gain staging (Prompt 08):** `src/lib/sound/gain-staging` — coherent path, −1 dBFS sample peak protect, default UI volume 35%, optional +6 dB boost, advanced Body/Mechanical Character. Docs: `docs/audio/GAIN_STAGING.md`. Cabin checklist unverified.
- **Drive Cockpit (Prompt 09):** `src/components/drive/DriveCockpit.tsx` — branded active-Drive UI; `cockpit-model` / `cockpit-profile-switch`; powertrain `warmStartAtSpeed` on profile change; sequential engine crossfade; favourites + volume share Settings state. Sound / Shift pickers use Radix `Select` (rounded monochrome list, Drive+ badge for locked) — never native OS `<select>` highlights.
- **Drive Shift Persona (2026-10-17):** Thematic tach ladder + Shift moods for continuous / playful profiles (`src/lib/drive/drive-shift-persona.ts`, `docs/DRIVE_SHIFT_PERSONA.md`). VT cars keep gears + Classic/City/Touring/Sport; Rocket / Time Machine / Santa / boats / jets get stage names + funny mood cycles (`driveMoodByProfile`).
- **Sounds Listen selection:** Row / Preview / Use Sound call `select()` which updates `settings.profileId` and, when already live, `listenProfile` so the sticky Listen bar and engine match the tapped profile.
- Profile experience config + upgrade matrix (worktree; often untracked until committed): `src/lib/sound/profile-experience-config.ts`, `docs/audio/profile-upgrade-matrix.md`
- Evidence tracking / listening honesty: `docs/audio/ARTIFACTS_AND_TRACKING.md`, `docs/audio/LISTENING_AND_ASSET_STATUS.md` — **0** listening-verified; Muscle pilot **0/9** approved slots
- Subjective review notes: `docs/SOUND_PROFILE_REVIEW.md`
- Noise / environments / fidelity: `docs/SOUND_NOISE_AND_FIDELITY.md`
- Environments: `src/lib/sound/environments.ts` (`textureScale`; **Showroom** mutes beds/hiss)

### Powertrain / Dynamic Drive calibration

- Powertrain Calibration V2: demand bands, dual speed filters, kickdown queue — `docs/POWERTRAIN_CALIBRATION_V2.md`
- **Road Feel V3 (Tesla cabin):** earlier light/normal shift maps for mainstream combustion; phase-aware shift load in Dynamic Drive synth; perceptual volume + coherent master gain staging; Tesla Road Test HUD (`?roadTest=1` or Drive debug diagnostics)
- Regen calibration tables: `npx tsx scripts/generate-powertrain-calibration-v2.ts`
- **Legacy gearbox (`computeDriveState`)** derives physical rpm/km·h slopes from the personality (`personalityLegacyTransmission`) and samples the simulator's `scheduleUpshiftRpmForDemand` table, so non-simulator sessions shift at road speeds (GT V8 1→2 ≈ 30 km/h relaxed, ≈ 62 km/h flat out). Legacy `gearRatios` on personalities were removed; `src/lib/drive/legacy-gearbox.test.ts` guards it.
- **Gate:** `virtual_transmission` is a FREE entitlement (simulator + core shift transients on live drives). `dynamic_drive` (rev-match, overrun, turbo, shift-feel tuning) stays Drive+ / trial / Demo - `dynamicDriveExtrasActive`, `SessionConfig.virtualTransmission`, `SoundEngine.setAdvancedTransientsEnabled`.
- Road-test calibration lab: `/debug/calibration` — capture/replay traces without GPS routes — `docs/ROAD_TEST_CALIBRATION.md`, `src/lib/calibration/`

### Session / audition pitfalls (fixed)

- `getTuning()` always returns a **new object**. Never put its result (or other fresh object identities) in a `useEffect` dependency array that calls `syncConfig` → `emit`.
- `DriveSession.syncConfig` must **fingerprint** config content and skip `emit` when unchanged.
- `useAudition` gates sync on a **serialized config key**, not object identity of `tuning` / `mix` / `snippets`.

### Landing page (`/`) conventions

- **Breakpoints:** Stacked centered hero on phone + tablet (&lt; `lg` / 1024px). Two-column hero only at **`lg+`** to avoid wordmark / **Start Drive** overlap on iPad.
- Hero: brand block stacks **O )))** mark → **ELCAMOSO** → **Electric Car Motion Sound** (flex word row, width locked to wordmark — no Safari `text-justify`). Mark + **MOSO** letters share phased hero animation (`useHeroWavePhase`: intro → hold → idle `wave-radiate` matching header mark).
- **Read About:** under **Hear it** on phone/tablet; at **`lg+`** aligns with expansion row beside **Electric Car Motion Sound** (**About** in red `#e53935`).
- CTA column (`lg+`): tagline + supporting line + **Start Drive** + **Hear it**; no duplicate bottom tagline block.
- Below fold: curated sound previews + **Plans** (`LandingPlansSection`: monthly/yearly toggle, early-adopter strikethrough pricing, red billing notice when checkout disabled) + privacy blurb (no duplicate legal links — footer only).
- `/story`: founder story (About menu → Story), **Motion becomes sound.** visual + Tesla cabin clips, field-capture clips in `public/about/` (user-controlled `<video>`, no autoplay). `/about` redirects here.

### Header nav (`BrandNav`)

- **Breakpoints:** Inline primary nav + full logo lockup at **`lg+` only**. Tablet uses mark + hamburger sheet (same as phone) — prevents link overlap at ~768–1023px.
- **Pricing** → `/pricing`; **Drive** and **About** accent red (`#e53935`).
- i18n keys: `nav.pricing`, `nav.about`, `nav.drive`, etc.

### Pricing (`/pricing`)

- Monthly / yearly toggle; **14% early adopter** discount (list prices struck through in red; charged amounts in `plan-display.ts`).
- When `MONETIZATION_ENABLED` is off, billing-disabled copy in red says purchases are not open yet (no future date). Checkout itself is `isBillingAvailable()` = flag + Stripe config, not a calendar date. Primary secondary CTA **Open Drive** → `/drive` with footer spacing preserved.

### Mini player / headroom

- Sticky MiniPlayer shows while session is live (hidden on `/`).
- Compact **Headroom** meter is always visible; full loudness copy remains in Audition.
- Mobile: wave-inspired hamburger (`WaveMenuIcon`) opens a right sheet until **`lg`**; inline nav at **`lg+`**.
- Files: `src/components/MiniPlayer.tsx`, `src/components/HeadroomMeter.tsx`, `src/components/BrandNav.tsx`, `src/components/WaveMenuIcon.tsx`

### Branding assets

- Favicon / PWA icons: `public/icon.svg` (O ))) mark) → `favicon.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`
- User-facing cloud name: **ELCAMOSO Cloud** (not third-party brand names)

### Session / Drive (phone path)

- GPS: prefer `coords.speed`; if null, derive m/s from lat/lon deltas (`src/lib/drive/gps-speed.ts`) then fuse via `src/lib/motion/sensor-fusion.ts`.
- Phone relay: `/drive` Connect phone → QR `/pair/{token}` → WebSocket `motion` → `DriveSession.ingestPhoneRelayMotion()`. Free includes `phone_sensor`. Docs: `docs/PHONE_PAIRING.md`.
- **Drive Symphony V1:** `src/lib/symphony/` — Drive Energy, fixed-BPM clock, quantized stems; profiles `symphony-cinematic-rock`, `symphony-motion-orchestra`, `symphony-neon-run`. Docs: `docs/DRIVE_SYMPHONY.md`.
- **Fusion V1:** `src/lib/fusion/` — Machine + Music mixer, harmonic resonance; presets Road Anthem / Mechanical Symphony / Midnight Boost / Future Pulse. Docs: `docs/FUSION_AUDIO.md`.
- **Worlds V1:** `src/lib/worlds/` — Space Drive, Cyber City, Storm Run reactive soundscapes. Docs: `docs/WORLDS_ENGINE.md`.
- **`/worlds` (2026-11-08):** Same page shape as Symphony. Hero headline "Enter another world." Car stills fade in `SymphonyHeroBackdrop` (`listWorldPageHeroIds`, music sounds first, then the place worlds). Reduced motion keeps the first still. Experience cards: Space Drive, Cyber City, Storm Run, Ocean, then Retro Arcade, Synthwave Drive, Deep Bass Pulse, Heartbeat, Bollywood Rickshaw, Dracula Carriage, Road Anthem, Mechanical Symphony, Midnight Boost, Future Pulse. Arcade is omitted there because it is the same profile as Retro Arcade. Symphony packs stay on `/symphony`.
- **Public catalog (2026-11-08):** 71 profiles. Newer than the 47-profile note below: Cinematic Rock keeps its own still and a `cinrock` arrangement (105 BPM, lead continues at idle, separate from Motion Orchestra + Rock). Bollywood Rickshaw is a 104 BPM hook over Traby's two-stroke, with Dracula's music/engine level split. Classic Vespa (`classic-vespa`) is a separate single-cylinder two-stroke: one pulse per revolution (`rpm / 60`), idle 1,900 rpm, 5,600 rpm power peak, 7,800 rpm ceiling, four approximate gears. Docs: `docs/sound-profiles/classic-vespa.md`, `docs/sound-profiles/bollywood-rickshaw.md`. Phone and headphone listening for Vespa is not done.
- **Two-stroke worklet (2026-11-08):** `combustion-processor.js` reconstructs RPM as `firingHz × 60 / cylinders` only when the topology sets `stroke: "two-stroke"`. Missing stroke keeps the historical four-stroke formula, so other engines are unchanged. Worklet query `?v=2026-11-08a`. Shell cache `elcamoso-shell-v84`.
- **Journey Composer V1:** `src/lib/journey/` — Drive DNA, condensed Drive Song, local journeys + privacy-first share. Docs: `docs/JOURNEY_COMPOSER.md`.
- Dynamic Drive: `PowertrainSimulator` + `DynamicDriveSynth` when `settings.dynamicDrive` and profile support it. See `docs/DYNAMIC_DRIVE_ARCHITECTURE.md`.
- Wake lock: requested for **all** live Drive (not only Cockpit); re-acquired on visibility resume / pageshow / wake `release`.
- Visibility: Drive uses ~2.8 s hide grace before audio suspend (notification shade); pagehide still suspends immediately.
- Tesla / in-car browser: field checklist `docs/TESLA_BROWSER_SMOKE_TEST.md`. Phone pairing always on `/drive` (Free). Cockpit `?cockpit=1` still enables safety / upgrade layout extras.

### Key files

| Area                         | Path                                                                                                                   |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Spec                         | `elcamoso-comprehensive-spec.md`                                                                                       |
| Profiles                     | `src/lib/sound/profiles.ts`, `profiles-expansion.ts`                                                                   |
| Acoustic specs               | `src/lib/sound/profile-specs/` (`getAcousticProfileSpec`), `docs/FAMILY_CLASSIFICATION_MISMATCHES.md`                  |
| Upgrade matrix / listening   | `docs/audio/profile-upgrade-matrix.md`, `LISTENING_AND_ASSET_STATUS.md`, `ARTIFACTS_AND_TRACKING.md`                   |
| Drive Cockpit V2 plan        | `docs/DRIVE_COCKPIT_V2_PLAN.md`, `docs/DRIVE_COCKPIT_V2_PROGRESS.md`, `cursor-prompts/ELCAMOSO_DRIVE_AUDIO_UPGRADE.md` |
| Audio comparison lab         | `src/lib/sound/lab/`, `/debug/audio-lab`, `npm run audio:lab`, `docs/audio/AUDIO_LAB.md`                               |
| Muscle V8 pilot              | `docs/AMERICAN_V8_HYBRID_PILOT.md`, `src/lib/sound/realism/v2/american-v8-pilot-manifest.ts`                           |
| Realism                      | `src/lib/sound/realism/*`                                                                                              |
| Realism V2                   | `src/lib/sound/realism/v2/`, `docs/AUDIO_REALISM_V2.md`                                                                |
| Calibration lab              | `src/lib/calibration/`, `docs/ROAD_TEST_CALIBRATION.md`                                                                |
| Powertrain V2 notes          | `docs/POWERTRAIN_CALIBRATION_V2.md`                                                                                    |
| Account / Google OAuth       | `src/lib/account/*`, `docs/account-google-oauth.md`                                                                    |
| Session                      | `src/lib/drive/session.ts`                                                                                             |
| GPS speed                    | `src/lib/drive/gps-speed.ts`                                                                                           |
| Sensor fusion                | `src/lib/motion/sensor-fusion.ts`                                                                                      |
| Dynamic Drive architecture   | `docs/DYNAMIC_DRIVE_ARCHITECTURE.md`                                                                                   |
| Sound character + engagement | `docs/SOUND_CHARACTER_SPEC.md`                                                                                         |
| Audio sample requirements    | `docs/audio-asset-requirements.md`                                                                                     |
| Audition hook                | `src/lib/drive/useAudition.ts`                                                                                         |
| Landing                      | `src/routes/index.tsx`, `src/components/LandingHero.tsx`, `LandingPlansSection.tsx`                                    |
| Pricing                      | `src/routes/pricing.tsx`, `src/lib/billing/plan-display.ts`                                                            |
| Story / About                | `src/routes/story.tsx`, `/about` → `/story`, `public/about/field-capture-*.mp4`                                        |
| Header nav groups            | `src/components/BrandNav.tsx` (Explore / Sounds / About dropdowns + mobile accordion)                                  |
| Sounds UI                    | `src/routes/sounds.tsx`                                                                                                |
| Legal operator               | `src/lib/legal/operator.ts`                                                                                            |
| Tesla smoke test             | `docs/TESLA_BROWSER_SMOKE_TEST.md`                                                                                     |
| Agent notes                  | `AGENTS.md`                                                                                                            |

### Open / known follow-ups

- Subjective tuning pass done for Dragon / Thunder Beast / Formula Electric / Superbike / Neon — see `docs/SOUND_PROFILE_REVIEW.md`
- Second pass done for Retro Arcade / Construction Monster / Flat-Six / Tank / American Muscle V8
- Third pass done for Synthwave / Turbo Inline-6 / Horse Gallop / Jet Ski / GT V8
- Fourth pass done for Maglev / High-Speed Train / Snowmobile / Electric Hypercar / Rain Drive
- Fifth pass done for Submarine (manual sonar) / Ocean / Deep Bass / Zen / Big Twin + Arcade phone polish
- **Noise / Showroom pass:** `textureScale` on environments; Showroom = no texture hiss; global voice.noise + wind cuts; Horse Gallop transverse gait rewrite — `docs/SOUND_NOISE_AND_FIDELITY.md`
- Sticky chrome fix: BrandNav + Sounds/Studio listen bars; Cabin EQ presets (Phone speakers / Cabin / Headphones)
- Demo Drive: PRND + pedals; guided tour; `useDemoDrive` syncs profile; `DemoSoundPicker` for full catalog
- Find a sound on `/sounds` (local matcher + optional `findSoundFn`)
- Card / row select on `/sounds` updates `profileId` + sticky Listen; Preview / Listen call `listenProfile` (in-place switch when already playing)
- Title-fidelity pass: Playful (laugh/fart/kazoo) + Neon Drive + Construction Monster
- Phone Drive harden: GPS `coords.speed` null → lat/lon delta fallback; wake lock for all live Drive; visibility hide grace; Tesla browser smoke checklist in `docs/TESLA_BROWSER_SMOKE_TEST.md`
- Playwright e2e: `e2e/` + `playwright.config.ts`; scripts `npm run test:e2e` / `test:e2e:ui` (chromium + mobile-chrome)
- Mid-play Sound Profile switch: `listenProfile` reuses the live engine (no AudioContext rebuild); awaited `stopSoft`; safer Media Session / meter / `setProfile`
- **Premium UX refactor (P0–P3):** `MotionEnergy` + Drive instrument / safety mode; mobile bottom nav; Home storytelling + hold-to-accel; Sounds mood IA; Studio Basic/Advanced; Garage/Settings/Onboarding simplified
- **Durable account store:** Google + magic-link sessions are still in-memory on the server until Postgres-backed account storage ships
- **Realism V2:** sample-assisted combustion bank ready in schema; ship licensed/self-recorded WAVs when available
- **Road-test loop:** collect Tesla traces via `/debug/calibration`, tune powertrain/audio offline against fixtures

---

## Changelog

### 2026-12-28 — P2 native readiness candidate

- Use the existing iOS custom bridge in the scene delegate, require exact trusted HTTPS server origin for native builds, request native OS backup exclusions and document concrete 30-minute car/phone acceptance tests. Capacitor copy and TypeScript tests passed; native OS compilation and actual hardware remain unverified. See `docs/P2_NATIVE_ACCEPTANCE.md`.

### 2026-12-28 — P2 phone relay resilience

- Retry failed realtime config, wait for both lobby subscriptions, use a distinct stronger 12-hex realtime manual fallback, bounded grant and retry cleanup, honest offline messaging. Dedicated legacy transport and sound unchanged. See `docs/P2_RELAY_RESILIENCE.md`.

### 2026-12-28 — P2 Garage backup privacy

- Retire misleading temporary Cloud Garage sync and unsafe whole-settings transfer; explicit local portable backup, legacy import cannot replace identity, consent, vehicle link or device loudness. No production migration or audio changes. See `docs/P2_GARAGE_BACKUP_PRIVACY.md`.

### 2026-12-28 — P2 range validation and receipt-window scalability candidate

- Reproduced Quick Start slow local sample with 200/no-range and measured ~0.94s after click with correct 206 byte ranges; same existing M4A, no audio change and no production network claim.
- Exact receipt-date raw listings avoid exhausting the capped report on unrelated same-month files. Bounded waves and explicit listing coverage make partial charts honest and preserve nearby dates; legacy raw/daily data stays read-only.
- Documented future transactional v3 ledger/metrics design requiring separately approved migration/backfill. See `docs/P2_RANGE_AND_REPORT_SCALING.md`.


### 2026-12-28 — P2 offline preparation candidate

- Replace blocking full recorded-bank installation with immediate worker activation and explicit parked download in Settings → Driving. Preserve unchanged allowlisted v91 audio; purge older app caches without touching unrelated data.
- Build a bounded hashed-client manifest and publish a complete versioned anonymous core only after all assets and documents are verified. No personalized SSR, signed/token/API/range/private or HTML-fallback asset caching.
- Actual built mobile-size browser verified no eager bank downloads, cancel/retry, complete 103 recorded files, offline direct Drive/Discover hydration and real parked audition engine state. See `docs/P2_OFFLINE_PREPARATION.md`; no hardware/production claims or sound changes.


### 2026-12-27 — P2 performance and packaged-server candidate

- Local production-bundle Chromium cold/warm baseline identified duplicate hero downloads: reduced-motion landing transferred three images (422 KB) versus one (126 KB) after the change; same original artwork/format fallback and animation.
- Fixed eager OG font-shaping initialization in the packaged server. Lazy renderer, traced WASM modules, same bundled fonts for checkout-free deployments. New strict isolated-package smoke verifies guest public pages and real 1200×630 OG PNG.
- Documented first-sound timing and substantial full audio-bank installation cost; offline readiness and deeper bundle investigation remain next P2 work. See `docs/P2_PERFORMANCE_BASELINE.md`.


### 2026-12-27 — P2 playback intelligence candidate

- Retire redundant browser upload to the unread process-local telemetry log; old clients' compatibility sink discards incoming payloads. Runtime crash diagnostics, explicit feedback, share codes and server billing events retain existing behavior.
- Observe advancing browser audio context time for opted-in live Drive and parked audition, excluding known admin/simulated/silent/replay/A/B sessions. Add separate starts, duration checkpoints and completed short segments to Admin without mixing historical cockpit counts.
- No audio graph parameter or protected sound changes; only a read-only clock accessor. See `docs/P2_PLAYBACK_METRICS.md` for measurement limitations.


### 2026-12-27 — P2 Usage Insights delivery candidate

- Replace clear-before-send localStorage queue with bounded transactional IndexedDB outbox and immutable acknowledged retries.
- Validate event-specific labels and aggregate bounds; remove raw error text/private URL paths from this pipeline. Known admin/demo cockpit/drive-end events marked test.
- Require private Blob create-only storage, durable shared write budget and exact identity/content on retry. Historical data remains read-only. See `docs/P2_ANALYTICS_DELIVERY.md`; no new migration, audio or cockpit layout changes. Production storage/configuration and separate cloud telemetry remain verification work.


### 2026-12-27 — P1 bounded parked catalog previews (candidate)

- Locked profile listening uses an ephemeral session lease (maximum 20 seconds), not the persisted Drive pick. Stop, navigation, hidden tab and any new session revoke the lease, including pending audio startup. Header preview and Find suggestions respect the same limits; advanced A/B and quick jump use Drive-entitled sounds only. No sound DSP or assets changed.

### 2026-12-27 — P1 device-local cabin setups (candidate)

- Three initially empty saved cabin setups in Sound settings; explicit save/replace/apply/remove, bounded master volume and EQ only, no profile/boost/cloud/location storage. Parked idle-state and native capture guard checked at click, full device reset clears slots. EN/DE/RO controls; no sound assets or cockpit changes.

### 2026-12-27 — Approved P0/P1 production release guard

- Combined release retains the tested feature changes and makes production build migration verification read-only. Pending or mismatched journal entries block deployment; no implicit production DDL, even with an inherited build opt-in. No new migrations.

### 2026-12-27 — P0 Admin reporting integrity follow-up (candidate, not production)

- Non-destructive admin telemetry reads, correct UTC DAU/WAU calendar windows, late event merge, explicit partial/unavailable and historical reconciliation states. Separate access audit remains; admin users GET never runs migrations. No telemetry deletion/backfill or real billing/account/DB operation.
- Device IDs stay server-side; report has source/read timestamp, scope and honest labels; Stripe account-level counts and EUR-only captured charges display mode and caps. See ADMIN_REPORTING_INTEGRITY.md. This is a safety gate before live promotion, not a complete business intelligence system.


### 2026-12-27 — P1 navigation and discovery (candidate, not production)

- Four primary destinations replace overlapping Sounds and Explore shortcuts outside Drive. Discover keeps /sounds, links to experience families and Studio, and prioritizes search, curated collections and direct favorite/preview actions. More keeps secondary routes, existing footer/legal/account links remain.
- Device-local listening history stores at most 12 profile IDs after a running audition or audible Drive; excludes silent capture and passive selection, includes clear-history and full reset. Garage uses actual history, not guessed current selection, favorites or custom creation dates. Admin-only and unknown IDs are filtered; recommended profiles require current drive access.
- Preserve all sound assets/engine code, existing Drive cockpit and resizing, pricing, permissions and access. Discover/Garage hide complex content at driving safety speed. Saved cabin setups remain a follow-up before P2. Browser validation also uncovered existing guest premium preview fallback (GT V8 selection is clamped to Racing V10 by EntitlementEnforcer); retain access gates and resolve bounded parked preview separately before P2.

### 2026-12-27 — P1 Quick Start (candidate, not production)

- First Start Drive and legacy `/onboarding` lead to the same parked Quick Start: Tesla browser, other EV via phone Bluetooth, or immediate short engine sample without GPS. Returning drivers keep the existing cockpit, selected profile (including landing Start during promotions), display preferences and Start behavior; existing help button and GPS error expose setup again.
- Optional one-shot location accuracy and phone-motion checks clearly distinguish permission denied, unavailable, weak fix, and timeout. No coordinates or raw motion are retained. Car audio routing is user-confirmed, not inferred from Bluetooth or browser playback; no check requests permission until clicked.
- Bounded existing engine demo sample plays locally, stops on exit/hidden/start, and never starts a Drive session or records/rewards a journey. Real Start requires parked acknowledgement and retains intense-sound/native capture confirmation; failed preflight never automatically enables simulated motion. The global Demo route stays disabled.
- Added EN/DE/RO copy, shared collapsible GPS help, synthetic browser checks on desktop/mobile and a release workflow for stacked roadmap PRs. Physical Tesla, iOS Safari and other EV Bluetooth remain manual acceptance gates.

### 2026-12-27 — P0 release gate follow-up (candidate, not production)

- First full CI run surfaced six obsolete browser assertions on each viewport (landing copy/Start button, exact legal link, disabled Demo redirect, Drive start accessible name, World list versus hero gradient). Updated the assertions to verify the current intentional behavior rather than removing coverage or re-enabling Demo.
- The unchanged Retro Arcade baseline failed the existing sample-peak ceiling at -0.806 dBFS. Retained the original musical mix and ceiling, adding only 0.5 dB post-oversampling headroom for Retro Arcade. Other profiles are unity; existing protected sound banks and synthesis stay untouched. Original peak, loudness, low-frequency and audible-idle checks remain mandatory.
- Release checks must rerun at the updated commit; no production promotion without approval and the P0 release prerequisites.

### 2026-12-26 — Product maturity roadmap and P0 foundation (candidate, not production)

- Owner approved the ordered security/reliability → Quick Start/navigation → performance/native → differentiation roadmap.
- P0 changes verify release migrations transactionally against the authoritative Drizzle ledger, require quality and browser smoke checks, preserve current sound signatures, and document production acceptance/rollback.
- Optional AI starts local and requires explicit per-use consent, bounded/validated inputs and durable provider budget. Existing motion remains local; no uploaded raw GPS or route.
- Signed session validation is authoritative across instances, logout invalidates the current session, deletion invalidates the account's sessions. Safe Smiles rewards no longer depend on hard driving; previously earned balances remain intact. Private responses are not stored for offline use, and newly published audio must meet provenance/access review.
- No production deployment or real account/payment/vehicle validation performed for the candidate. Existing aircraft fine-tuning remains withdrawn and Coffee Machine separately awaits an accessible reference. See `P0_RELEASE_GATE.md` and the traceability matrix before promotion.


### 2026-12-18 (GPS setup help)

- Added a collapsed GPS help guide beside the Drive retry button, with Safari and Chrome location steps in English, German, and Romanian.

### 2026-12-18 (Drive display size)

- Added device-local Drive display presets from 1× to 2×. They enlarge main Drive
  controls and readouts, with responsive caps for smaller viewports and no
  change to the Tesla browser's own zoom. The 1× and 1.2× presets keep the
  existing layout. Upper presets reflow only in a narrow or short window.
  The setting is locked during a drive.

### 2026-12-18 (Interface iconography)

- Replaced platform emoji and icon-like glyphs with consistent monochrome
  outlines in Smiles cards, sound controls, feedback, and seasonal UI. Share
  images retain the O))) marks and use plain type for scores and fuel copy.
- The post-drive Smiles summary now places its close control within the card
  header, with a large tap target and Escape dismissal preserved.

### 2026-12-18 (Coyote V8 crank)

- Suppressed the remaining high starter whine heard on Start Drive. Preserve the
  mechanical crank, then crossfade into the unfiltered ignition and idle. Santa
  V8 bells are unchanged.
- American Muscle V8 and Santa V8 now blend a quiet band of actual idle
  texture into steady cruising and gently vary the existing crank-aligned
  load layers. Accelerating, braking or shifting fades the cruise layer out.

### 2026-12-17 (Santa V8 rolling bells)

- Santa V8's recorded bells now roll in lightly varied clusters above 5 km/h,
  start very quietly, and grow gently with speed. The original bright jingle
  is still the phrase lead. Wind-like shakes at idle and near-idle are rare;
  stronger vehicle motion can cue a natural shake without a scheduled burst.
  The V8 and separate Santa Christmas Sleigh are unchanged.

### 2026-12-17 (Catalog startup)

- Removed the shared two-tone app chime from the start of all sound profiles.
  Coyote-powered profiles keep their own crank and ignition, with the two
  synthetic starter tones reduced. Intentional layers, including Santa V8's
  recorded Christmas bells and Police Patrol's siren, remain in place.

### 2026-12-17 (Snowmobile sound tuning)

- Retuned the procedural Snowmobile loop bank: more low-mid twin exhaust body, less
  narrow cruise buzz, clearer loaded intake texture, less track hiss, and a softer
  clutch grab. CVT control, fallback selection, profile ID, and bank layout stay unchanged.
- Bumped the offline shell cache for the regenerated bank.
- Follow-up: held back the high-rpm/load layers at launch, opened them with speed
  under acceleration, and used a lighter, subtly varying note at steady cruise.
- Replaced the pitched clutch chirp with short, damped contacts; softened the launch
  rpm sag and reduced belt whine in the fallback. No discrete shift was added.

### 2026-11-09 (PR #17 owner feedback: Sign up, yearly switch, German withdrawal)

- Banner signed-out CTA is **Sign up** (DE Registrieren, RO Înregistrare) and opens the account dialog. When the signed-out 15 min/day Midnight Dark Rave allowance expires, Sign up is primary and Sign in is secondary (EN/DE/RO).
- Black Friday congratulations modal is once per **account** (`users.bf_welcome_seen_at`, migration `0016_bf_welcome_seen`); localStorage `elcamoso.bfWelcome.v1:<accountId>` is a cache only.
- Monthly Drive+ / Drive the Music can switch to yearly of the same package via Stripe `subscriptions.update` + `proration_behavior: create_prorations`. A switch between 9 Nov 2026 00:00 and 27 Nov 2026 23:59 Berlin is a Founders Pack purchase (458-seat cap). **Switch to yearly** on settings and pricing. Display price remains €33.60/year.
- Checkout: required unticked immediate-start consent; Stripe session metadata `immediateStartConsent=1`. Legal: `/legal/withdrawal`, `/legal/cancel`, footer “Cancel contract · Verträge hier kündigen” (§ 312k), Terms §7 / §11 (German law, CISG excluded). `revokeFoundersPackPurchase` exists for a 14-day withdrawal; automated Stripe refund → revoke is not wired (support/email).
- Catalog: police-patrol, wild-west-carriage, romanian-85-carriage stay paid and pickable.

### 2026-11-09 (Black Friday: Start Drive opens Midnight Dark Rave)

- Landing/home **Start Drive** opens **Midnight Dark Rave** (`fusion-midnight-boost`, menu `genre:darkrave`) during the Black Friday window; after 27 Nov 2026 23:59 Berlin it falls back to Racing V10. Hero layout unchanged.
- Signed-out: 15 min/day Berlin of Midnight Dark Rave, tracked in `localStorage` (`elcamoso.midnightDarkRaveGuest.v1`, keyed by Berlin date). Time-up prompt asks to sign in / sign up. Does not use a new DB table.
- Signed-in: Midnight Dark Rave is unlimited until the window ends and **does not count** against the 30 min/day Drive the Music special. Other Drive the Music sounds stay at 30 min/day.
- Banner teaser: “Limited availability until 27th of November.” Signed-out CTA is **Log In** (existing sign-in dialog); signed-in CTA stays **See the sounds**. Terms link unchanged.
- Terms §7b, FAQ free-access / Founders, Rewards §2, Sounds hint, and the live Black Friday news item updated to the same rules. Historical 7 Days Drive Special news left as published.
- **Founders Pack redesign:** buying yearly Drive+ or yearly Drive the Music (existing Stripe yearly prices, display €33.60/year) until 27 Nov 2026 23:59 Berlin makes you a Founder. No separate `STRIPE_PRICE_FOUNDERS_PACK` product. Grant: paid package + Drive Unlimited 4 months from purchase (then fallback to that package) + 4 forever sounds (picker, confirm, stored in `founder_sound_picks` / migration `0015_founder_sound_picks`). Globally free catalog sounds cannot be picked. Picks stay after cancel; a removed or later-free sound frees a replacement slot.
- **Existing Founders** (verified sign-in on/before 9 Nov 2026 23:59 Berlin) unchanged: Racing V10, American Muscle V8, GT V8 forever + Drive Unlimited until 27.05.2027.
- After sign-in during the BF window: congratulations modal once per account (`elcamoso.bfWelcome.v1:<accountId>`), Start Drive → Midnight Dark Rave, Founders Pack → `/pricing#founders`, terms link. Reminds limited availability until 27 November and that keeping access requires the Founders Pack. EN/DE/RO.

### 2026-11-09 (Black Friday Special + Founders Pack purchase perk)

- Replaced the ended 7 Days Drive Special with **Black Friday Special** (9 Nov 2026 00:00 → exclusive end 28 Nov 2026 00:00 Berlin, purple `#a855f7`). Signed-in drivers get Drive the Music for **30 minutes per Berlin day**; logged-out users do not. Drive+ is not included. Paying users and Founders who already own the music are not capped. Server-side cap keyed by account id (heartbeat + Berlin day), same pattern as the guest trial. Out-of-minutes modal points to `/pricing#drive-music`. Guest trial (7 min/day, logged-out) is unchanged and no longer shares the special's end date. Purple banner is a short teaser (no minutes / package details) with links to `/sounds` and `/legal/terms#black-friday-special`.
- The existing Black Friday **4-month Drive the Music checkout trial** (`src/lib/billing/black-friday.ts`) is unchanged and does not double-count with the daily special.
- **Founders Pack:** existing seats claimed before `FOUNDER_PAID_UNLIMITED_CUTOVER` (2026-11-09T13:00:00+01:00) keep Drive Unlimited until 27.05.2027. New free seat claims do not get that perk. Buying the Founders Pack grants Drive Unlimited (`DRIVE_COMPLETE`) for 4 months from the purchase date. There is no Stripe product/price yet — `STRIPE_PRICE_FOUNDERS_PACK` is a placeholder; checkout stays disconnected until the owner creates the Price. No euro amount is invented in code.
- Copy (EN/DE/RO): purple banner, Sounds hint, Founders banner/claim/pricing/FAQ. Dated historical news posts left as published. New news item for the Black Friday Special.
- DB: `drive_special_usage` (migration `0014_drive_special_usage.sql`). Applied on production build when `DATABASE_URL` is set.
- **Purchases-closed flash:** `/pricing` and the home `home-purchases-note` treated a missing billing-public-config query as monetization off, so SSR showed “Purchases … are not open yet.” while production purchases are open. The note now waits until config has loaded and `monetizationEnabled === false`. Same for the sound-share “not available for purchase yet” line. `sounds.tsx` has no such notice.

### 2026-11-09 (Post-launch locked-sound and pricing copy)

- Locked Drive+ copy is a normal upsell (`Drive+ sound.` / Get Drive+ or Get Drive the Music), not “Available from 09.11.”
- Pricing / home plans / sound-share callout no longer promise purchases “open on 9.11.2026”. When monetization is off they say purchases are not open yet; checkout still follows `isBillingAvailable()`.
- `/pricing` SEO description matches the live free set. `docs/entitlements/ENTITLEMENTS.md` free set aligned with `profile-access-config.ts` (Muscle V8, Racing V10, Dracula Carriage, Latino Fiesta).
- News archive and date-gated 7 Days Drive Special strings left as published history.

### 2026-11-08 (Worlds hero, music placement, Classic Vespa)

- **`/worlds`:** Rebuilt in the Symphony page format. Fading car hero, motion diagram, then the world cards and the music sounds listed above. SEO title is "Enter Another World".
- **Symphony list:** Those music profiles are no longer mixed into the Symphony experience cards. The public genre picker still hides profile-only genres `cinrock` and `bwood`.
- **Cinematic Rock:** Dedicated muscle-car still. Signature arrangement stays locked at 105 BPM so it does not collapse into the shared Rock genre. Idle and braking keep the lead melody and a clean chord; the band joins when the car moves.
- **Bollywood Rickshaw:** New musical profile. Synthesized flute, plucked answer and dholak are placeholders until recorded stems exist.
- **Classic Vespa:** New Heritage Drive+ profile and `classic-vespa` drivetrain personality. Gear ratios are approximations (primary 22/67, 3.50-10 wheel), not a verified PX 125 Euro 3 tooth chart. No lift pops. Hero still is the black scooter.
- Verified here: catalog, topology fire-count, cruise-hold and stop-to-idle tests. Ear tuning on a phone speaker and headphones is still open.
- Docs: this entry, `docs/sound-profiles/classic-vespa.md`, `docs/sound-profiles/bollywood-rickshaw.md`.

### 2026-10-12 (Sounds Listen + Drive Sound picker polish)

- **`/sounds`:** Selecting a profile (row, Preview, Use Sound) updates sticky Listen and switches live audio via `listenProfile` when already playing — no longer stuck on the previous profile.
- **Drive Cockpit:** Replaced native Sound / Shift `<select>` with Radix Select; list matches monochrome cockpit (rounded panel, inverted focus, Drive+ for locked). Shared `Select` viewport no longer clips to one row.
- Docs: this memory bank entry; engine-sim / Cockpit V2 notes unchanged.

### 2026-10-11 (Drive Cockpit V2 Prompt 14 — integration / release pack)

- Integration fixes: free-trio cannot be bypassed by Symphony/World/Fusion `access:"free"`; Drive gating uses experience entitlements; mid-drive `fade_to_free` immediate; live-hold profile grants merged.
- Release checklist + parked device test script; readiness table; coordinated auth/billing flag activation; no auto-deploy.
- Verified here: typecheck, production build, focused regressions; catalog 57/57. Listening / Tesla-moving / live email / live discounts **not** claimed.
- Docs: `docs/DRIVE_COCKPIT_V2_RELEASE_CHECKLIST.md`, `docs/device/DRIVE_COCKPIT_V2_DEVICE_TEST_SCRIPT.md`.

### 2026-10-11 (Drive Cockpit V2 Prompt 13 — Stripe reward discounts)

- Fulfil Sound Spin one-payment discounts via existing Checkout / subscription APIs; pinned Stripe API `2026-08-26.dahlia`.
- Cases: new monthly Checkout coupon attach; active monthly next-invoice apply with preview + non-stacking.
- Durable `reserved → applied → consumed` (paid invoice webhook only); no live coupon creation; feature off until configured.
- Docs: `docs/rewards/STRIPE_DISCOUNT_FULFILMENT.md`. Migration `0005_reward_discount_fulfilment.sql`.

### 2026-10-11 (Drive Cockpit V2 Prompt 12 — Sound Spin rewards)

- Monthly Sound Spin behind `ELCAMOSO_REWARDS_ENABLED` (default off) + campaign `enabled: false` until config complete.
- Server-authoritative claims: crypto weighted selection, UTC calendar month uniqueness, durable fulfilment + idempotent grant ids.
- Free vs paid pools; reward types (48h sound, 7d pack, cockpit theme, one-payment discount reservation, weekend library).
- UI: `/rewards` wheel outside Drive; decorative segments; actual odds/terms; Garage link when flag on.
- Migration `0004_reward_claims.sql`. Docs: `docs/rewards/SOUND_SPIN.md`.

### 2026-10-11 (Drive Cockpit V2 Prompt 11 — free / premium entitlements)

- Permanent free trio: `american-muscle-v8`, `flat-six-sport`, `cyber-pulse` (`profile-access-config.ts`).
- Authoritative `access-resolver` for catalog, favourites, playback, assets, UI; UTC precedence + past-due grace.
- Grants store + additive migration `0003_entitlement_grants`; grandfathered purchases preserved when free set changes.
- Offline lease (72h) with mid-drive `fade_to_free`; account switch invalidates prior-user cache.
- Docs: `docs/entitlements/ENTITLEMENTS.md`. No new prices/plans.

### 2026-10-11 (Engine-sim contract + topology pilot)

- Worklet finite AudioParam reads: zero firingHz schedules no new fires; intensity/load/sharpness zero keep defined timbre (not `||` defaults). Diagnostic: `scripts/diagnose-combustion-worklet-controls.mjs`.
- Architecture contract v1: codes 0–6; flat-plane V8 = 6; single = 5; Race Car remapped. Rally Turbo 3 lope shortcut documented as unresolved.
- Profile order bands gated by `VITE_COMBUSTION_PROFILE_ORDER_BANDS` (default off).
- Topology pilot gated by `VITE_COMBUSTION_TOPOLOGY_PILOT` (default off): Muscle V8 cross-plane bank schedule vs Race Car flat-plane alternating collectors; primary-length delays in worklet. Reference: `docs/audio/engine-sim-reference/`.

### 2026-10-11 (Drive Cockpit V2 Prompt 10 — email OTP)

- Additive Supabase email OTP (`signInWithOtp` / `verifyOtp` type `email`); Google + magic-link preserved.
- Server-side send/verify + rate limits; ELCAMOSO HttpOnly cookie after verified email; no client-trusted user ids.
- `shouldCreateUser: true` (first-time signup allowed); template requires `{{ .Token }}`; setup guide without secrets.
- Identity mapping plan: verified email → existing `userId` / Stripe; no auto-merge of production identities.
- Cross-tab logout sync; redirect allowlist; in-car code entry while email is read on phone.

### 2026-10-11 (Drive Cockpit V2 Prompt 09 — Drive Cockpit UI)

- Replaced cluttered active-Drive layout with premium `DriveCockpit` using design tokens + real `ElcamosoLogo`.
- Stale/unavailable speed shows em dash (not misleading zero); gearless regimes instead of fake six-speed gears; simulated RPM/gear captions.
- Fast sound switching via shared `settings.profileId`; latest-wins; entitlement gating; favourites remain when access expires.
- Powertrain warm-start preserves road speed across profile changes; engine sequential crossfade ~540 ms with restore on failure.
- Integration/unit tests + Playwright cockpit layout smoke (390×844 / 1280×800).

### 2026-10-11 (Drive Cockpit V2 Prompt 08 — gain staging)

- Audited and fixed double profileGain / compressor-as-limiter issues; documented coherent path in `GAIN_STAGING.md`.
- Peak protect at −1 dBFS sample (WaveShaper); MasterBus program compressor gentled; user volume perceptual + optional +6 dB boost.
- New-device master volume default 35%; merge import no longer overwrites device volume/boost; advanced Body/Mechanical Character in Settings.
- Overload telemetry on engine meters for lab/debug only. Listening/device checklist unverified.

### 2026-10-11 (Drive Cockpit V2 Prompt 07 — full-catalog tuning)

- Enumerated live catalog: **47** core / **57** public IDs. Typed Prompt 07 overlays for every ID (`catalog-tuning/by-profile.ts`); family defaults + individual audible rationales.
- Wired `applyAcousticCatalogTuning` into `acousticEngineForProfile` (9 combustion) and `applyExperienceCatalogTuning` into `profileExperienceConfig` (57).
- All-profile finite/lifecycle unit tests; acceptance doc + complete matrix; listening rubric humans-only (0 scored). Hybrid assets still awaiting; device unverified. **Not** claiming authenticity for all sounds.

### 2026-10-11 (Drive Cockpit V2 Prompt 06 — mechanical shift events)

- Synchronized shift choreography on the audio clock from Prompt 03 `shiftEvent.sequenceId` (exactly-once; stale discard after suspend).
- Per-profile engagement: muscle-heavy / sports-precise / restrained / none (gearless silence).
- `shiftFeel.shiftIntensity` separate from master volume; Settings control; zero mutes mechanical only.
- Fixtures: `npm run audio:prompt-06`. Listening **pending**. Simulated audio — no actuation claims.

### 2026-10-11 (Drive Cockpit V2 Prompt 05 — hybrid sample layer)

- Typed hybrid recording manifest + per-profile acquisition requests for 9 combustion Sound Profile IDs.
- Bounded decoded-buffer cache, stale-safe loader, bounded RPM stretch helpers, optional equal-power blend.
- Engine loads samples for the active personality only; empty catalog → procedural_only with restored procedural gain.
- Docs: `SAMPLE_ACQUISITION_BRIEF.md`, `GRANULAR_SYNTHESIS_DECISION.md` (granular **not** added).
- **Approved assets: 0** — profiles marked awaiting-assets; listening/sample realism not claimed.

### 2026-10-11 (Drive Cockpit V2 Prompt 04 — raw mechanical combustion)

- Opt-in Drive Audio V3 behind `VITE_DRIVE_AUDIO_V3` / `ELCAMOSO_DRIVE_AUDIO_V3` (default off).
- Pilots: `american-muscle-v8` + `flat-six-sport` with distinct presets; reusable pulse primitives for later IDs.
- Hybrid overlay: rumble HP, mild WaveShaper + post-LP, low-order body, load-dependent intake/exhaust balance; worklet seed for repeatable cycle texture.
- Quality tier high/low-cost; V2 fallback when flag off or build fails. Loudness-matched fixtures via `npm run audio:prompt-04`.
- **Listening-verified: no** — automated tests do not prove authentic engine sound.

### 2026-10-11 (Drive Cockpit V2 Prompt 03 — shared virtual drivetrain)

- Authoritative `VirtualPowertrainState`: operating regime (steady/unloading/shifting/recovering), unique `shiftEvent.sequenceId`, speed freshness/source, estimated load proxy.
- City / Touring / Sport artistic shift-map presets (`shift-presets.ts`); six-speed City = up `[15,28,43,58,75]` / down `[10,21,35,49,65]` km/h; other gear counts adapted.
- Settings `shiftMapPreset` + UI selector; City is the **default** only when `VITE_CITY_SHIFT_PRESET` / `ELCAMOSO_CITY_SHIFT_PRESET` is on (otherwise legacy Road Feel).
- Gearless helper for continuous profiles; GPS hold/decay does not invent acceleration. Fixture: `artifacts/prompt-03-fixture.json`.
- Tests: `shift-presets.test.ts` + full `src/lib/powertrain` (182 pass). Typecheck pass.

### 2026-10-11 (Drive Cockpit V2 Prompt 02 — acoustic recipes)

- Extended `AcousticProfileSpec` with additive `recipe` (renderer kind, capabilities, cycle geometry, layer recipes, VT thresholds, sample-bank metadata, headroom, listening).
- New `family-defaults.ts` + `recipe-build.ts`; distinct validated recipes for all **57** catalog IDs via `allCatalogAcousticProfileSpecs()`.
- Gearless / continuous profiles explicitly disable combustion shift accents; comedy/EV VT profiles do not inherit pops/clacks.
- Validation clamps units/bounds; listening stays under `recipe.listening` only. **No audible path change** (metadata preparation for later flags).
- Matrix/PROGRESS/PLAN updated with exact code locations. Tests: `getAcousticProfileSpec.test.ts` (13 pass).

### 2026-10-11 (Drive Cockpit V2 Prompt 01 — audio comparison lab)

- Production-engine lab under `src/lib/sound/lab/`: deterministic fixtures, metrics (peak/RMS/DC/centroid/bands, approximate loudness), capture metadata, pending per-ID baseline reports.
- UI: `/debug/audio-lab` (DEV; deployed requires `ELCAMOSO_AUDIO_LAB_SECRET` or billing admin secret). Not in BrandNav.
- CLI: `npm run audio:lab` → `artifacts/audio-lab/`. Docs: `docs/audio/AUDIO_LAB.md`.
- Normal Drive playback unchanged. Listening-verified still **0/57**. Full multi-profile WAV matrix pending CLI run in this environment.

### 2026-10-11 (Drive Cockpit V2 Prompt 00 — audit only)

- Saved pack to `cursor-prompts/ELCAMOSO_DRIVE_AUDIO_UPGRADE.md`.
- Created `docs/DRIVE_COCKPIT_V2_PLAN.md` and `docs/DRIVE_COCKPIT_V2_PROGRESS.md` (architecture map, flag ownership, rollback, Prompt 00–07 order).
- Extended `docs/audio/profile-upgrade-matrix.md` with Prompt 00 catalog facts (47 core / 57 total / 9 V2 combustion / family mismatches).
- **No runtime or audible changes.** Listening-verified remains 0/57.

### 2026-10-10 (Header nav groups: Explore / Sounds / About)

- About content moved to `/story`; `/about` redirects. Science sits under the About menu.
- Demo under Explore; Studio and Garage under Sounds. Desktop Radix dropdowns + mobile hamburger accordion; selecting a leaf closes the menu/sheet.
- Bottom chrome unchanged (Drive · Explore · Studio · Garage). i18n `nav.story`; SEO indexes `/story`.

### 2026-10-10 (Google OAuth redirect URI Console fix)

- Production sign-in failed with Google `Error 400: redirect_uri_mismatch` while the app correctly sent `redirect_uri=https://www.elcamoso.com/auth/account/google/callback`.
- Root cause: that exact URI was missing from the Google Cloud OAuth **Web application** client’s Authorized redirect URIs (env and callback route were already correct).
- Console now registers www production + localhost callbacks (and www / non-www / localhost JS origins). Live flow reaches Google’s account picker. Docs: `docs/account-google-oauth.md` troubleshooting section.

### 2026-10-10 (American Muscle V8 pilot review)

- Review packet: `docs/audio/AMERICAN_MUSCLE_V8_PILOT_REVIEW.md` + research inventory JSON. Profile `american-muscle-v8` kept; sample bank still **0** approved slots. TikTok-labeled `V8_source-*.wav` extracts inventoried with SHA-256 / levels only — **not** registered (no license, no RPM, weak steady-loop autocorrelation).
- Sample coverage diagnostics: `reportAmericanV8SampleCoverage` → `uncoveredOperatingRegions` on HybridCombustion diagnostics (all nine when empty).
- Procedural Muscle acoustic design tweaks (lope / formants / overrun) marked as design choices, not vehicle match.
- Comparison script: `scripts/render-muscle-pilot-comparisons.mjs` → local `artifacts/audio-comparisons/american-muscle-v8-pilot-2026-10-10/`. Gates: implemented yes · technically verified via render · reference-compared **no** · listening approved **no**.

### 2026-10-10 (Motorcycle city shift map)

- `motorcycle-inline-4` light-demand factor 0.82 → 0.2 so 1→2 under cruise demand is ~40–55 km/h (was ~110–125). WOT map unchanged (~208 km/h). Offline 16.5 s replay now produces gear changes; guarded by `road-feel-v3` tests. Fresh comparison: motorcycle V2 fires 2 upshifts + 2 downshifts + thumps (`artifacts/audio-comparisons/2026-10-10/`).
- `scripts/render-audio-comparisons.mjs` partial passes (`AUDIO_COMPARE_PROFILES` / `VARIANTS`) now merge into existing `analysis.json` instead of wiping sibling profiles.

### 2026-10-10 (Engine realism fix plan P1–P6)

- **P1 Legacy gearbox:** `computeDriveState` now uses physically scaled rpm/km·h slopes and the simulator's demand-based upshift table instead of hand-typed ratios that only shifted far above road speeds. GT / Race box constants in `profiles.ts` rescaled; audio regression goldens regenerated.
- **P2 Gate:** FREE gains `virtual_transmission` (simulator + core shift transients on live drives). Rev-match, overrun, turbo and shift-feel tuning remain `dynamic_drive` (Drive+ / trial / Demo). Settings "Gear-shift feel" gate moved to `advanced_controls`; Dynamic Drive upsell copy rewritten.
- **P3 V2 transients:** `HybridCombustionSynth` runs the Dynamic Drive transient scheduler and variant pools; four persistent voices (shift / thump / pop / turbo) with scheduled envelopes; reengage bark; legacy choreography when no powertrain state; core vs full tier.
- **P4 De-synth:** worklet V2.2 - per-cycle timing / amplitude jitter at all RPM, per-fire band-limited burst, body wander, rate compensation; sine / triangle support oscillators replaced by excitation-fed engine-order resonators (½, 1, 2 × firing order).
- **P5 Space:** 70 ms exhaust-pipe / cabin impulse with decorrelated L/R (feature-detected convolver); cruise L/R correlation 0.31–0.83.
- **Worklet bug:** readiness was a global flag, so every AudioContext after the first (Stop → Play, offline renders) silently fell back to the AM-brown excitation. Now per-context.
- **P6 Listening pass (technical only):** `artifacts/audio-comparisons/2026-10-10/` - 22 renders, 0 clipped samples, all combustion V2 renders on the real worklet, cruise → hard contrast calibrated from 18.5–25 dB down to 11.8–14.7 dB, shift peak lift +4.6 to +8.8 dB. Human headphone / vehicle listening **still not performed**; 0 profiles `listening verified`. `offline-comparison.ts` gained shift-lift and stereo-correlation metrics; render script accepts `AUDIO_COMPARE_OUT` / `AUDIO_COMPARE_PROFILES` / `AUDIO_COMPARE_VARIANTS`.
- Also: `__root.tsx` ErrorComponent accepts `unknown` errors (router upgrade typing).

### 2026-10-10 (Audio workstreams 1–10 realization follow-up)

- Documented git tracking vs remote-canonical for audio evidence: `docs/audio/ARTIFACTS_AND_TRACKING.md` (matrix, validation, pilot manifest, `profile-experience-config`, `profile-specs`, `artifacts/` are worktree-local until committed).
- Honest delivery fork recorded in `docs/audio/LISTENING_AND_ASSET_STATUS.md`: Muscle pilot **0/9** approved slots (no invented licenses/WAVs); headphone + Tesla listening checklist **not performed**; **0** profiles promoted to `listening verified`.
- Cross-links updated on matrix evidence boundary, driving-experience validation, and American V8 pilot handbook. Master gain unchanged.

### 2026-10-10 (Science of ELCAMOSO page)

- Added public `/science` page explaining the motion-to-music composition model (V, A/D, C → M/R/L), Symphony Experiences overview, Journey Edit framing, and privacy posture. Linked from primary nav; SEO indexable.

### 2026-10-10 (Typed AcousticProfileSpec + family mismatch documentation)

- Added `src/lib/sound/profile-specs` with `getAcousticProfileSpec(id)` for all 47 core Sound Profiles: family (+ packageFamily), layers, control mappings, RPM/load/regime descriptors, DSP parameters, event gates/cooldowns, loudness/headroom limits, optional sample-bank hooks, acceptance metadata. Specs validate with safe fallbacks and do not wire into motion/synth routing.
- Documented runtime vs package family mismatches for `neon-drive`, `dragon`, and `thunder-beast` in `docs/FAMILY_CLASSIFICATION_MISMATCHES.md`. Runtime `designed` assignments preserved because realignment would change motion envelopes (not metadata-only). Specs expose `packageFamily` separately.
- Integrates existing `profile-experience-config` and catalog fields; does not delete or retune them.
- Updated product spec §4.1 / §6.2 and sound-profiles INDEX accordingly.

### 2026-09-26 (Combustion excitation body correction)

- Replaced sub-millisecond fixed combustion decay with sample-rate-aware overlapping pressure tails.
- DC-blocked the procedural pressure waveform to remove the pitched click/bee character.
- Restored subordinate low engine-order weight and darkened the non-worklet fallback while retaining authoritative Powertrain RPM/load/shift phases.

### 2026-09-18 (Standard sound, speed, and in-car UI recovery)

- Replaced shared drivetrain aliases for Racing V10, Race Car, and Rally Car with dedicated high-rev V10, flat-plane track V8, and rally turbo inline-three personalities. Each now owns its gear count, ratios, redline, shift timing, transients, and Realism V2 acoustic architecture.
- Raised Flat-Six Sport to its researched 9000 RPM archetype and documented manufacturer-grounded calibration sources in `docs/SOUND_CHARACTER_SPEC.md`.
- Fixed live speed handling for in-car browsers that expose a permanently zero `coords.speed`: accurate coordinate deltas can now override demonstrably stale zero values while genuine stationary readings remain zero.
- Reduced home hero density, moved `Turn motion into sound.` into the Experiences section, enlarged header touch targets, reordered the About story, and replaced the Worlds placeholder gradient with a functional preview-only energy indicator.
- Added regression coverage for profile isolation, gear behavior, stale-zero GPS, home copy placement, About section order, Worlds placeholders, and header touch sizing.

### 2026-09-18 (Release hardening and traceability)

- Relay credentials are bound to display/phone/telemetry roles; duplicate or unauthenticated peers
  close before attachment and cannot relay messages. Actor throttling covers rotating pairing codes.
- Typecheck and lint are clean. Full Vitest gate: 692 passed, 6 skipped. SEO and production build
  gates pass locally.
- Packaging is capability-based and additive: legacy Free grants remain, while the Free creative
  loop and Drive+ full capabilities have explicit entitlement IDs and selection gates.
- Studio preset sharing now uses a versioned, bounded, allowlisted UTF-8 payload. Invalid links fail
  closed and Symphony instruments always retain a viable arrangement.
- Added a Web Audio lifecycle harness with node/source counts and fixed World layer disposal.
- Added enforceable per-stem Symphony manifests. Current development synthesis is blocked from
  production until approved original, commissioned, or licensed stems are supplied.
- Added `docs/REQUIREMENTS_TRACEABILITY.md` with implementation, automated, manual, and external
  mappings. Live deployment remains blocked by Vercel login/project linkage; the existing public
  deployment is stale and relay DNS is absent.
- Start Drive is again a semantic navigation link with synchronous audio priming. Browser tests
  now wait for an explicit client hydration marker before interacting, and the Demo engine-category
  switch passes on desktop as well as mobile.

### 2026-09-18 (Live or later product positioning)

- Homepage message now states: **“Hear your drive live, or turn the journey into sound when you arrive.”**
- Added a live-versus-Silent-Capture explanation and clarified full Journey Replay versus condensed Drive Song.
- About story now positions ELCAMOSO for EV enthusiasts, quiet-cabin drivers, commuters, road-trippers, music lovers, and creators, including the Munich-to-Garmisch journey scenario.
- Removed the em dash character from application and native-shell source text; use ordinary punctuation instead.

### 2026-09-18 (Native Companion foundation)

- Added Capacitor 8.5.2 core/CLI/iOS/Android projects without replacing TanStack Start or changing the Vercel build.
- Central `MotionCaptureProvider` boundary: web foreground best-effort vs native background-capable capture; no scattered platform checks.
- iOS Core Location automotive background capture with explicit Always permission, visible indicator, location-only background mode, chunked app-private storage, and interrupted-journey recovery.
- Android location foreground service with Android 12+ visible-start compliance, Android 14+ service-type permission, persistent **“ELCAMOSO is capturing this drive”** notification, Stop action, chunked storage, and recovery.
- Drive consent/quality/status UX, idempotent native JourneyTrace import, exact “Journey recovered.” feedback, and native privacy/deduplication tests.
- Setup, store considerations, limitations, and physical-device matrices documented in `docs/NATIVE_COMPANION.md` plus platform guides.

### 2026-09-18 (Journey Replay & Remix — Hear This Drive)

- `/journeys/$journeyId` now presents real-time **REPLAY DRIVE** separately from the condensed **DRIVE SONG** product.
- Premium Journey Player: Motion Signature playhead, speed / virtual gear / RPM, seek/restart/stop, optional parked position, Engine / Symphony / World / Fusion switching.
- Engine choices rerun their own PowertrainSimulator from immutable JourneyTrace motion; no cross-profile gear/RPM reuse.
- **REMIX DRIVE** persists `JourneyInterpretationV1` with a deterministic seed and never creates a second Journey.
- Silent Capture can feed the existing Journey Composer directly; the Drive Song summary retains the JourneyTrace id.
- Stable seed now reaches Symphony, World, and Fusion audio construction. Dev **A/B SAME DRIVE** advances both personalities at the same trace index.
- Regression coverage: engine RPM/gear divergence, deterministic seek/restart/peek, same-seed Symphony arrangement, and audio graph cleanup diagnostics.

### 2026-09-17 (Silent Capture & Journey Trace V1)

- Drive modes: LIVE SOUND / SILENT CAPTURE / LIVE + CAPTURE (`driveOutputMode`).
- `JourneyTraceV1` + adaptive sampler + IndexedDB `JourneyRepository`; no lat/lon.
- Silent Capture skips SoundEngine; post-drive “YOUR DRIVE IS READY” + Motion Signature.
- `JourneyReplaySource` for reinterpretation (Engine powertrain re-sim against raw motion).
- Docs: `docs/SILENT_CAPTURE.md`, `docs/JOURNEY_TRACE.md`.

### 2026-09-17 (Social card / Open Graph visual system)

- Central `src/lib/og/*` templates (brand, engine, symphony, world, fusion, drive-song, journey, pricing).
- Dynamic PNG via Satori + resvg-wasm: `/api/og`, `/api/og/drive-song/$shareId`; static fallbacks in `public/og/`.
- Privacy: `PublicDriveShareMetadata` only; Outfit fonts in `assets/fonts/`; DEV preview `/debug/og`.
- Docs: `docs/SOCIAL_CARD_SYSTEM.md`. SEO `og:image` resolves to absolute dynamic URLs with static fallback.
- **Motion Signature** (`src/lib/motion-signature/`): deterministic ribbon fingerprint from seed + energy samples; Drive Song card hero visual; reusable UI component.

### 2026-09-17 (Professional SEO platform)

- Central `src/lib/seo/` — metadata builder, route index policy, JSON-LD, OG images, sitemap.
- `public/robots.txt` + `/sitemap.xml`; preview `noindex`; apex→www in `vercel.json`.
- Docs: `docs/SEO.md`. Script: `npm run seo:check`.

### 2026-09-17 (Production readiness gate — relay + assets + safety)

- Prod probe: `www.elcamoso.com/api/drive-relay/ws` → **404** (Vercel cannot host long-lived WS).
- `DriveRelayTransport` + `VITE_DRIVE_RELAY_PUBLIC_ORIGIN`; dedicated `services/drive-relay` + remote session proxy.
- Symphony `pack-loader` (lazy/preload/progress/cache); “Music couldn't load.” UI; Studio/Explore driving gate.
- Docs: `PRODUCTION_RELEASE_CHECKLIST.md`, `DRIVE_RELAY_DEPLOYMENT.md`, `BROWSER_SUPPORT_MATRIX.md`, `PRODUCTION_ROAD_TEST.md`.

### 2026-09-17 (Studio 2.0 — Sound / Symphony / Fusion)

- Studio modes Sound · Symphony · Fusion; six arrangement dials; instrument focus; demo traces + A/B.
- Experience Presets saved to Garage; describe→params (no telemetry). Dev `/debug/symphony-assets`.
- Docs: `docs/STUDIO_SYMPHONY.md`, `docs/MUSIC_ASSET_GOVERNANCE.md`.

### 2026-09-17 (Journey Composer — Drive DNA + Drive Song)

- Privacy-first `JourneySummary` (no GPS/route) in IndexedDB; post-drive “YOUR DRIVE HAS A SOUND.”
- Drive DNA (Energy / Flow / Rhythm / Variation / Regen) + JourneyComposer (~2–3 min WAV via OfflineAudioContext).
- Routes: `/journeys`, `/journeys/$journeyId`, `/share/drive/$shareId`. Flags `DRIVE_SONG_ENABLED` / `DRIVE_REEL_ENABLED` default on.
- Docs: `docs/JOURNEY_COMPOSER.md`, `docs/DRIVE_DNA.md`, `docs/DRIVE_SHARING_PRIVACY.md`.

### 2026-09-17 (Fusion + Worlds Experience Engine V1)

- Fusion: `FusionSynth` + perceptual Machine/Music mixer + optional Harmonic Resonance; four presets; Garage-saved blends.
- Worlds: reactive World State Engine for Space Drive, Cyber City, Storm Run (procedural layers; soft thunder cooldown).
- Neon Run Symphony pack (128 BPM) for Fusion Midnight Boost / Future Pulse.
- Flags `FUSION_ENABLED` / `WORLDS_ENGINE_ENABLED` default on. Docs: `docs/FUSION_AUDIO.md`, `docs/WORLDS_ENGINE.md`.

### 2026-09-17 (Drive Symphony Engine V1)

- Musical pipeline: Drive Energy → semantic events → quantized arrangement → stem mixer → master bus.
- Packs: Cinematic Rock (112 BPM), Motion Orchestra (96 BPM); procedural placeholder stems.
- Wired via `SymphonySynth` in `SoundEngine` (single AudioContext). `/symphony` Listen demo + `/debug/symphony`.
- Docs: `docs/DRIVE_SYMPHONY.md`, `docs/SYMPHONY_AUDIO_ASSETS.md`. Flag `SYMPHONY_ENABLED` default on.

### 2026-09-17 (Motion Experiences platform foundation)

- Product taxonomy: Experience = Engine / Symphony / World / Fusion (`src/lib/experiences/`).
- Nav: Drive · Explore · Studio · Garage; `/sounds` preserved.
- Routes: `/explore`, `/symphony`, `/worlds`, `/fusion`; landing repositioned to “Turn motion into sound.”
- Drive parked picker; Garage tabs Sounds / Experiences / Songs / Journeys.
- Flags: `SYMPHONY_ENABLED`, `FUSION_ENABLED`, `DRIVE_SONG_ENABLED`, `DRIVE_REEL_ENABLED` (default off).
- Docs: `docs/MOTION_EXPERIENCES_ARCHITECTURE.md`.

### 2026-09-17 (Tesla ↔ phone QR pairing — Free)

- Free includes `phone_sensor` for basic Tesla↔phone QR pairing (Drive+ still gates premium audio/profiles).
- `/drive` always shows **Phone sensor / Connect phone** (no `?cockpit=1` / Drive+ gate).
- Short-lived single-use claim tokens → `/pair/{token}`; manual `/pair` code entry; existing drive-relay WebSocket reused.
- Docs: `docs/PHONE_PAIRING.md`.

### 2026-09-17 (Combustion Realism V2.1)

- Continuous worklet combustion (architecture/sharpness/load); body resonances; load→timbre tilt.
- Shift audio follows Powertrain `shiftPhase` + `shiftLoadMultiplier` (not noise swooshes).
- Realism V2 default for eligible combustion profiles; Current Engine remains A/B on `/debug`.
- Sample dual-player crossfade ready when buffers injected; docs `docs/AUDIO_REALISM_V2.md`.

### 2026-09-17 (Tesla Road Feel V3 — shift frequency, audibility, cabin gain)

- Recalibrated light/normal shift maps so Flat-Six / Turbo I6 1→2 is ~26–30 km/h (was ~43–52).
- Shift audibility: synth uses controller `shiftLoadMultiplier` / phases; deeper duck + reengage thump (no fake swoosh).
- Gain staging: perceptual volume curve, higher MasterBus (0.90), load floor ~0.82, removed source-like 0.55 soft-start cut; profile loudness on all backends.
- Developer Tesla Road Test HUD + expanded powertrain runtime diagnostics (gear / phase / demand / backend).
- Deterministic road-feel scenarios + tests; audio regression snapshots **not** auto-updated (still green).

### 2026-09-17 (Google account OAuth + HttpOnly sessions)

- Google Authorization Code flow with **PKCE**, **state**, **nonce**, and ID token validation (issuer / audience / exp / nonce).
- Code exchange on server route `GET /auth/account/google/callback` only; `GOOGLE_CLIENT_SECRET` never leaves server env.
- Account session cookie `elcamoso_account_session`: HttpOnly, Secure in production, SameSite=Lax; no Google tokens or session secrets in localStorage.
- Header account UI: user icon + sign-in dialog; **Continue with Google** only when Google env is fully configured.
- Startup validation for partial/misconfigured `GOOGLE_*`; production redirect URI must be `https://www.elcamoso.com/auth/account/google/callback`.
- Docs: `docs/account-google-oauth.md`. Tests: `src/lib/account/google-oauth.test.ts`.
- `.gitignore`: explicit `.env` / `.env.*` (keep `.env.example`).

### 2026-09-17 (Realism V2 + powertrain calibration + road-test lab)

- **Audio Realism V2:** hybrid combustion synth + AudioWorklet excitation; Current vs V2 A/B on `/debug` — `docs/AUDIO_REALISM_V2.md`.
- **Powertrain Calibration V2:** dual speed filters, demand bands, kickdown queue, personality tables — `docs/POWERTRAIN_CALIBRATION_V2.md`.
- Versioned calibration traces (`elcamoso.calibration.trace` v1): motion + powertrain time-series without GPS routes; JSON export/import.
- Deterministic scenario library + replay/metrics/compare; sanitized Vitest fixtures under `src/lib/calibration/fixtures/`.
- Dev route `/debug/calibration`: lab playback (Current vs Realism V2, Dynamic vs Legacy, scrub/rate), Tesla road-test recording mode, local subjective notes.
- Docs: `docs/ROAD_TEST_CALIBRATION.md`.
- Brand mark polish: **O )))** wave geometry / animation on header and landing.

### 2026-08-30 (Responsive hero, nav, and wordmark expansion)

- **Wordmark expansion:** Replaced Safari-broken `text-justify: inter-character` with flex `space-between` word spans; width synced to **ELCAMOSO** lockup; clamped gaps for iPhone/iPad.
- **Tablet / iPad:** Hero two-column layout deferred to **`lg` (1024px)** — stacked layout below that prevents **Start Drive** overlapping wordmark and **Read About** colliding with expansion text.
- **Header:** Full logo + inline nav also at **`lg+`**; tablet shows mark + hamburger to fix nav link overlap.
- **Read About (mobile):** CTA stack places link under **Hear it** (not floating in brand column).
- **About:** Tesla cabin clips under **Motion becomes sound.** (`public/about/tesla-motion-*.mp4`).

### 2026-08-30 (Landing, About, pricing UX)

- **Hero:** Supporting line → _Feel the e-motion in your electrical motion._; phased mark/MOSO animation aligned with header idle pulse; **Read About** link row-aligned with **Electric Car Motion Sound** (**About** in red).
- **Home:** Removed duplicate bottom tagline + **Start Drive** block; removed redundant legal links under privacy section; **Plans** section with monthly/yearly toggle, early-adopter strikethrough (Free ~~€1.14~~ → €0; Drive+ 14% off), red “Special offer for early adopters” + red billing-disabled notice.
- **About (`/about`):** Founder story (EV + petrol rental contrast, field recording); **Motion becomes sound.** section moved from home; two field clips (`public/about/field-capture-1.mp4`, `field-capture-2.mp4`).
- **Pricing (`/pricing`):** Same plan toggle/discount math; red billing notice; **Open Drive** CTA with consistent footer offset.
- **Nav:** **Pricing** in header; **Drive** + **About** accent red.
- **Demo fix:** `EntitlementEnforcer` no longer resets preview profile on Demo/Sounds; `SessionBridge` + `DemoSoundPicker` sync regression in `e2e/demo.spec.ts`.

### 2026-08-23 (Sound character + engagement spec)

- Added `docs/SOUND_CHARACTER_SPEC.md` — driving-scenario matrix, per-profile character specs, 30-min engagement ratings, variation architecture.
- Added `docs/audio-asset-requirements.md` — recorded asset gaps (no samples shipped); procedural fallbacks documented; filename conventions per personality.

### 2026-08-29 (Monetization audit — read-only)

- Added `docs/monetization-audit.md`: FREE vs DRIVE+ model, current-state audit (no Stripe/accounts/entitlements today), recommended ACCOUNT → Billing → Entitlements → Gates → Drive architecture, phased plan, security rules. **No production code changes.**

### 2026-08-29 (Sound character engagement review)

- Rewrote `docs/SOUND_CHARACTER_SPEC.md`: 15-scenario matrix, all 47 profiles, 8 personalities, 30-min engagement tiers.
- Updated `docs/audio-asset-requirements.md`: bike/twin/tractor personalities implemented; procedural fallbacks documented.
- Confirmed: no WAV assets shipped; variation from deterministic powertrain + contextual transients + synthetic load (continuous).

### 2026-08-29 (Dynamic Drive product polish)

- Tesla pairing: "Link your phone" / "Start link"; probe + latency UI dev-only.
- Cockpit instrument: profile + gear + rev only; no "Motion matched" / "Good" chrome.
- Phone after link: one quiet line or attention message — no GPS/Motion/Calibration grid.
- Phone remote: product labels (Motion character, Shift feel) — no "Dynamic Drive" jargon.
- Settings Drive debug hint softened for progressive disclosure.

### 2026-08-29 (Dynamic Drive final architecture cleanup)

- Canonical onboarding guide rewritten: `docs/DYNAMIC_DRIVE_ARCHITECTURE.md` (Phone → Session → Sensors → Fusion → Powertrain → Audio → Tesla cockpit).
- Unified `MotionFallbackTier` — single definition in `src/lib/motion/types.ts`.
- Extracted demo physics: `src/lib/drive/demo-physics.ts` (+ tests); `DemoControls` moved there; session re-exports.
- Technical debt audit documented in architecture guide (WebSockets, timers, audio dispose, React boundaries).
- Updated: `sensor-fusion.md`, `motion-pipeline.md`, `motion-resilience.md`, `dynamic-drive-audit.md` header.

### 2026-08-23 (Sound engagement P0/P1/P2)

- **P0:** Added drivetrain personalities `motorcycle-inline-4`, `v-twin-cruiser`, `single-cylinder-ag`; mapped **Motorcycle Superbike**, **Big Twin**, **Wiesn Tractor**; per-personality transient variant pools in `transient-scheduler.ts` (`resolveVariantPools`).
- **P1 (procedural):** Expanded american-v8 overrun (3 variants), turbo-i6 flutter/wastegate (3 each) — sample filenames in `docs/audio-asset-requirements.md`; no WAV files added.
- **P2:** `computeSyntheticLoad()` + `MotionFrame.syntheticLoad` in improved motion path so continuous profiles differ at cruise vs WOT at the same speed.
- Docs: `SOUND_CHARACTER_SPEC.md`, `drivetrain-personalities.md`; tests: personalities (8), transient pools, `motion.test.ts`.

### 2026-08-23 (Dynamic Drive product polish)

- Drive instrument: gear-first; rev only in cockpit; status only when link needs attention; removed "Dynamic Drive" / "Drive Signal" chrome.
- Phone link collapses to "Linked to your car" after pairing; sensor grid hidden when healthy.
- Tesla pairing panel collapses to "Phone linked"; latency/pipeline metrics behind Drive debug mode.
- Settings Advanced: "Motion-matched sound" replaces synth jargon; phone remote uses product language.

### 2026-08-23 (Dynamic Drive architecture cleanup)

- Shipped architecture guide: `docs/DYNAMIC_DRIVE_ARCHITECTURE.md` (Phone → Session → Sensors → Fusion → Powertrain → Audio → Tesla cockpit).
- Removed deprecated `src/lib/drive/fusion.ts`; fusion lives in `src/lib/motion/sensor-fusion.ts`.
- Trimmed `useDriveSession` to lifecycle only; settings sync stays in `SessionBridge`.
- Relay client validates inbound messages with `parseRelayMessage`; `DynamicDriveSynth.dispose()` disconnects audio nodes.
- Removed unused session fields (`gpsSpeed`, `accY`, `imuAt`); updated spec, audit header, smoke test, and memory bank.

### 2026-08-22 (premium product UX refactor)

- **P0:** `motion-energy.ts` on session snapshot; Drive instrument UI (profile-aware secondary readout, product status, safety mode &gt;5 km/h); mark `direction`; hide nav/MiniPlayer in safety mode; mobile bottom nav (Drive/Sounds/Studio/Garage); Demo demoted to menu.
- **P1:** Home hero hierarchy (no acronym); Feel the motion (real demo session); curated four; how-it-works + privacy + final CTA; Sounds moods/sections/detail sheet; Advanced accordion for A/B/packs/audition.
- **P2:** Studio “Make it yours” Basic sliders + Advanced; Garage Favorites/Recent/My Sounds; Settings Sound/Driving/Sensors/Privacy/About; onboarding 3 screens.
- **P3:** Branded empty/error copy; e2e + Tesla checklist updates; docs.

### 2026-08-21 (Tesla mid-play sound switch crash)

- Field report: `/sounds` showed “This page didn’t load” when switching Sound Profiles while audio was already playing (reproduced 3× in Tesla browser).
- Root cause: Preview / Listen called `startAudition` → `begin` → non-awaited `stopSoft`, stacking a new `AudioContext` on a still-closing one; profile rebuild also raced the rAF tick.
- Fix: `DriveSession.listenProfile` switches in place when a session is live; `stopSoft` awaits engine close before `begin`; `SoundEngine.setProfile` guards swap + catches build failures; Media Session / meter hardened for incomplete in-car stubs.
- Regression: `engine-profile-switch.test.ts`; Tesla checklist rows for mid-play switch.

### 2026-08-21 (Playwright e2e)

- Added `@playwright/test` with `playwright.config.ts` (reuses local Vite on `localhost:5173`, Chromium + Pixel 7).
- Specs: landing, route smoke (16 paths), legal, demo, sounds/settings/drive, cookies, desktop + mobile nav.
- Helpers seed ready settings + cookie consent; soft-assert Demo/Drive when headless Web Audio is blocked.

### 2026-08-21 (landing hero alignment)

- Brand column: mark centered above **ELCAMOSO**; **Electric Car Motion Sound** under the wordmark; mark size +15% (`10.76rem` / `13.46rem`).
- Desktop: **Start Drive** shares the wordmark vertical band.

### 2026-08-21 (phone Drive harden)

- `resolveGpsSpeed`: prefer reported speed; else haversine delta when accuracy is usable (`gps-speed.ts` + tests).
- `DriveSession`: ingest GPS via resolver; do not treat null `coords.speed` as fresh zero.
- Drive always requests screen wake lock; re-requests on visibility/pageshow and wake `release`.
- Drive `visibilitychange` uses ~2.8 s grace before suspend (notification shade); `pageshow` resumes.
- Field checklist: `docs/TESLA_BROWSER_SMOKE_TEST.md` (Demo → permissions → parked Drive → passenger Drive → verdict).
- Spec Motion / roadmap bullets updated for delta speed + wake behavior.

### 2026-08-21 (Vercel deploy)

- Root cause of Vercel `404 NOT_FOUND`: Lovable Vite preset defaults Nitro to Cloudflare.
- Fix: `nitro: { preset: "vercel" }` in `vite.config.ts` → builds `.vercel/output`.
- Added `vercel.json` with `framework: "tanstack-start"`.
- “Imported from Lovable” on Vercel is metadata from the Lovable stack/package, not a takeover of the GitHub repo.

### 2026-08-21 (legal pages)

- Added `/legal` hub + Impressum, Privacy, Cookies, Terms, Accessibility.
- Site-wide `SiteFooter` and `CookieConsent` bar in root layout.
- Operator details in `src/lib/legal/operator.ts` (Impressum aligned with ONE4Team-style notice; contact `support@elcamoso.com`).

### 2026-08-21 (Deep Bass Pulse)

- Was a continuous soft sine (not a pulse). Rebuilt as discrete 808-style hits: sub drop + mid presence + click.
- BPM ~58–130 with throttle/accel; near-silence between hits so the boom reads; removed masking air bed.

### 2026-08-21 (UFO theremin rebuild)

- Classic UFO = theremin (Day the Earth Stood Still / cartoon saucer idiom), not a low saw engine.
- Pure high sine (~740 Hz register), 5–7 Hz vibrato, slow-fast-slow glissando phrases, volume breathing, stereo orbit.
- Removed ion haze / tractor-beam layers that masked the identity.

### 2026-08-21 (UFO + Neon Drive presence)

- Both were near-silent: thin oscillators + double softGate attenuation.
- UFO: saucer drone, theremin beat, whoop sweeps, louder beams, mid presence peak.
- Neon: gated bass/punch, bright squares, triad stabs, stronger chirps; idle still pulses.
- Loudness bumped to ~1.18 for both.

### 2026-08-21 (sprint: title fidelity + Demo tour + Find a sound)

- **Title fidelity:** Laughing Machine (prior), Farting Car cadence, Kazoo syllables, Neon square pulses + chirps, Construction Monster hydraulics/clunks/diesel lump.
- **Demo Guided Tour:** ~28s auto-throttle showcase (Laugh → Neon → Construction → Fart) on `/demo`.
- **Find a sound:** plain-language matcher on `/sounds` → Listen; `findSoundFn` optional cloud refine; local aliases + tests.
- Files: `find-sound.ts`, `FindSoundPanel.tsx`, `DemoGuidedTour.tsx`.

### 2026-08-21 (Laughing Machine)

- Laughs were nearly inaudible: one-shots started after a long settle-in and levels were too low.
- Added `createLaughCadenceLayer`: formant “ha” + breath, rate/power/pitch rise with throttle and accel.
- Improved laugh one-shot synthesis; shortened first-fire delay for frequent accents; bumped profile loudness.

### 2026-08-21 (noise, Showroom, Horse Gallop)

- Added Environment **Showroom** (`textureScale: 0`): dry core voice without road/wind white-noise beds.
- Environments gained `textureScale`; Open/City/etc. beds and hiss pulled back.
- Softened engine noise gain and wind HF band; remapped high `voice.noise` across built-ins; lowered loud wind/water textures.
- Horse Gallop: research-based walk/trot/canter/gallop + flight; single-horse hooves (brown grit + thud); quieter breath.
- Docs: `docs/SOUND_NOISE_AND_FIDELITY.md`; updated `docs/SOUND_PROFILE_REVIEW.md`.

### 2026-08-21 (Demo Drive cockpit)

- Demo: matte-black pedals, P R N D strip, Park (no rev) / Neutral (rev in place) / D / R physics.
- Full Sound Profile picker on Demo; `useDemoDrive` syncs `profileId` into the live session.

### 2026-08-21 (mobile + branding)

- Mobile-ready nav: logo-inspired wave hamburger + sheet menu; BrandNav on all routes including home.
- Favicons regenerated from O ))) `public/icon.svg`.
- Replaced user-facing “ELCAMOSO Cloud” with **ELCAMOSO Cloud**; runtime error reporting renamed; AGENTS/spec/rules updated.
- Fixed stale landing: service worker was **cache-first** on `/`, so HMR/UI updates never appeared. SW is now network-first for HTML (`elcamoso-shell-v2`).
- Restored large hero mark/wordmark sizes on the start page.

### 2026-08-21

#### Sound catalog

- Added **25** built-in Sound Profiles; built-ins total **47**.
- New categories: **Machines**, **Musical**.
- Wired expansion via `EXPANSION_PROFILES` into `SOUND_PROFILES`.
- Extended families, loudness table, DSP layers, and strategy registry for all new IDs.
- Sounds UI: category chips, intensity filter, search; profiles listed per category.
- Added `docs/SOUND_PROFILE_REVIEW.md` and profile registry tests (unique IDs, count, strategies).

#### Stability

- Fixed **Maximum update depth exceeded** in `<AuditionPanel>`:
  - Cause: `getTuning()` new object each render → `useAudition` → `syncConfig` → `emit` loop.
  - Fix: content fingerprint in `syncConfig`; content-keyed effect in `useAudition`.

#### Preview UX

- MiniPlayer headroom no longer hidden on narrow viewports; compact meter always shown during live preview/drive.
- `HeadroomMeter` supports `compact` mode for the sticky player.

### 2026-08-29 — Production billing readiness

- `MONETIZATION_ENABLED` feature flag — FREE ELCAMOSO unchanged when off.
- Checklist: `docs/billing/production-readiness.md`.
- Legal: Drive+ terms, privacy payment note.

### 2026-08-29 — Billing security audit

- Fixes: checkout origin allowlist, Stripe Price validation on webhook sync, subscription ownership checks, session token hashing, webhook claim races, trial heartbeat entitlement re-check, removed public trial-complete fn, redacted Tesla token resolve metadata.
- Docs: `docs/billing/security.md`.

### 2026-08-29 — Monetization UX review

- Humanized plan UI: Free / Drive+, sentence-case status, "Manage plan" not "Manage subscription".
- Removed in-drive trial upsell nudges; preview timer only while driving.
- Unified purchase copy: no Stripe/dev leaks, no shouty unlock states, tagline on `/pricing`.
- Consumer feature names in plan lists; softened upgrade prompts and trial-complete flow.

### 2026-08-29 — Tesla in-car purchase E2E

- Integration tests: `src/lib/tesla-upgrade/purchase-flow.integration.test.ts` (happy path + 6 failure states).
- Docs: `docs/billing/tesla-purchase-e2e.md` (full scenario + failure matrix).
- Playwright shell: `e2e/tesla-purchase.spec.ts`.
- Tesla smoke checklist §8 in `docs/TESLA_BROWSER_SMOKE_TEST.md`.

### 2026-08-29 — Dynamic Drive trial test suite

- Lifecycle tests: `src/lib/dynamic-drive-trial/lifecycle.test.ts` (16 scenarios).
- Paid subscribers auto-convert trial without consuming balance (`maybeConvertPaidSubscriber`).
- Time exhaustion revokes trial entitlements even when sessions remain.
- Docs: `docs/dynamic-drive-trial-test-suite.md`.

### 2026-08-29 — Stripe test suite

- Lifecycle tests: `src/lib/billing/stripe/lifecycle.test.ts` (14 scenarios, local entitlement asserts).
- Shared fixtures: `src/lib/billing/stripe/test-fixtures.ts`.
- Optional live Test Clock integration: `lifecycle.integration.test.ts` when `STRIPE_LIFECYCLE_TEST_CLOCK=1`.
- Docs: `docs/billing/stripe-test-suite.md`.

### 2026-08-29 — Billing admin diagnostics

- Dev-only `/debug/billing` + CLI (`npm run billing:diagnostics`) for internal user lookup.
- Guarded by `ELCAMOSO_BILLING_ADMIN_SECRET` — read-only snapshot + explicit Stripe re-sync only.
- Docs: `docs/billing/admin-diagnostics.md`.

### 2026-08-29 — Billing failure resilience

- Local-first entitlements: premium gates read `subscription-store` only — no live Stripe on every check.
- Webhooks provision memory entitlements async; Postgres upsert is best-effort (`persistAndProvisionSubscription`).
- Transient Stripe errors → `BillingServiceUnavailableError`; FREE Drive never blocked.
- Reconciliation: `getBillingHealthFn`, `reconcileBillingFn` (explicit Stripe pull only).
- Tests: `src/lib/billing/resilience/failure-resilience.test.ts`.
- Docs: `docs/billing/failure-resilience.md`.

### 2026-08-29 — Stripe Checkout tax readiness

- Configurable Checkout tax params (`STRIPE_CHECKOUT_*` env) — all off by default; no VAT rates in code.
- Docs: `docs/billing/tax-readiness.md` (business/tax owner must confirm DE/EU VAT before production).

### 2026-08-29 — Monetization funnel analytics

- Extended existing telemetry (`trackEvent` / `ingestTelemetryFn`) with 15 funnel events — no new vendor.
- Meta: `source`, `plan`, `interval`, `context`, `milestone`. No GPS, routes, or motion payloads.
- Docs: `docs/monetization-funnel-analytics.md`.

### 2026-08-29 — Dynamic Drive session licensing

- One account / one active Dynamic Drive session (phone + Tesla relay share one tab `driveSessionId` lease).
- Conflict UX: "Dynamic Drive is active on another device." — existing drive is never killed.
- Stale sessions expire after 45 s without heartbeat; basic Drive (non-Dynamic) is never blocked.
- Module: `src/lib/dynamic-drive-session/`; bridges: `DynamicDriveSessionBridge`, `DynamicDriveSessionConflictNotice`.

### 2026-08-29 — Premium sound asset protection

- Audit: no WAV/MP3 in repo; `public/` is PWA-only; all 47 profiles are procedural Web Audio; gating is entitlement on profile IDs.
- Added `docs/premium-sound-asset-protection.md` (limitations, Tesla prefetch guidance, no-DRM policy).
- Foundation: `src/lib/sound-assets/` (catalog, HMAC signing, manifest + delivery API routes). Catalog empty until samples ship.

#### Landing

- “Choose your sound” now mirrors Sounds **category grouping** (same families/categories).
- Supporting copy: **Electric motion. More e-motion.**
- **Electric Car Motion Sound** kept under **Start Drive** (CTA column).
- Large mark / wordmark sizing retained in the brand column.

#### Docs

- Added this memory bank + changelog (`docs/MEMORY_BANK_AND_CHANGELOG.md`).

### Earlier (same initiative)

- Master realism upgrade: improved synth path, DSP primitives, motion mapping, master bus, `/debug` A/B harness.
- Family-specific models (physical / designed / environmental / musical); notable rebuilds (e.g. Turbine Jet, Speed Boat cavitation, Oide Wiesn hot-bulb).

---

### 2026-09-26 — Timestamp-aware virtual drivetrain and boost

- Powertrain filtering now derives its effective timestep from monotonic sample timestamps and applies a slow GPS-only acceleration channel before load inference.
- Added a separate normalized simulated boost state with bounded RPM/time/load tuning, deterministic buildup/release, genuine load-drop arming, cooldown and stale-input suppression.
- Realism V2 turbo spool follows the powertrain boost state; release events use its protected one-tick edge instead of inferring a random lift event in the audio layer.
- `/debug/powertrain` now offers optional local audio alongside manual speed (km/h), acceleration (m/s²), simulated pedal/brake (0–1) and profile controls.
- Overrun eligibility is deterministic and remains profile-gated; direct pedal lift is authoritative while GPS-only inference requires filtered deceleration.

### 2026-09-26 — American Muscle V8 hybrid pilot foundation

- Added a provenance-safe typed recording manifest and an American V8-only asynchronous asset loading path.
- Added adjacent RPM/load interpolation, bounded playback-rate coverage, separate off-load/overrun selection, linear-amplitude overlap policy, seamless loop metadata, partial-load failure handling and profile-switch cleanup.
- No approved sample entries ship; extracted V8 research audio remains excluded. Procedural Realism V2 is the active fallback and recorded-sample realism is not claimed.
- Exact acquisition requirements are documented in `docs/AMERICAN_V8_HYBRID_PILOT.md`.

### 2026-09-26 — Audio routing diagnostics and deterministic replay

- Realism V2 startup now waits for the local combustion worklet before building the profile, preventing an entire session from remaining on the weaker fallback excitation.
- Developer Drive diagnostics report the backend actually owning playback, measured/estimated/simulated provenance, input age/confidence, virtual powertrain state, active V2 layers, effective gains, approximate pre/post sample peak and RMS, and compressor/limiter reduction.
- Recorded combustion banks remain explicitly `not-shipped`; the catalog and V2 banks are empty. Current Engine vs Realism V2 remains the reversible developer A/B.
- Added `full-powertrain-replay`, covering idle, gentle/hard acceleration, cruise, lift-off, braking and virtual gear changes.

### 2026-09-26 — All-profile driving-experience pass

- Added typed phase/role/aspiration configuration for all 57 profiles in current registry order without changing public IDs, ordering or entitlements.
- Added smooth cruise/load/lift/regeneration role mixing, deterministic event gating and developer-only acoustic-role isolation on `/debug`.
- Tuned the shared Realism V2 combustion families and electric drive/regen layers while retaining the previous renderer for controlled A/B.
- Generated `docs/audio/profile-upgrade-matrix.md` from the actual registry, with verified facts separated from sound-design targets and no false recorded-asset claims.
- Rendered the entire 57-profile portfolio plus representative existing/tuned comparison WAVs through a deterministic production-graph offline harness. Signal checks found zero clipped samples and no material mono cancellation; browser real-time and Tesla listening remain required.

## How to maintain this file

1. After a meaningful product or architecture change, add a dated section under **Changelog**.
2. Update **Memory bank** if identity, routes, stack rules, or “do not drift” conventions change.
3. Keep `elcamoso-comprehensive-spec.md` as the full product source of truth; this file is the short working memory + history.

### 2026-12-28 — P3 Journey Memories

- One local card per journey ID, chronological local date/time, separate Drive Song details, recovered/incomplete state, search and favorites.
- Names and favorites are private device-local metadata. Do not copy them into share payloads or alter existing trace/summary retention. Prune only after successful reads of both stores. Explicit deletion and settings reset clear labels.
- Parked collection interaction, EN/DE/RO copy. No new audio, motion rewards, cloud data or database migration.

### 2026-12-28 — Integrate restored and centered Sounds header into the P2/P3 stack

- Carry forward the owner-requested global selector from production #76 and exact centering from #77. All usual navigation destinations remain. Keep session/access gates, accurate bounded premium previews, privacy and the P2/P3 release checks. Add the header and Journey Memories browser checks to the CI smoke suite.
- P3 personalization review: Studio already saves named Symphony/Fusion recipes, Garage stores them, and Cabin Setups holds device-local gain/EQ. Avoid a second competing "Sound DNA" preset format. Instead surface the existing Studio and cabin setup destinations directly from Garage Experiences and name the Journey Memories destination. No automatic application, new privileged playback or shared private labels.

### 2026-12-28 — Time Machine and Zen Drive signature experiences

- Owner's New Year campaign calls for two distinct, original motion-responsive profiles. Time Machine keeps deep flux, crystal air and a sparse mechanical escapement; sustained signed positive pull-away can produce a restrained, isolated jump arc. Zen Drive replaces a fixed pitched drone with irregular breathing wind/formants and a rare soft resonance during settled motion. No generated music, new recordings, or changes to other sound identities, permissions or pricing.
- Active cockpit: bespoke copper/crystal chronograph and muted jade quiet horizon. Actual road speed is prominent; Time Machine's selected light-speed unit is retained as a smaller exact fraction. No fictional gear paddles, stage ladder, redline target, rapid animation or reward for these gearless experiences. Stop and master volume remain accessible, including 2× and short landscape. The decorative New Year subtitle is visible Dec 28 through Jan 3 Berlin time, then returns to evergreen localized identity. Existing artwork and all other profile cockpits are unchanged.
- Both remain available for the existing capped parked sound-preview flow. Actual driving requires normal access; dev-only mock cockpit remains isolated. Physical car/cabin listening remains an acceptance step.

### 2026-12-28 — Time Machine: Journey Through the Eras

- Separate Drive+ candidate (`time-machine-eras`) preserves original Time Machine and every source profile, recording and user setting. The story is a fictional era montage: 1700 Autumn Romanian Carriage, 1978 Trabant, 1985 American Muscle V8, 2000 Racing V10, 2026 Rocket Car, 2050 UFO. Approximate bands 0/15/25/35/45/55 km/h; 2.5 km/h hysteresis and 1.6s dwell; chronological 2.4s linear fades with a restrained original air sweep. Slow steady motion can also progress through eras every 14s, so no high speed is needed, and braking reverses chronology. No rewards, countdown targets or speed prompts.
- At most two active *live* source engines in one shared AudioContext; each uses its existing source identity and independent motion dynamics, with the transition mixer under the parent volume/peak protection. Incoming recorded source gets time to load; outgoing remains audible. Coyote repeatedly starting up mid-drive is suppressed for routed era voices only. Source and parent graph release tested; normal standalone profile switch and sound remain unchanged. Actual year/source from mixer, not a fictional gear or GPS measurement; chronograph and standard safety controls retained. Prototype #79 stack, no publishing by default.
