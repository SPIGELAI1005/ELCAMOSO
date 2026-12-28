# ELCAMOSO — Comprehensive Product Specification

> Document for AI code assistants (Cursor, etc.) and human contributors. Describes the app as a product, its architecture, features, UX, and implementation conventions. This is a living document: update it when the codebase or product direction changes.

---

## 1. Product Identity

**Name:** ELCAMOSO (ELectric CAr MOtion SOund) — do not display the acronym breakdown in the UI; it may appear only on an About page or documentation.

**Tagline:** "Your EV. Your Sound. More Emotion."

**Brand Positioning:** A premium digital automotive product that turns electric-car motion into sound, either live in the cabin or later from a privately captured journey. It is not a fake-engine website, a racing soundboard, a generic EV utility, or a product that requires constant cabin noise. The emotional core is the perceived synchronization between movement and sound. Position around the phrases **"Turn motion into sound"** and **"Hear it now. Or hear it later."**

**SEO:** Canonical host is `https://www.elcamoso.com`. Index marketing pages only (`/`, `/explore`, `/sounds`, `/symphony`, `/worlds`, `/fusion`, `/pricing`, `/story`, `/science`, `/legal/*`). App/session routes are `noindex`. Titles and meta lead with the proposition and Experience vocabulary (Engine, Symphony, World, Fusion). OG cards are 1200×630 under `/og/` with dynamic `/api/og`. Full policy: `docs/SEO.md` and `src/lib/seo/`.

**Visual Identity:**

- Approved mark: **O )))** — the "O" represents the source/vehicle; three curved lines represent sound propagating outward. The shape communicates motion and sound.
- **Forbidden motifs:** lightning bolts, cars, wheels, exhaust pipes, speakers, racing flags.
- **Wordmark style:** `E L C A M O S O`. Uppercase, thin-to-medium weight, wide tracking, geometric, futuristic but understated. Prefer a sophisticated geometric sans-serif (Outfit is the current font choice). Use Latin **A** (not Greek Λ) for reliable rendering across browsers.
- **App icon:** O ))) derivation, black background, white symbol, recognizable at 16px–512px.
- **Color system:** Monochrome. Primary background near-black (#000000 / #0A0A0A). Foreground white/off-white (#F5F5F7). Accent is extremely restrained.
- **Design philosophy:** Apple product page meets premium automotive HMI. Calm, expensive, precise, spacious, tactile. Avoid dashboard clutter and gaming-style gauges.

---

## 2. Core Value Proposition

Electric vehicles are silent. ELCAMOSO can add emotional, tactile feedback in real time, or preserve the quiet and transform a recorded journey into sound after arrival. Speed, throttle, acceleration, regen, and (where available) RPM/gear shape the result. The experience is not just an overlay; it is a reflection of the driver's movement and the vehicle's state.

The product prioritizes:

1. **Synchronization:** Sound must feel tightly coupled to motion.
2. **Personalization:** Every driver can craft a unique sound personality.
3. **Safety:** Audio levels are controlled, predictable, and never startling.
4. **Privacy:** Motion data is processed locally. "Your drive stays yours."
5. **Premium feel:** Minimal, calm, expensive UI.
6. **Choice of listening moment:** Live sound is optional. Silent Capture makes ELCAMOSO useful as a creative journey recorder for quiet-cabin drivers, road-trippers, music lovers, and creators.

---

## 3. Primary User Flows

### 3.1 First-Time Launch

1. Splash/loader with radiating O ))) animation (600–1200ms).
2. Onboarding flow:
   - Step 1: Welcome + motion/audio permission request.
   - Step 2: How sound follows your drive (visual explanation).
   - Step 3: Safety acknowledgement + [Start Drive] entry.
3. Redirect to `/drive` or `/demo` depending on permissions.

### 3.2 Returning Launch

1. Loader restores settings.
2. If onboarding complete, go directly to last-used primary screen (Drive, Sounds, Studio, etc.).
3. If settings corrupted, run validation/recovery and show a fallback banner.

### 3.3 Start Drive

1. User taps [Start Drive] from hero or onboarding.
2. Opens with the selected profile, without a shared app chime.
3. Fades into the profile’s idle. If the profile has a distinct startup, that sound plays first; profile-specific layers and user start snippets remain available.
4. Transitions to the Drive screen.

### 3.4 Audition / Demo

- Users can preview profiles without leaving the app or needing real vehicle motion.
- Demo mode provides manual sliders for throttle, acceleration, and regen.
- Audition mode uses a motion simulator.

### 3.5 Studio / Garage

- **Studio:** Shape sounds, adjust layers, mix, apply environments, record snippets.
- **Garage:** Manage the collection, organize favorites, playlists, and global snippets.

---

## 4. Feature Catalogue

### 4.1 Audio Engine

- Built on the Web Audio API.
- Synthesizes sound profiles in real time from oscillators, noise generators, and sampled snippets.
- **Hybrid realism path (default):** multi-layer procedural strategies in `src/lib/sound/realism/` composed from reusable DSP primitives (`src/lib/sound/dsp/`). Each profile maps speed, throttle, accel, regen, RPM, gear, jerk and shifts through nonlinear curves with separate FAST/SLOW smoothers.
- **Three technical families** (not one shared engine model):
  - `physical` — cars, boats, ships, aircraft, train, tractor, tracks, hydromechanics: excitation + resonance + mechanical + environment.
  - `designed` — Cyber Pulse, Space Ship, UFO, Neon, hypercar/FE, dragon/beast: mostly procedural signatures.
  - `environmental` — carriages, wind, storm, rain, ocean, zen, horse, playful characters: event sequencing; no combustion RPM.
  - `musical` — arcade, synthwave, deep bass, heartbeat: constrained harmonic/rhythmic response.
- **Built-in catalogue:** the runtime registry is authoritative (57 selectable profiles as of 2026-09-26). Garage customs remain separate. Public IDs, ordering and entitlement keys must remain stable.
- **Turbine Jet:** NASA-style stack (low jet broadband, fan broadband, blade-passing tone + harmonics, HF compressor/turbine, discrete tones). Roar dominates; tones stay embedded.
- **Speed Boat water:** regime-based (displacement → incipient/developed cavitation → planing), not speed→louder.
- **Oide Wiesn Tractor:** Lanz-style hot-bulb (~280–650 RPM), individual two-stroke fires + flywheel inertia; throttle loads stroke before cadence rises.
- **Original path:** legacy harmonic-core + texture/rhythm engine kept for development A/B comparison (`synthesisMode: "original" | "improved"`).
- Supports layered textures: engine/transmission, water, wind, gravel, hooves, rotors, turbo, etc.
- **Master bus:** soft saturation → EQ → compressor → cabin shelves → limiter (max gain 0.85).
- **Drivetrain modes:**
  - `virtual-transmission` — discrete gears with rev-match feel (e.g., GT V8, Racing V10).
  - `continuous` — RPM/speed rise without gear shifts (e.g., Cyber Pulse).
