# Time Machine — Journey Through the Eras

A separate prototype based on #79, rather than replacing Time Machine. The author-selected fictional eras reuse six existing ELCAMOSO source engines, in order; no music, audio copying from external sources or new public audio. Existing audio assets and source profile definitions are unchanged.

| Era | Source profile | Approximate speed band |
| --- | --- | --- |
| 1700 · Autumn | Romanian '85 Carriage | 0–15 km/h |
| 1978 | Trabant | 15–25 km/h |
| 1985 | American Muscle V8 | 25–35 km/h |
| 2000 | Racing V10 | 35–45 km/h |
| 2026 | Rocket Car | 45–55 km/h |
| 2050 · Future | UFO | 55+ km/h |

The era director has 2.5 km/h hysteresis and 1.6 s dwell; only adjacent eras advance, 2.4 s overlapping linear fades plus restrained non-musical temporal noise sweep. At moderate steady moving speeds, the eras can progress every 14 s without any increase in speed. Braking/sufficient slowing resets chronological cruise progression. No prompts, targets, rewards or flashing. A lane owns its own source-specific state and uses the existing profile, drivetrain, renderer and local media. The parent retains its own selected profile, account and playback analytics state, master volume, output safety and EQ. During an incoming bank startup, the outgoing lane keeps playing. A busy transition cannot spawn another lane; retired live graphs are disposed without closing the parent context. Standalone V8/V10/horse/rocket/UFO/Trabant are not edited. V8's startup sound is suppressed within the composite only, so a moving era transition does not play an ignition chime. Offline simulation retires scheduled nodes after rendering, rather than disconnecting past portions of the trace before rendering.

The chronograph displays the currently audible fictional era and next era during a transition, with road speed and Stop prominent. Existing Time Machine artwork reused, no new static assets. Standard guest preview duration and Drive+ access remain unchanged.

## Technical listening sample

Actual 93 s Chromium AudioContext/MediaRecorder simulation at parent master volume 0.7, sampled all six forward and backward in order (0,1,2,3,4,5,4,3,2,1,0). At 20/30/40/50/60 km/h the corresponding settled voice changed near 13/23/33/43/53 s, then returned to carriage around 84 s. Overall decoded PCM had no non-finite or clipped samples. Integrated MP3 loudness approximately -17.6 LUFS, true peak -2.6 dBFS; settled phase RMS carriage -18.3, Trabant -18.0, V8 -18.9, V10 -19.1, Rocket -20.2, UFO -22.2 dBFS. Final engine resource diagnostics after release: no active context or source strategies. These measurements do not certify physical Tesla hardware, real-car listening quality or actual driver behavior.

A separate 39 s steady-motion browser probe traversed all six eras with no missing static audio requests. The standalone harness returned HTTP 404 only for the app API `/api/sound-assets/manifest`, which is not served in this isolated Vite fixture; the actual app-entry browser tests use the full application server.
