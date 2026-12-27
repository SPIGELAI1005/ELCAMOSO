# Caravan Carriage

**Profile ID:** `caravan-carriage`  
**Portfolio category:** Heritage  
**Technical family:** environmental  
**Drivetrain mode:** `continuous`

A new catalog identity with its own name, description and hero still. The carriage audio engine, samples, gait and wheel behaviour are reused unchanged from `romanian-85-carriage`. This is not the planned carriage-sound upgrade.

## Street calls

Occasional Romanian scrap-collector cries. Exact text:

- Woman: Fiare vechi. Fiare vechi luăm
- Man: Fiare vechi, frigidere vechi, calorifere, electronice luăm


This profile is **admin-only** for the live test: signed-in admins (the same requireAdmin check as /admin and RUMOSO) can see and play it; everyone else does not see it in Sounds, Symphony, Drive pickers, search, sitemap or public catalog counts, and `/drive?sound=caravan-carriage` falls back to the default profile.

The runtime overlays are cuts from George’s Suno Pro song “Fiare Vechi” (https://suno.com/s/MvPhIM4SdV2EY0rr), using new URLs `public/sample-packs/caravan-carriage/fiare-vechi-woman-pro.m4a` and `fiare-vechi-man-pro.m4a`. A pitched bed/drone under the vocals starts about 2.4 s into the source and remains under later phrases; a 0.7 s drone-only gap in the man's first take was cut out so the voice stays continuous. The clips have not been checked by ear. The Piper v2 fallback remains in `assets/caravan-carriage/fiare-vechi-*-piper-v2.*` but is not used at runtime. This profile stays admin-only until George has listened and approved a merge.

The first cry (the woman) starts 2–4 s after speed first stays above 20 km/h, so a brief spike does not trigger it. After that, cries alternate woman / man / woman / man about every 30 s, measured start to start, with about ±3 s of jitter. If a clip is longer than the gap, the next start waits until the clip ends plus 2 s, so they never overlap. If speed drops below about 17 km/h the schedule pauses; a playing clip is left to finish (no cut-off). When speed goes back above 20 km/h, the next voice resumes after another 2–4 s. Speed comes from the same GPS / Tesla / simulator source as other Drive features.

v2 is sung and shouted: held vowels last 0.65–1.45 s, with a chant contour (rise on *Fiaaa*, high hold on *re*, falling fourth on *vechiii*, long fall on *luaaam*). The woman is formant-shifted Mihai around D♯4; the man is lower and rougher around D♯3. There was no commercially licensed official female Romanian Piper voice. TTS may sound robotic, and the takes have not been checked by ear. The earlier shorter takes are kept as `assets/caravan-carriage/fiare-vechi-*-v1.*`.