- **Spatialization:** Stereo panning and dynamic reverb based on environment and driving state.
- **Crossfade:** 180ms ramps when switching profiles.
- **Startup signature:** A short rising-tone intro before the profile fades in.
- **Per-profile experience configuration:** `profile-experience-config.ts` defines bounded, typed phase response, acoustic roles, aspiration dynamics and deterministic event limits for every runtime profile. It is executable tuning, while prose identity targets remain in `docs/audio/profile-upgrade-matrix.md`.
- **Typed acoustic specs:** `src/lib/sound/profile-specs` exports `getAcousticProfileSpec(id)` for the 47 core Sound Profiles. Specs are metadata for validation and future backends; they must not change audible routing by themselves. `family` mirrors `familyForProfile()`; `packageFamily` records package INDEX design intent when it differs (see `docs/FAMILY_CLASSIFICATION_MISMATCHES.md`).
- **Debug harness:** `/debug` (dev-only) with repeatable motion scenarios, Original/Improved/Realism V2 A/B, per-layer mute/solo and role isolation for combustion/motor, intake, exhaust, boost, mechanical, regeneration and events where present.
- **Offline validation:** the production `SoundEngine` graph and `PowertrainSimulator` are rendered through Chrome `OfflineAudioContext` at 48 kHz using a shared deterministic 16.5-second drive. Reports must call meters sample peak/RMS and approximate integrated loudness; they must not relabel these as true peak or certified LUFS. Offline worklet availability and other real-time differences must be reported.

### 4.2 Sound Profiles

Standard combustion profiles have distinct drivetrain and acoustic identities. Racing V10, Race Car, Rally Car, Flat-Six Sport, American Muscle V8, Turbo Inline-6, and GT V8 must not borrow gears, redline, firing architecture, or shift behavior from a different engine archetype. Calibration is grounded in manufacturer technical data while remaining an original ELCAMOSO procedural interpretation. See `docs/SOUND_CHARACTER_SPEC.md`.

The virtual drivetrain uses timestamp-aware speed/acceleration filtering, physical ratio units, profile-specific hysteresis/dwell and phased shifts. With GPS-only input, driver demand, engine load, RPM, gear, braking and normalized boost are simulations; they must never be presented as measured pedal, engine or manifold data. Stale/noisy input holds shifts and decays inferred acceleration. Turbo release events require armed simulated boost, a genuine load drop and cooldown. `/debug/powertrain` provides bounded, unit-labelled manual inputs with optional local audio for deterministic tuning.

A "Sound Profile" is a complete sound personality selectable by the user. Profiles include categories such as:

| Category            | Examples                                        |
| ------------------- | ----------------------------------------------- |
| Combustion-inspired | GT V8, Racing V10                               |
| Futuristic EV       | Cyber Pulse                                     |
| Cinematic           | Space Ship, UFO                                 |
| Nautical            | Speed Boat, Cruise Ship, Submarine              |
| Motorsport          | Race Car, Rally Car, Drift Car                  |
| Playful             | Farting Car, Laughing Machine                   |
| Historical / Rural  | Wild West Carriage, Romanian '85 Horse Carriage |
| Aircraft            | Helicopter, Private Jet                         |
| Industrial          | Oide Wiesen Tractor                             |
| Nature              | Wind, Rain Road                                 |

Each profile has:

- A base drivetrain mode.
- Layer definitions (engine, texture, atmosphere).
- Per-profile gain, throttle response, acceleration response, regen response.
- Intensity estimate (gentle, moderate, intense) for headroom warnings.
- Curated presets plus user-created custom profiles.

### 4.3 Drive Telemetry

The speed display must follow live motion. Prefer a valid nonzero browser-reported GPS speed, but allow an accurate coordinate delta to override a persistently stale zero from in-car browsers. Preserve a real stationary zero when coordinate movement does not support motion.

On the Drive retry screen, keep the GPS setup guide collapsed by default next to the retry control. It covers browser location permission, precise location, and retrying with the tab visible.

- **Speed (km/h):** Primary display.
- **RPM:** Simulated or derived.
- **Gear:** For virtual-transmission profiles.
- **Throttle, acceleration, regen:** Input to the audio engine and the O ))) animation.
- **Sources:**
  - GPS (geolocation) for speed.
  - DeviceMotion (accelerometer) for acceleration and regen feel.
  - Manual sliders in demo mode.

### 4.3.1 Silent Capture & Journey Trace

- Drive modes: **Live Sound**, **Silent Capture**, **Live + Capture** (“Drive first. Hear it later.”).
- Silent Capture records a privacy-safe **JourneyTraceV1** (motion only — no route/GPS persistence) without starting ELCAMOSO audio.
- After the drive, the same trace can be reinterpreted with Engine / Symphony / World / Fusion / Drive Song.
- Web capture may pause when the browser hides the page; gaps are marked, never invented.
- Details: `docs/SILENT_CAPTURE.md`, `docs/JOURNEY_TRACE.md`.

### 4.3.2 Journey Replay & Remix

- `/journeys/$journeyId` is the premium **HEAR THIS DRIVE** player for a real `JourneyTraceV1`.
- **REPLAY DRIVE** reproduces the original journey at its original duration. It is distinct from **DRIVE SONG**, which condenses the journey into a 2–3 minute composition.
- The player shows the Journey date/duration, Motion Signature with playhead, speed, and—when meaningful—virtual gear and RPM.
- A Journey can be heard as **Engine**, **Symphony**, **World**, or **Fusion** without creating another Journey.
- Engine replay always reruns the selected personality's `PowertrainSimulator` from personality-independent motion. Never reuse recorded or previously interpreted gear/RPM values from another profile.
- Switching interpretation may preserve the playhead. The previous audio graph must be fully stopped before the replacement graph starts.
- **REMIX DRIVE** saves a `JourneyInterpretationV1` (user-facing name: **Remix**) containing experience, family, and deterministic seed; it does not copy the trace.
- **CREATE DRIVE SONG** is available from Silent Capture and Live+Capture traces. The JourneyTrace is adapted into the existing privacy-safe Journey Composer while retaining the same Journey id.
- Same Journey + same seed must produce the same Symphony arrangement decisions.
- Development builds may expose **A/B SAME DRIVE**: two Engine personalities at the same Journey time index, with only the selected graph audible.

### 4.4 O ))) Animation

- Living indicator of sound intensity.
- States:
  - Idle: minimal ripple.
  - Low throttle: `O ))`
  - Moderate: `O )))`
  - Strong: `O )))` with larger/faster radiating waves.
- Responds to regen with a subtle negative-direction pulse.
- Respects `prefers-reduced-motion`.

### 4.5 Calibration

- Measures accelerometer noise floor and sensitivity.
- Live test view before saving.
- Tunes how strongly acceleration/regen affect the audio state.

### 4.6 Demo Drive

- Available when sensors are unavailable or the user is not in a vehicle.
- Simulated throttle, acceleration, and regen sliders.
- Lets users preview the full sound behavior safely.

### 4.7 Haptics

- Optional vibration feedback synchronized with throttle and regen intensity.
- Uses the Vibration API.
- Does not change the primary display.
- Respects reduced-motion and device capabilities.

### 4.8 Volume & Headroom

- Master volume control.
- Per-profile gain.
- Real-time loudness headroom meter with warning when switching to an intense profile.
- Limiter prevents clipping.

### 4.9 Studio

- Sound shaping environment:
  - Per-layer mixer: volume, EQ, wet/dry.
  - Environment presets: city street, countryside gravel, rain road, old town.
  - Reverb/spatial controls.
