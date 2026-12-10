# Snowmobile loop bank (snowmobile-v1)

Pre-rendered, exactly periodic loops crossfaded by rpm and load at runtime (the Coyote V8
approach), instead of the former live layered synthesis (4 oscillators + noise chains + spawned
impact nodes). The live strategy in `realism/strategies-extra.ts` is unchanged and is the
automatic fallback when the bank cannot load.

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
