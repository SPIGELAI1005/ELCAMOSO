# Snowmobile loop bank (snowmobile-v1)

Pre-rendered, exactly periodic loops crossfaded by rpm and load at runtime (the Coyote V8
approach), instead of the former live layered synthesis (4 oscillators + noise chains + spawned
impact nodes). The live strategy in `realism/strategies-extra.ts` is the automatic fallback
when the bank cannot load.

## Provenance and licences

Every sound in the bank is procedurally synthesised by `scripts/sound/snowmobile_bank.py`
(numpy / scipy, fixed seeds). **No recordings, no third-party audio, no samples**: nothing
here carries a licence or attribution obligation. Regenerate with:

    python3 scripts/sound/snowmobile_bank.py public/sample-packs/recorded/snowmobile-v1 \
      --json src/lib/sound/snowmobile/snowmobile-v1-bank.json

## Reference behaviour used for the model

- CVT: the primary clutch engages at a spring-preload rpm; the belt then stays in low ratio
  until engine speed produces enough flyweight force, after which the transmission shifts and
  holds the engine at the power peak while speed rises.
  Source: SnoWest, "Snowmobile clutch basics" (https://www.snowest.com/2014/07/snowmobile-clutch-basics).
- Two-stroke twin: 2 firings per crank revolution (even 180 degree firing), so firing rate =
  rpm / 30 Hz; tuned expansion chamber (direct pulse + negative scavenging reflection + weaker
  positive reflection) gives the ringing two-stroke tone; idle is lopey ("four-stroking").
- Track lug pitch ~2.52 in (0.064 m): lug rate = speed / 0.064 m. The typical rpm numbers
  (idle ~1,900, engagement ~3,700, power band ~8,000) are generic two-stroke 600-800 cc values,
  not a specific sled model.

## December 2026 mix revision

The twin keeps the same crank timing and CVT control model. The revised bank gives the
cylinders a clearer contrast and replaces the narrow midrange emphasis with wider
low-mid exhaust body. Cruise is softer than the loaded note; track and snow sit further
behind the engine, and the clutch grab is quieter and less sharp. The fallback is unchanged.

For an A/B, use the same `scripts/render-snowmobile-preview.mjs` settings before and after
regenerating the bank. Verify the loop-bank backend is active and compare at the same volume:
listen for idle pulse, clutch grab, held pitch under acceleration, and the return to idle.

## Speed progression for EV playback

The audio deliberately opens the simulated pull band gradually rather than holding full
power-band rpm from launch. At full demand it is approximately 4,800 rpm at 25 km/h,
6,450 at 60 km/h, and 7,870 at 90 km/h. At steady speed it blends back to the light-load
bank with a small, bounded variation in rpm; it does not add a master-volume boost.
The clutch slip and overrun remain separate. Use `SNOW_SCENARIO=progressive-drive` for
a repeatable test with a 30 km/h cruise, a pull to 90 km/h, and a lift to idle.

## Clutch take-up

The profile has no stepped gear shifts. The launch cue is a quiet, roughly 145 ms
noise-based clutch contact and housing thud, without a pitched sweep. Engine rpm
sags smoothly by a small amount under the short belt load. The live fallback uses
less tonal belt whine.