- **Sound Snippet Studio:** Record or upload custom audio snippets (≤700KB) and map them to driving states.
- **AI Prompt-to-Sound:** Natural language sound design (e.g., "warm 60s rally car on gravel").
- **Environment presets:** Automatically rebalance layers based on driving state.
- **A/B comparison:** Toggle between two versions of a profile on Sounds, and Store-as-B / Flip in Studio while simulated speed stays shared.
- Undo/redo history for Studio changes.
- Real-time audio monitor while Listen is active: latency, output latency, processing load, and buffer stalls. No DSP jargon in the UI.
- One-tap **Share link** encodes the current Studio personality (name, base Sound Profile, tweaks, environment, mix; never snippets or motion) into `/share?p=...`. Recipients can Listen immediately and optionally save to their Garage.
- **Trigger rules:** per-profile IF / THEN (speed, throttle, regen, Motion context → layer level, snippet, or environment). Edited in Studio; summarised on Garage cards.
- **Takes:** save multiple labelled variations of one personality (`familyId` + `takeLabel`) without duplicating the whole Garage row.

### 4.10 Garage

- Collection management:
  - Favorites.
  - Curated playlists with optional timed segments (minutes per Sound Profile) for road-trip crossfades.
  - Quick jump between profiles during audition and demo drive.
  - Takes grouped under one personality.
- Global snippet library.
- Import/export settings and profiles.
- Share a saved Studio personality from each Garage card (same `/share` payload as Studio).

### 4.11 Favorites & Playlists

- Mark profiles as favorites.
- Create playlists of profiles.
- Timed playlist mode: Drive advances segments by the trip clock with the normal 180 ms crossfade. Hold / next-prev still win.
- Quick access in Audition, Demo Drive, and Drive screens.
- Favorites used by AI curation.

### 4.11b Smart switching and Motion context

- On-device classifier maps DriveState windows to city / cruise / spirited / regen (no GPS trail).
- Settings mode: Off, Suggest (quiet pill on Drive), or Auto.
- **Hold** on Drive freezes auto and timed playlist advances until cleared or the drive ends.
- Auto rules may use speed band, hour, drive minutes, or Motion context.
- **Match sound to motion:** optional 0–250 ms Motion lookahead for Bluetooth latency (Settings).

### 4.12 Export / Import / Migration

- Export all saved profiles, settings, snippets, and playlists as JSON.
- Import merges cleanly with current setup using versioned backup data (schema v6).
- Backward compatibility handling for older export formats.
- Validation and recovery for corrupted stored settings.

### 4.13 Onboarding

- 3-step flow with clear progress indicator (Step 1/2/3).
- Requests motion/audio permissions.
- Explains how sound follows drive.
- Safety acknowledgement.
- "Skip setup" escape hatch.
- Option to reset onboarding state in Settings.
- Safe fallback to Drive screen if settings fail to load.

### 4.14 Accessibility

- Reduced-motion setting for O ))) animation and onboarding.
- Haptic feedback optional.
- Large, high-contrast monochrome UI.
- Clear labels; avoid technical jargon (oscillator, gain routing) in user-facing UI.
- Preferred terminology: Sound Profile, Drive Mode, Motion.

### 4.15 Privacy & Safety

- Motion/speed data processed locally.
- Minimal navigation (Drive, Sounds, Settings).
- Safety banner before entering Drive.
- Volume ramping and limiter to prevent sudden loudness.
- No vehicle-specific branding (no Tesla/BMW, etc.).
- **Usage insights** (Settings) is off by default. When on, the app may send anonymous feature counts (Garage open, Studio preset save, Listen, calibration complete, share create, audio errors) plus recent crash messages. Never GPS, DriveState, audio buffers, or Sound Profile PCM. An anonymous install id lives in localStorage.
- Unhandled errors and audio-start failures are stored on-device (last 12). Optional host preview crash hooks may still fire when running inside an embedded editor.

### 4.16 Dev/Debug

- Hidden diagnostics panel (dev-only) accessible via a secret gesture or route. It must identify the audio backend actually owning the graph, input age/confidence and measured vs estimated vs simulated values; show virtual RPM/gear/load (never imply GPS provides pedal, brake, boost or actual engine load); list active layers/effective gains; and label pre/post meters as approximate sample peak/RMS, with compressor and limiter reduction where available.
- Shows current audio state, sensor values, settings version, and profile metadata.
- Does not appear in production or is disabled by a flag.

### 4.17 Audio regression

- Vitest harness in `src/lib/sound/regression/` fingerprints a Node-safe core-voice render for key drive states (idle, cruise, throttle, regen) and Studio edits (pitch, grit, darker).
- Seeded RNG (`src/lib/sound/rng.ts`) keeps renders repeatable.
- `npm test` compares against `references.json`. Refresh golden samples with `npm run test:update-audio`.

---

## 5. Audio Architecture

### 5.1 Signal Chain

```
[Sound Source] → [Layer Mixer] → [EQ] → [Reverb] → [Spatial Panning] → [Dynamics Limiter] → [Master Gain] → [Destination]
```

### 5.2 Key Nodes

- **OscillatorBank:** Base engine tones.
- **NoiseEngine:** Pink/white/brown noise textures for water, wind, gravel, etc.
- **RhythmScheduler:** Periodic events (hooves, tractor putt-putt, helicopter rotor chops).
- **Reverb:** Algorithmic reverb with environment-specific parameters.
- **Panner:** Stereo position based on motion state.
- **AnalyserNode:** Real-time loudness metering.
- **Compressor/Limiter:** Soft-knee dynamics control.

### 5.3 Layer Types

Each profile contains a set of layers. Examples:

- `engine` — fundamental tone.
- `transmission` — gear whine/whistle.
- `water` — water spray/hull sound.
- `gravel` — rolling surface texture.
- `hooves` — rhythmic clopping.
- `wind` — aerodynamic noise.
- `rotor` — blade/rotor pulse.
- `snippets` — user-recorded or uploaded samples.

### 5.4 Environments

Environments apply a reverb preset, rebalance layer volumes from driving state, and scale texture/hiss via `textureScale` (0 = mute beds and voice noise):

- **Showroom:** dry, quiet floor; `textureScale: 0` so the core voice is heard without road spray or white-noise beds.
- **Open road:** dry, direct; reduced beds relative to legacy.
- **City street:** short reverb, accents forward, less wind hiss.
- **Countryside gravel:** longer reverb, more gravel and wind (still intentional texture).
- **Rain road:** boosted water/wind layer, damped engine top end.
- **Old town:** narrow, reflective reverb, more echo.

Noise / fidelity notes: `docs/SOUND_NOISE_AND_FIDELITY.md`.

### 5.5 Snippets

- User-recorded via MediaRecorder or uploaded from device.
- Mapped to driving states: idle, low throttle, moderate throttle, strong throttle, regen, high speed, etc.
- Edge-triggered to avoid machine-gunning.
- Max size: 700KB.

### 5.6 AI Sound Design

- User enters a natural language description.
- AI generates a profile recipe: layer list, EQ, drivetrain mode, environment, reverb params.
- Recipe is previewed in Audition before saving.
- AI can also curate playlists based on driving style and favorites.

---

## 6. Data Model

### 6.1 Settings Schema (v4+)

Stored in `localStorage`. Key entities:

```ts
interface ElcamosoSettings {
  version: number; // migration version
  onboardingComplete: boolean;
  lastRoute?: string;
  profileId: string; // selected profile
  volume: number; // 0.0–1.0
  masterGain: number;
  reducedMotion: boolean;
  hapticsEnabled: boolean;
  calibration: {
    accelSensitivity: number;
    regenSensitivity: number;
    noiseFloor: number;
  };
  favorites: string[]; // profile IDs
  playlists: Playlist[];
  environments: EnvironmentState;
  mixerOverrides: Record<string, LayerMixerState>;
  snippets: SnippetLibrary;
  customProfiles: SoundProfile[];
  hiddenDevPanel?: boolean;
}
```

### 6.2 Sound Profile Schema

`SoundProfile` remains the stable catalog entity (`src/lib/sound/profiles.ts`). Separately, `AcousticProfileSpec` (`src/lib/sound/profile-specs`) holds typed acoustic metadata for the 47 core IDs via `getAcousticProfileSpec(id)`. Markdown under `docs/sound-profiles/` is not parsed at runtime.

```ts
interface SoundProfile {
  id: string;
  name: string;
  category: string;
  drivetrainMode: "virtual-transmission" | "continuous";
  basePitch: number;
  layers: SoundLayer[];
  tuning: {
    throttleMultiplier: number;
    responseMultiplier: number;
    regenMultiplier: number;
    gainOffset: number;
  };
  intensity: "gentle" | "moderate" | "intense";
  environmentDefault?: string;
}

interface SoundLayer {
  type: "oscillator" | "noise" | "rhythm" | "snippet";
  name: string;
  volume: number;
  eq: { low: number; mid: number; high: number };
  wet: number; // reverb amount
  pan: number; // -1 to 1
  params: Record<string, number>; // type-specific params
}

/** Typed recipe metadata — does not replace SoundProfile. */
interface AcousticProfileSpec {
  id: string;
  family: "physical" | "designed" | "environmental" | "musical"; // == familyForProfile
  packageFamily: "physical" | "designed" | "environmental" | "musical";
  familyMismatch: null | {
    runtimeFamily: AcousticProfileSpec["family"];
    packageFamily: AcousticProfileSpec["packageFamily"];
    deferredReason: string;
    documentation: string;
  };
  layers: { roles: string[] };
  controls: { pitchDriver: string; loadDriver: string };
  regimes: {
    drivetrainMode: "virtual-transmission" | "continuous";
    motionModel: string | null;
    drivetrainPersonalityId: string | null;
    phaseKeys: string[];
    hasForcedInductionDynamics: boolean;
    realismV2Combustion: boolean;
  };
  dsp: { transitionTauSeconds: number; aspiration: string; phases: Record<string, number> };
  events: { variationDepth: number; minEventCooldownSeconds: number; maxEventVoices: number };
  loudness: { profileTrim: number; maxGainCeiling: number };
  sampleBank: { personalityHint: string | null; approvedAssetsPresent: boolean };
  acceptance: { physics: string; status: string };
}
```

### 6.3 Migration Rules

- Read `version` on load.
- If version missing or lower than current, run `sanitizeSettings` to repair and merge defaults.
- Imports from older versions are merged rather than overwritten.

---

## 7. Routes & Navigation

Primary navigation is minimal. Main routes:

| Route                               | Purpose                                                                                                   |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `/`                                 | Landing / hero with [Start Drive]                                                                         |
| `/onboarding`                       | 3-step first-time setup                                                                                   |
| `/drive`                            | Active driving interface; optional Free phone QR pairing (sensor source)                                  |
| `/explore`                          | Motion Experiences discovery (Engine / Symphony / Worlds / Fusion)                                        |
| `/demo`                             | Pedals + P R N D, guided character tour, no sensors                                                       |
| `/sounds`                           | Engine / Sound Profile catalogue (preserved deep links)                                                   |
| `/symphony`                         | Drive Symphony — Listen demo + pack picker (V1 engine)                                                    |
| `/worlds`                           | Worlds engine — Space Drive / Cyber City / Storm Run (+ Listen)                                           |
| `/fusion`                           | Fusion mixer — Machine + Music presets, mix, Start Fusion Drive                                           |
| `/studio`                           | Studio 2.0: Sound · Symphony · Fusion modes; Experience Presets → Garage; describe→params (no telemetry)  |
| `/garage`                           | Collection, favorites, Experiences (Studio presets), Journeys                                             |
| `/rewards`                          | Monthly Sound Spin (behind `ELCAMOSO_REWARDS_ENABLED`; outside active Drive)                              |
| `/journeys`                         | Local Journey library + Drive Songs                                                                       |
| `/journeys/$journeyId`              | Journey Replay/Remix player + distinct Drive Song creation/player, Drive DNA, share / delete              |
| `/share`                            | Audition a shared Studio personality from a link                                                          |
| `/share/drive/$shareId`             | Shared Drive Song preview (no route / GPS)                                                                |
| `/calibrate`                        | Motion sensitivity calibration with live test                                                             |
| `/settings`                         | Master volume, per-profile gain, haptics, reduced motion, usage insights, reset onboarding, export/import |
| `/pricing`                          | FREE vs Drive+ plans, emotional positioning, Stripe Checkout entry                                        |
| `/upgrade/$token`                   | Phone-side Tesla Drive+ checkout (QR destination); auth + Stripe, no card entry in car browser            |
| `/pair`                             | Phone manual pairing code entry (motion sensor only; sound stays in car)                                  |
| `/pair/$token`                      | Phone QR claim (opaque short-lived token → session join secret)                                           |
| `/connect/$sessionId`               | Legacy phone join path (still supported)                                                                  |
| `/auth/account/callback`            | Email magic-link verification; sets HttpOnly account session cookie                                       |
| `/auth/account/google/callback`     | Google OAuth Authorization Code callback (server GET exchange + cookie); never expose client secret       |
| `/story`                            | Product story (About menu → Story); origin narrative and product positioning                              |
| `/about`                            | Legacy redirect → `/story`                                                                                |
| `/science`                          | Science of ELCAMOSO: motion-to-music composition model (About menu → Science)                             |
| `/legal`                            | Legal hub                                                                                                 |
| `/legal/impressum`                  | German Impressum (TMG)                                                                                    |
| `/legal/privacy`                    | Privacy / Datenschutzerklärung (GDPR + US)                                                                |
| `/legal/cookies`                    | Cookie notice + consent reset                                                                             |
| `/legal/terms`                      | Terms of use                                                                                              |
| `/legal/accessibility`              | Accessibility statement                                                                                   |
| `/debug` (dev-only)                 | Diagnostics panel; Original/Improved/Realism V2 A/B                                                       |
| `/debug/symphony-assets` (dev-only) | Pack BPM/bars/license audit; missing WAV placeholders; misaligned BPM/bars                                |
| `/debug/calibration` (dev-only)     | Road-test calibration lab: capture/replay traces, Current vs V2, Dynamic vs Legacy                        |

**Header menu hierarchy (desktop dropdowns + mobile hamburger accordion):**

- **Explore** → Explore, Demo
- **Sounds** → Sounds, Studio, Garage
- **About** → Story, Science
- Top-level: Drive, Pricing, Settings (plus Home in the mobile sheet)

Selecting a submenu item closes the desktop dropdown and the mobile sheet. Bottom chrome remains Drive · Explore · Studio · Garage for one-tap access while driving.

Site footer (`SiteFooter`) and cookie consent bar (`CookieConsent`) render from the root layout. Operator details live in `src/lib/legal/operator.ts` (replace PLACEHOLDERs before public DE/EU launch).

**Account auth:** magic link and Google OAuth create an ELCAMOSO account session (HttpOnly cookie). Tesla Fleet OAuth is separate and must not be confused with account sign-in. Google secrets: `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_REDIRECT_URI` (server-only; see `docs/account-google-oauth.md`).

Root layout (`__root.tsx`) renders `<Outlet />` and global providers/Toaster. No `_app/index.tsx` or `_authenticated/index.tsx` should duplicate `/`.

---

## 8. UI/UX Conventions

### 8.1 Language

- Use "Sound Profile", "Drive Mode", "Motion".
- Avoid: oscillator, gain routing, LFO, patch, VST, amplitude.
- Replace em-dash (—) with hyphens or colons throughout the app.
- Tone: calm, premium, confident, minimal.

### 8.2 Typography

- Headings: Outfit (geometric sans), wide tracking.
- Body: Outfit or system sans.
- Wordmark: `E L C A M O S O` spaced with wide tracking.

### 8.3 Color

- Background: #000000 / #0A0A0A.
- Surface: #121212, #1A1A1A.
- Foreground: #F5F5F7.
- Muted: #8A8A8A.
- Accent: extremely restrained; use white or subtle opacity shifts.
- Error: soft red only when necessary.
- Iconography: use restrained, single-colour outline SVGs for interface icons, inheriting the surrounding colour. Keep brand marks and the O))) Smiles/distance symbols. Keep seasonal brand colours within their badges, but do not use platform emoji as interface icons or in generated card text. Label the control and hide decorative icons from assistive technology.

### 8.4 Motion

- Loader: O ))) radiates outward on load.
- Drive indicator: subtle, never frantic.
- Respect `prefers-reduced-motion` and the user's reduced-motion setting.

### 8.5 Mobile-First

- Portrait orientation priority.
- Large touch targets.
- Bottom sheets for selectors and mixers.
- Swipeable cards for profile browsing.
- Persistent mini-player could be added for quick control.
- Primary header controls use at least 48 px touch targets. Desktop navigation typography and the brand mark are approximately 10% larger than the previous baseline without increasing visual density in the driving view.
- The home hero stays concise for in-car displays. The product line `Turn motion into sound.` belongs with `Choose your experience`, not above the hero headline.
- About begins with `Where it started`, followed by the live-or-later product position.
- World cards do not render decorative placeholder gradients. Reactive energy appears only while a preview is active and must communicate actual motion state.

---

## 9. Technical Stack

- **Framework:** TanStack Start v1 (React 19, Vite 7).
- **Routing:** `@tanstack/react-router`. No `react-router-dom`.
- **Styling:** Tailwind CSS v4 with native CSS `@theme` variables in `src/styles.css`.
- **State:** localStorage settings (schema v6) plus a Drive session singleton (`src/lib/drive/session.ts`) that owns the single `AudioContext`. UI reads snapshots via `useSyncExternalStore`. Switching Sound Profile while Listen / Demo / Drive is already live crossfades on the existing engine (`listenProfile`); do not stack a second `AudioContext`. Snapshot includes `motion` (`MotionEnergy` UI layer), `productStatus`, and `safetyMode` (above ~5 km/h on Drive/Demo).
- **Audio:** Web Audio API. Cabin EQ after layer mix; intensity-band gain ceiling on top of the limiter; idle fade-then-suspend; call ducking on `AudioContext` interrupt. Optional Motion lookahead for Bluetooth. Realism V2 combustion uses sample-rate-aware overlapping pressure tails, DC-blocked excitation with per-cycle jitter and a per-fire noise burst, fixed formant/body resonances, RPM-tracking engine-order resonators, a short decorrelated pipe/cabin impulse, and the shared transient scheduler for shifts (torque cut → thump → reengage bark); it must not expose a raw pitched click train at firing cadence. Load loudness lives on the combustion bus (cruise → full load 12–16 dB); stages before it shape timbre. Worklet readiness is tracked per AudioContext. Worklet AudioParams must use finite reads (zero is valid). Architecture contract v1 separates flat-plane V8 (code 6) from single (code 5); see `src/lib/sound/realism/v2/architecture-contract.ts`. Profile `supportRatios`/`supportWeights` are optional crank-order bands gated by `VITE_COMBUSTION_PROFILE_ORDER_BANDS` (default off). Explicit cylinder/collector topology for Muscle V8 and Race Car is opt-in via `VITE_COMBUSTION_TOPOLOGY_PILOT` (default off; see `docs/audio/engine-sim-reference/`). See `docs/AUDIO_REALISM_V2.md`.
- **American Muscle V8 hybrid pilot:** procedural combustion remains continuous and authoritative. Only provenance-complete, license-approved, steady-state recordings may enter its typed bank. Adjacent RPM/load layers use bounded target/source-RPM playback rates and measured linear-amplitude overlap trim; uncovered regions fall back explicitly to procedural sound. Current Engine remains the developer A/B control. See `docs/AMERICAN_V8_HYBRID_PILOT.md`.
- **Chrome:** Mobile bottom nav Drive / Explore / Studio / Garage; Demo under Explore in the header menu, Studio/Garage also under Sounds. Hide BrandNav, bottom nav, and MiniPlayer during Drive safety mode. Active Drive uses `DriveCockpit` with branded Sound/Shift menus (no native OS select chrome). On `/sounds`, selecting a profile must update sticky Listen and live `listenProfile` when audio is already playing.
- Motion: multi-source fusion in `src/lib/motion/sensor-fusion.ts` (GPS, DeviceMotion, phone relay, vehicle telemetry). Delta GPS speed when `GeolocationCoordinates.speed` is null (`src/lib/drive/gps-speed.ts`). Drive context classifier is on-device (`src/lib/drive/context.ts`). `PowertrainSimulator` runs for every virtual-transmission profile on live drives (`virtual_transmission` is FREE); Dynamic Drive (`settings.dynamicDrive` + `dynamic_drive` entitlement, or Demo) unlocks rev-match and the advanced transient tier (`shouldUseDynamicPowertrain`, `dynamicDriveExtrasActive`). Demo motion: `src/lib/drive/demo-physics.ts`. Architecture guide: `docs/DYNAMIC_DRIVE_ARCHITECTURE.md`. Drive traces live in IndexedDB, not the service worker cache.
- **i18n:** EN / DE / RO dictionaries in `src/lib/i18n`, plus metric/imperial units.
- **Auth / Cloud:** ELCAMOSO Cloud Garage backup is unavailable until durable account-bound persistence is implemented. Legacy sync/load handlers are safe no-ops; local portable backup excludes identity, credentials, consent, vehicle data, drive history and device loudness. See `docs/P2_GARAGE_BACKUP_PRIVACY.md`. User-facing name is ELCAMOSO Cloud, never Supabase.
- **Telemetry:** Opt-in Usage Insights via the acknowledged analytics API; crash logs and custom events stay on-device except explicit user-authorized feedback. The legacy browser telemetry sink is retired. Share codes via `createShareFn` / `loadShareFn` (payload URLs are the durable share path).
- **Tests:** Vitest (`npm test`). Audio regression lives under `src/lib/sound/regression/`.
- **PWA:** `public/manifest.webmanifest` plus `public/sw.js` (shell precache). Drive traces are not cached by the worker.

---

### 9.1 Native Companion and Background Journey Capture

- ELCAMOSO stays web-first. Capacitor 8 containers wrap the existing React/TanStack application; native UI must not fork the product.
- Motion acquisition is behind `MotionCaptureProvider`: web is foreground/best-effort, iOS uses supported Core Location background updates, and Android uses a user-started location foreground service.
- Native Silent Capture and Live + Capture continue through ordinary backgrounding/screen lock, persist privacy-safe chunks in app-private storage, and import complete or partial `JourneyTraceV1` records into the existing IndexedDB repository by stable `journeyId`.
- The foreground user action and privacy explanation must precede native permission prompts. The UI offers **Balanced (recommended)** and **High detail** quality modes and shows active duration, quality, sample count, and **Stop & Create Journey** on return.
- iOS: automotive activity, visible background-location indicator, Always authorization, `location` background mode only. Never use silent audio to extend capture.
- Android: `location` foreground-service type, ongoing notification **“ELCAMOSO is capturing this drive”**, and a notification Stop action. Do not start the service from the background. Do not request background location for the normal visible-start flow.
- Latitude/longitude may exist only in the current native/browser location callback and previous in-memory fix used for derivation. Never persist coordinates, routes, destinations, or polylines.
- Native capture may use location-derived motion at reduced detail when continuous IMU is unavailable. Missing intervals are explicit gaps; they are never synthesized.
- Interrupted native captures recover as incomplete journeys with gaps and the user-facing message **“Journey recovered.”** Native completed files are retained until idempotent web import acknowledgement.
- Native architecture, exact IDE steps, platform permissions, limitations, and physical-device matrices live in `docs/NATIVE_COMPANION.md`, `docs/BACKGROUND_CAPTURE_IOS.md`, and `docs/BACKGROUND_CAPTURE_ANDROID.md`.

### 9.2 Capability packaging and production controls

- Product access is capability-based. `FREE` preserves every legacy grant and adds the minimum
  creative loop: essential Engine, one Symphony experience when approved assets exist, Worlds
  sampler, Drive DNA, local Journey history, basic Drive Song, basic sharing, and phone pairing.
- `FREE` includes the virtual transmission for combustion profiles on live drives
  (`virtual_transmission`: PowertrainSimulator gears plus the core shift transients - upshift,
  downshift, drivetrain thump). Rev-match, overrun crackle, turbo breath and shift-feel tuning are
  Dynamic Drive (`dynamic_drive`): Drive+, trial, or Demo. Motion-matched gear shifts must never
  be degraded to upsell; only the extras are gated.
- `DRIVE_PLUS` grants the complete catalog, Fusion, full Journey history, remixes, Drive Reel,
  advanced Studio, premium presets, and future Experience Drops. Existing subscription records are
  never rewritten merely because packaging changes.
- Every Symphony stem requires a per-asset record containing asset id, pack, instrument,
  variation, BPM, key, bars, version, copyright owner, license, source, and commercial-use status.
  Production additionally requires an approved source, asset path, 48 kHz analysis, aligned
  duration, and peak/RMS values. Development synthesis must fail closed in production.
- Web Audio experiences must own and dispose every source, filter, gain, and modulation node.
  The unified lifecycle harness must report zero connected nodes and zero running sources after an
  interpretation is disposed.
- `docs/REQUIREMENTS_TRACEABILITY.md` is the release mapping from each specification item to code,
  automated evidence, a manual gate, or an external dependency. It must be updated with product or
  architecture changes.

## 10. Implementation Rules

- Every `createServerFn` file must be a thin wrapper; runtime helpers go in imported modules or inside handlers.
- Do not import `*.server.ts` files from client components.
- Read `process.env` only inside server-function handlers.
- Protected server functions must be called from components via `useServerFn`, not from public loaders.
- Do not use Node-only packages in server functions (child_process, sharp, canvas, puppeteer, fs.watch).
- Do not set `ssr.external` in `vite.config.ts`.
- Keep all CSS `@import` rules at the top of `src/styles.css`.
- Head metadata: every content route gets its own `head()` with unique title, description, og:title, og:description, og:type, twitter:card.

---

## 11. Quality Checklist for New Features

Before considering a feature complete, verify:

- [ ] It works in portrait mobile viewport.
- [ ] It respects reduced-motion settings.
- [ ] It does not introduce sudden audio spikes (use crossfade/limiter).
- [ ] It does not require forbidden brand motifs.
- [ ] It uses approved terminology.
- [ ] It does not break existing navigation or onboarding flow.
- [ ] Settings are saved/restored correctly with version migration.
- [ ] Build passes and there are no runtime errors in the preview.

---

## 12. Open Opportunities / Roadmap

### Owner-approved 2027 maturity roadmap (2026-12-26)

Implement in priority order, with reviewed changes and independently verified releases. Preserve the standard Drive layout at 1× and existing V8/V10, Ge-Squared, horse/carriage, and aircraft sound signatures. Coffee Machine is a separate profile awaiting its reference recording.

1. **P0 — security and reliability.** Durable session revocation and account deletion, input validation and provider budgets for explicitly optional AI, privacy-safe offline cache, fair non-speed-based Smiles rewards, media provenance/access review, migration and quality gates. Preserve earned rewards; never award additional value for dangerous acceleration or speed. No production promotion before migration and account compatibility have been verified. Production builds verify the migration ledger without applying changes; pending schema changes require separate authorization.
2. **P1 — Quick Start and discovery.** Parked device-specific setup (Tesla browser, phone Bluetooth, audition), verify audio/location/motion, precise GPS recovery and one-tap returning-user experience. Keep the existing safety gates and do not silently revive the disabled public Demo page. Simplify discoverability and Garage, recent/favorite profiles, saved setups, contrast and controls; keep advanced settings available while parked.
3. **P2 — performance and resilience.** Instrument first sound, sensor recovery, long-drive stability and real device memory; optimize versioned on-demand assets/offline caching, durable shared relay/cloud state, and complete native iOS/Android validation. Incremental refactors with audio regression evidence, not a rewrite.
4. **P3 — differentiation and growth.** Extend existing motion-responsive Sound DNA, adaptive journey, Silent Capture → Replay → Drive Song → Share, curated licensed collections and creator experiments. Measure retention/conversion before changing package economics.

P1 Quick Start contract (2026-12-27 candidate): first-run Start Drive or legacy `/onboarding` opens parked setup in Drive, with Tesla browser, phone Bluetooth, or no-GPS audition options. Browser playback status is not proof of car speaker output; the driver can confirm it manually. GPS check returns only accuracy status (good ≤35 m, weak ≤80 m, otherwise unusable), and optional motion check returns only capability/reading status. No raw sensor samples or coordinates are retained by setup. Existing short audio example is bounded and not a Drive session. Only explicit parked consent and a real Start initiate the real motion path, with existing intense/capture gates preserved. Returning users retain the standard layout and selected sound; Quick Start remains accessible from parked help or GPS recovery. No automatic demo-motion fallback, global Demo re-enable, protected audio changes or entitlement bypass.

Proposed acceptance targets: first sound within 10 seconds on a supported device, more than 95% successful starts where usable GPS exists, safe recovery from sensor loss, 30-minute stable playback, no regression in owner-protected sound profiles. These are goals, not measured current performance.


Shipped on the current app (session spine first):

1. Multi-source sensor fusion (GPS + DeviceMotion + phone relay + optional Tesla Fleet Telemetry). Architecture: `docs/DYNAMIC_DRIVE_ARCHITECTURE.md`, Tesla onboarding: `docs/dynamic-drive/tesla-telemetry.md`.
2. Shared Drive sessions (Tesla display ↔ phone relay WebSocket).
3. Virtual powertrain (`PowertrainSimulator`) and Dynamic Drive synth when enabled.
4. Media Session; screen wake lock for live Drive (re-acquired on resume); Drive visibility hide grace (~2.8 s) before idle suspend; call ducking.
5. IndexedDB drive traces, replay, and 15 s render-to-audio clips.
6. Auto Sound Profile rules (speed band, hour, drive minutes).
7. Virtual-transmission gear shifts for every user (simulator on live drives; legacy `computeDriveState` fallback shifts at road speeds from physically scaled personality ratios) plus Dynamic Drive transients (scheduler: probability, cooldown, variant pools, aspiration gates — see `docs/dynamic-drive-transients.md`) in both the Current and Realism V2 engines; the full transient tier is Drive+ / trial / Demo.
8. Persistent mini-player, Sounds search/cards/A/B/packs, Studio undo and presets.
9. EN/DE/RO, units, settings search, restore recommended, a11y focus and 44 px sliders.
10. Opt-in ELCAMOSO Cloud sync, prompt-to-sound recipes, and aggregate-only drive coach (confirm before switching while driving).
11. Audio regression harness, Studio latency/load monitor, opt-in usage insights, and one-tap Studio share links.
12. Motion context classifier, Suggest / Auto / Hold switching, per-profile trigger rules, timed playlists, Studio A/B, takes, and Bluetooth Motion lookahead.

Further polish (Phase 2+):

- Richer drive summaries, 30–60 s mastering WAV, hearing balance, /motion visualizer, passenger loudness lock.
- Push-to-talk voice, structured coach apply, day/night palettes, curated packs, opt-in familiar-route dim.
- Richer conflict resolution than last-write-wins for cloud fields.
- Stronger iOS background audio if Apple exposes it to PWAs.
- Drive history stays local. Any future cloud history feature requires separate explicit consent and a reviewed minimum-data contract; it is not part of Garage backup.

Parked (not PWA-native yet): Group Drive / WebRTC, wearables, live sound map, OBD-II, lock-screen widgets, marketplace, hardware puck.

---

## 13. AI Code Assistant Context

When editing this codebase, remember:

- **The app is a real-time audio synthesis app for EVs.** Every change must consider latency, audio graph lifecycle, and mobile performance.
- **Monochrome premium UI.** Do not add bright colors, gradients, or dashboard clutter unless explicitly requested.
- **Mobile-first.** Test in a narrow viewport.
- **Sound is the hero.** Visuals should support the sound, not distract from it.
- **Safety first.** Audio changes must ramp and limit. Motion permission flows must be clear and respectful.
- **Privacy.** Do not send telemetry or motion data to external services unless the user enables Usage insights. Motion and audio buffers stay on-device.
- **No Supabase references in user-facing copy.** If cloud is enabled, refer to it as ELCAMOSO Cloud.

---

### Promotions (current)

- **Black Friday Special** (`src/lib/billing/drive-special.ts`): 9 Nov 2026 00:00 to exclusive end 28 Nov 2026 00:00 Europe/Berlin (27 Nov 2026 23:59). Landing Start Drive opens Midnight Dark Rave (`fusion-midnight-boost` / menu `genre:darkrave`): 15 min/day Berlin without an account (localStorage), unlimited when signed in until the window ends, then Start Drive falls back to Racing V10. Midnight Dark Rave does not count against the 30-minute Drive the Music cap. Other Drive the Music sounds: signed-in drivers get `DRIVE_MUSIC_PACKAGE_ENTITLEMENTS` for 30 minutes per Berlin day (login required). Drive+ is not included. Purchasers and Founders who already own the music are not capped. Purple banner teaser + **Sign up** (signed-out, EN/DE/RO Registrieren / Înregistrare) or See the sounds (signed-in); when the 15-minute guest allowance expires, a prompt offers Sign up (primary) and Sign in (secondary). Full terms on `/legal/terms#black-friday-special`. Logged-out visitors also keep the separate 7-minute guest trial (`src/lib/guest-trial`), except Midnight Dark Rave uses the 15-minute rule during the window. Independent of the Black Friday Drive the Music 4-month checkout trial (`src/lib/billing/black-friday.ts`).
- **Founders Pack:** 458 seats. Free Founder seats close at `FOUNDER_PAID_UNLIMITED_CUTOVER` (2026-11-09T23:59:59+01:00); those Founders keep Racing V10, American Muscle V8 and GT V8 forever and Drive Unlimited until 27.05.2027. **Purchase** through 27.11.2026 23:59:59 Berlin is a yearly Drive+ or yearly Drive the Music subscription (existing Stripe yearly prices, display €33.60/year — no `STRIPE_PRICE_FOUNDERS_PACK` product). Monthly Drive+ / Drive the Music subscribers can **switch to yearly** of the same package (`subscriptions.update` with proration); a switch in the same window is a Founders Pack purchase (seat cap still 458). That purchase mints a Founder seat, grants Drive Unlimited for 4 months from purchase then falls back to the paid package, and lets the buyer pick 4 catalog sounds (`founder_sound_picks`, migration 0015) that stay forever even after a regular cancellation. A statutory 14-day withdrawal refunds and revokes those Founder perks. Globally free catalog sounds cannot be picked; police-patrol, wild-west-carriage and romanian-85-carriage stay paid and pickable. Founders also receive the Black Friday Special; Unlimited uncaps the 30-minute Drive the Music limit. After sign-in during the BF window, a congratulations modal shows once per account (`users.bf_welcome_seen_at`, migration 0016; localStorage is a cache) with a Founders Pack / pricing CTA.
- **Consumer contracts (Germany):** `/legal/withdrawal` (Widerrufsbelehrung + Muster-Widerrufsformular), checkout immediate-start consent (unticked checkbox, Stripe metadata `immediateStartConsent=1`), `/legal/cancel` plus footer “Cancel contract · Verträge hier kündigen” (§ 312k BGB). Terms §7 (monthly vs yearly termination, 14-day withdrawal) and §11 (German law, CISG excluded, residence-country consumer protections unaffected). This is not legal advice.

---

_Last updated: 2026-11-09 (Sign up CTA, yearly switch, 0016 welcome, German withdrawal/cancel)_

P1 parked navigation/discovery contract (2026-12-27 candidate): primary destinations are Drive, Discover (canonical /sounds), My Garage, and Settings; Explore experiences, Studio, pricing, story/science and legal links remain reachable without changing their original URLs. Drive's existing sound shortcut remains and its cockpit layout, display presets and audio are unchanged. Discover foregrounds search, moods, visible/entitled recommendations, favorite toggles and playable sound rows; the optional sound finder remains available in a collapsed section. Recently played records only successful running audio audition/live Drive profile IDs (not passive selection, demo or silent capture), bounded to 12 on device, no timestamps or cloud sync; clear history and full device reset remove these IDs. Garage and Discover filter unknown/admin-only IDs and respect entitlement gates. Recently updated is a curated list of actual recent refinements, not an invented new-release claim. Advanced interaction is parked only; existing routes and entitlement gates remain intact.

P0 Admin reporting integrity follow-up (2026-12-27 candidate): telemetry reads cannot write/delete or compact; account admin GET must not execute migrations. Usage Insights reports use UTC calendar windows, bounded month-scoped scans, merge raw by event date, and identify partial/unavailable read states and unreconciled legacy daily summaries. Device IDs remain server-side; source timestamp, scope, opt-in and delayed reporting limitations remain visible. Explicit account and Stripe metric semantics distinguish login tickets from online usage, paid checkout from lifetime entitlement and net captured EUR charges from revenue accounting. Preserve intentional admin access auditing, authorization and no-store. Historical reconciliation, durable ingestion/aggregation, and expanded product reporting are separate steps; no production mutation or sound-profile changes.

P1 cabin setups: Settings → Sound offers three user-saved device-local slots (Daily Drive, Weekend Fun, Night Cruise), initially empty. Each stores only explicitly saved master volume and cabin EQ (finite volume 0–1, EQ −12…12 dB). No cloud, location, timestamps, profile or output boost is stored. Apply is explicit, never automatic, and only while parked/idle with no native capture; the authoritative session snapshot is checked again on every click. Replace and remove are explicit, full device reset clears all slots; EN/DE/RO controls. Existing cockpit and engine tuning remain unchanged.

P1 parked catalog preview contract: a locked sound may be auditioned only as an ephemeral, requested preview for at most 20 seconds. The authorized persisted Drive profile remains unchanged. Stop, navigation, hidden page or another session invalidate the preview, including its pending audio startup. Catalog, header and Find preview entry points enforce visibility and duration; advanced comparison does not grant paid Drive access. Existing protected sound signatures are unchanged.


### P2 Usage Insights delivery

Usage Insights remains explicitly opt-in. Its admin-reporting pipeline uses a bounded device-local transactional outbox with immutable batch IDs, matching server acknowledgments and private create-only storage; seven-day expiry and capacity limits prevent unbounded buffering. No arbitrary error text, raw location or private URL paths enter this pipeline. Clear pending local data when opt-out is observed. Use durable bounded quotas, no dashboard GET compaction, and label all reports according to actual opt-in coverage and scan completeness. See `docs/P2_ANALYTICS_DELIVERY.md` for rollout limitations and remaining telemetry work.


### P2 playback quality metrics

Report observed browser audio-engine playback separately for live Drive and parked audition. Require a running non-muted audio context and observed advancing audio clock while the foreground tab has explicit Usage Insights consent; do not infer playback from a mounted cockpit. Periodic bounded duration checkpoints and separate start/end events exclude known admin, simulated Drive, silent capture, replay, and A/B paths. User-created names, waveforms, motion and precise location are never included. Counts are conservative observed rendering segments, not verified physical cabin sound, listener presence or skips. Legacy cockpit measurements remain labeled separately. See `docs/P2_PLAYBACK_METRICS.md`.


### P2 performance baseline and packaged-server safety

The initial landing picture uses one browser-selected format, with AVIF preload only and normal WebP/PNG fallback. Reduced motion never fetches a future hero slide; animated next-slide loading uses the same picture negotiation at low priority after intro reveal. Lazy server-side OG rendering must not initialize WASM dependencies on public navigation. Preserve the existing card layout and font bytes; release checks verify guest SSR and dynamic PNG using an isolated built function. See `docs/P2_PERFORMANCE_BASELINE.md` for measured cold/warm limitations and remaining offline/first-sound work.


### P2 offline preparation

Do not make fresh service-worker activation wait for the full recorded library. Offer an explicit parked offline-package preparation in Settings → Driving, with progress, cancel and retry, locale-aware instructions and active driving/capture lock. The package verifies bounded same-origin hashed client assets and credential-free public canonical shells plus the existing recorded bank list. Never cache real personalized SSR, private/signed/query/range/API responses, or fallback HTML masquerading as static assets. Retain the previous complete shell until a new package succeeds, preserve only known unchanged v91 bank assets on upgrade, and keep normal navigation network-first. Communicate that premium streaming and other features may still require connectivity. See `docs/P2_OFFLINE_PREPARATION.md`.


### P2 range validation and report completeness

Measure first-sound with correct HTTP byte ranges and the unchanged selected sample before altering audio for speed. Usage reports list exact relevant receipt-day partitions under explicit record/page/concurrency caps; display receipt listing coverage without claiming completeness of opt-in population or event-day data. Future durable ledger/aggregate rollout requires a distinct protocol, idempotent transactions and separately approved migration/reconciliation; preserve original historical data and avoid summing distinct users across stores. See `docs/P2_RANGE_AND_REPORT_SCALING.md`.

P2 phone relay resilience: realtime configuration retries after failure, QR/code shown only after both lobby subscriptions ready. Realtime manual fallback is fresh 12 hex characters (not the dedicated legacy WebSocket PIN); QR preferred, short claim expiry remains fixed, bounded retries and offline recovery are explicit. Do not equate transport timeout with expiry; no actual hardware success claim. See `docs/P2_RELAY_RESILIENCE.md`.

P2 native readiness: native shell must use the registered capture bridge and exact approved HTTPS origin; release mode canonical origin only. OS backup-exclusion configuration is not proof of actual restore behavior. Physical device acceptance, signed build and reviewed store disclosures remain separate gates; see `docs/P2_NATIVE_ACCEPTANCE.md`.

### P3 — Journey Memories (local)

The parked Journey library merges trace and summary records by journey ID, using the original trace start time when available. Captures, Drive Songs and recovered/incomplete recordings are clearly distinguished without duplicates. Optional private memory names and favorites are bounded device-local metadata, never included in the Drive Song title, sharing, cloud backup, AI payloads or scoring. Existing retention limits still apply; successful collection reads prune orphaned labels, deletion and settings reset clear labels. Replay/remix/song creation remains explicit and unchanged.

Owner feedback, 2026-12-28: the searchable Sounds header dropdown is an essential quick selection shortcut, available on all standard app headers while driving safety mode is inactive, alongside Discover. Preserve categories, search, entitlement and bounded locked preview behavior; render results on demand. The trigger and its dropdown are exactly horizontally centered at desktop, tablet and phone widths, with balanced navigation zones. No changes to the parked Drive cockpit, display presets or audio.

### Time Machine and Zen Drive signature cockpit (2026-12-28)

These two original gearless profiles retain their independent sound synthesis and existing entitlements. Time Machine uses a warm flux bed, rising glass-like shimmer, motion-responsive clock escapement and an occasional bounded genuine pull-away whoosh, not a goal, countdown or prompt to accelerate. Zen Drive uses long, gently varying wind and breath-like resonances with rare soft inharmonic chimes, not a repeated melody or a meditation instruction. Their actual Drive cockpits use distinct chronograph and quiet-horizon instruments, qualitative sound-character captions rather than simulated gear paddles or racing zones, large genuine road speed when available, and existing Stop and volume controls. Time Machine's themed light-speed fraction remains secondary to road speed. Stale/unavailable motion stays explicitly unavailable. The New Year edition subtitle is decorative and automatically expires after Jan 3, 2027 (Berlin). No changes to unrelated sounds, guest preview duration, pricing, rewards, GPS, or shared media.

### Time Machine · Journey Through the Eras — separate listening prototype

The new gearless composite (`time-machine-eras`) uses the six existing ELCAMOSO profiles as source engines in a single motion-driven chronological journey. The years are fictional experience markers, not model-year or speed claims: 1700 Autumn Romanian Carriage, 1978 Trabant, 1985 V8, 2000 V10, 2026 Rocket Car, 2050 UFO. Illustrative bands at 15/25/35/45/55 km/h have hysteresis and dwell, adjacent transitions blend for 2.4 seconds with an original temporal air sweep, and normal deceleration travels backward. A steady moving journey can progress without increasing speed. No rewards, targets, extra user actions, sound-bank changes, entitlement bypass or new media. The real speed and Stop remain clear, and the chronograph shows the audible simulated era. Original Time Machine, Zen Drive and source sounds remain selectable and unmodified by this new variant.
