#!/usr/bin/env python3
"""
Offline renderer for the Snowmobile loop bank ("snowmobile-v1").

Same architecture as the Coyote V8 bank (PR #29): a few pre-rendered, exactly periodic loops
crossfaded by RPM and load at runtime, instead of live synthesis. Everything here is
procedural (no recordings, no third-party audio): nothing in the bank needs a licence.

Model (parallel-twin two-stroke snowmobile, tuned expansion chamber + silencer):
  * even 180 degree firing: 4 firings per 720-degree "cycle" (two crank revolutions),
    event rate = rpm / 30 Hz. Each firing is an exhaust blowdown pulse (two one-pole
    stages) into its own expansion-chamber model: direct pulse, negative reflection from
    the diffuser (scavenging wave) and a weaker positive reflection from the baffle cone.
    The reflections give the ringing, buzzy two-stroke tone.
  * the two cylinders have slightly different pipe lengths, arrival offsets and strength,
    so the pulse train is not perfectly even.
  * silencer / body: a few fixed resonances, low-pass (closed throttle is more muffled),
    high-pass, and a soft saturator (on load).
  * combustion rasp (gated high band), intake roar from the air box, light piston/rod tick.
  * three loads: light (part throttle / cruise), on (pull), over (closed throttle with the
    CVT back-driving the engine: weak, hollow, irregular).
  * low rpm (idle / clutch-slip points, below ALIGNED_FROM_RPM): lopey "four-stroking"
    burble, missing and weak firings, own random sequence per loop.
  * from ALIGNED_FROM_RPM up every loop holds the same VAR_PERIOD cycles with one shared
    variation sequence and crank-synchronous noise, so the runtime can start neighbours on
    the same crank angle (coherent crossfade), exactly like the Coyote bank.
  * speed beds (3 loops): track lugs slapping the snow (rate = speed / lug pitch), slide
    rail friction band, snow hiss, wind, sprocket / chain-case whine (tone proportional to
    speed) and sparse snow crunch. The tone and lug rates are integer cycles per loop.
  * one-shots: CVT clutch engagement (short belt contacts + thud) and three overrun crackles.

Every loop is rendered on a circular buffer with static filters (frequency domain), so it is
exactly periodic. Loops are stored with copies of their own tail / head (MARGIN_S) so the
loop stays seamless whatever the AAC priming delay.

Output: one mono AAC (.m4a) + JSON map.
Usage: python3 scripts/sound/snowmobile_bank.py <out_dir> [--json PATH] [--wav-dir DIR]
  (repo: public/sample-packs/recorded/snowmobile-v1 --json src/lib/sound/snowmobile/snowmobile-v1-bank.json)
"""
from __future__ import annotations

import json
import math
import os
import subprocess
import sys

import numpy as np
from scipy import signal as sps

SR = 48000
RPM_POINTS = [1900, 2700, 3500, 4300, 5200, 6200, 7200, 8200]
ALIGNED_FROM_RPM = 3500
VAR_PERIOD = 32          # cycles per aligned loop (shared variation sequence)
IDLE_CYCLES = 24         # cycles per unaligned (idle / slip) loop
LOADS = ["light", "on", "over"]
BED_SPEEDS = [20, 55, 110]
LUG_PITCH_M = 0.064      # 2.52 in track lug pitch
MARGIN_S = 0.1
VERSION = "snowmobile-v1"
BANK_FILE = "snowmobile_v1_bank.m4a"
FILE_GAIN_DB = -2.5

# target loop rms (dBFS before the file gain): rpm -> dB, linear interpolation
RMS_DB = {
    "on": [(1900, -24.0), (2700, -22.5), (3500, -20.5), (5200, -18.0), (6200, -17.0), (8200, -15.5)],
    "light": [(1900, -24.5), (3500, -23.5), (5200, -21.5), (8200, -19.0)],
    "over": [(1900, -29.0), (3500, -29.5), (5200, -27.5), (8200, -25.0)],
}
# Track texture should stay behind the motor, even at fast steady cruise.
BED_RMS_DB = [(20, -36.0), (55, -32.0), (110, -27.0)]


def db(x: float) -> float:
    return 20 * math.log10(max(1e-12, x))


def rms(x: np.ndarray) -> float:
    return float(np.sqrt(np.mean(np.square(x)) + 1e-20))


def interp_db(table, x):
    xs = [p[0] for p in table]
    ys = [p[1] for p in table]
    return float(np.interp(x, xs, ys))


def smoothstep(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def freqs(n):
    return np.fft.rfftfreq(n, 1 / SR)


def lp_resp(f, fc, order=2):
    return 1 / np.sqrt(1 + (f / fc) ** (2 * order))


def hp_resp(f, fc, order=2):
    r = (f / fc) ** (2 * order)
    return np.sqrt(r / (1 + r))


def peak_resp(f, f0, q, gain_db):
    g = 10 ** (gain_db / 20) - 1
    x = (f / f0 - f0 / np.maximum(f, 1e-3)) * q
    return 1 + g / (1 + x * x)


def bp_resp(f, lo, hi, order=2):
    return hp_resp(f, lo, order) * lp_resp(f, hi, order)


def min_phase(mag, n):
    full = np.concatenate([mag, mag[-2:0:-1]]) if n % 2 == 0 else np.concatenate([mag, mag[:0:-1]])
    logm = np.log(np.maximum(full, 1e-9))
    cep = np.fft.ifft(logm).real
    w = np.zeros(n)
    w[0] = 1
    w[1:(n + 1) // 2] = 2
    if n % 2 == 0:
        w[n // 2] = 1
    spec = np.exp(np.fft.fft(cep * w))
    return spec[: n // 2 + 1]


def shape(x, mag):
    """Circular filtering with a minimum-phase version of mag."""
    n = len(x)
    return np.fft.irfft(np.fft.rfft(x) * min_phase(mag, n), n)


def crank_noise(n, variant, nev=VAR_PERIOD * 4):
    """White noise defined on crank angle: same noise at every aligned rpm, stretched to n."""
    m = nev * 512
    table = np.random.default_rng(7100 + variant).standard_normal(m)
    pos = np.arange(n) * (m / n)
    i = np.floor(pos).astype(np.int64)
    fr = pos - i
    y = table[i % m] * (1 - fr) + table[(i + 1) % m] * fr
    return y / (np.std(y) + 1e-12)


def circ_add_env(env, i0, shape_vec, amp):
    n = len(env)
    idx = (i0 + np.arange(len(shape_vec))) % n
    np.add.at(env, idx, amp * shape_vec)


# ----------------------------------------------------------------------------- engine

def render_engine(rpm_nom: int, kind: str):
    aligned = rpm_nom >= ALIGNED_FROM_RPM
    ncyc = VAR_PERIOD if aligned else IDLE_CYCLES
    n = int(round(ncyc * 120 * SR / rpm_nom))
    rpm = ncyc * 120 * SR / n
    nev = ncyc * 4
    f = freqs(n)
    w = 2 * np.pi * f
    x = float(np.clip((rpm - 1900) / (8200 - 1900), 0, 1))
    rng = np.random.default_rng(1000 if aligned else 5000 + rpm_nom)  # same events for every load of a point
    z_amp = rng.standard_normal(nev)
    z_jit = rng.standard_normal(nev)
    u_weak = rng.random(nev)
    u_skip = rng.random(nev)

    base = {"on": 1.0, "light": 0.5, "over": 0.15}[kind]
    depth = {"on": 0.05 + 0.10 * (1 - x), "light": 0.13 - 0.06 * x, "over": 0.28}[kind]
    # four-stroking: weak or missing firings at low rpm / light load (the two-stroke burble)
    p4 = {"on": 0.0, "light": 0.5 * float(smoothstep(1 - (rpm - 1900) / 2800)), "over": 0.18}[kind]
    if kind == "on" and rpm < 3000:
        p4 = 0.12  # revving free at the clutch slip point still gurgles a little
    jit_s = {"on": 0.00003, "light": 0.00006, "over": 0.00012}[kind] * (1.5 - x)
    ev_t = np.arange(nev) / nev * n / SR
    cyl = np.arange(nev) % 2
    amp = base * (1 + depth * z_amp)
    weak = u_weak < p4
    amp = np.where(weak, amp * 0.22, amp)
    # the charge that was not burnt shows up in the next firing of the other cylinder
    amp = np.where(np.roll(weak, 1), amp * 1.28, amp)
    amp = np.where(u_skip < p4 * 0.25, amp * 0.06, amp)
    # An audible difference between the two pipes exposes the crank-rate component
    # beneath the firing-rate buzz. Keep the crank grid shared across rpm/load loops.
    cyl_trim = {"on": 0.86, "light": 0.79, "over": 0.82}[kind]
    amp *= np.where(cyl == 1, cyl_trim, 1.0)
    ev_t = ev_t + jit_s * z_jit + np.where(cyl == 1, 0.00016, 0.0)

    tau = {"on": 0.00014, "light": 0.0002, "over": 0.00034}[kind]
    rho1 = {"on": 0.62, "light": 0.50, "over": 0.30}[kind]
    rho2 = {"on": 0.28, "light": 0.22, "over": 0.10}[kind]
    pulse = 1 / (1 + 1j * w * tau) ** 2
    spec = np.zeros(len(f), dtype=complex)
    for c in (0, 1):
        sel = cyl == c
        s = np.zeros(len(f), dtype=complex)
        for t0, a in zip(ev_t[sel], amp[sel]):
            s += a * np.exp(-1j * w * t0)
        t1 = 0.0031 * (1 + 0.035 * c)
        t2 = 0.0054 * (1 + 0.035 * c)
        pipe = 1 - rho1 * np.exp(-1j * w * t1) + rho2 * np.exp(-1j * w * t2)
        spec += s * pulse * pipe
    # body resonances, silencer low-pass, radiation high-pass (minimum phase magnitude)
    lp_hz = {"on": 2500, "light": 1640, "over": 1080}[kind]
    body_hz = 155 + 65 * x
    # Broad body gives the twin some weight on small speakers without piling up
    # one narrow midrange note as the CVT holds rpm. Loaded pipe keeps its bite.
    mag = (
        peak_resp(f, body_hz, 0.95, {"on": 5.2, "light": 6.5, "over": 4.5}[kind])
        * peak_resp(f, 520, 1.8, {"on": -1.5, "light": -3.2, "over": -1.0}[kind])
        * peak_resp(f, 1050, 1.35, {"on": 1.6, "light": -1.0, "over": -2.0}[kind])
        * lp_resp(f, lp_hz, 2)
        * hp_resp(f, 54, 2)
    )
    exhaust = np.fft.irfft(spec, n)
    exhaust = shape(exhaust, mag)
    e_rms = rms(exhaust)

    # combustion rasp: high band, gated by each firing
    env = np.zeros(n)
    L = int(0.008 * SR)
    tt = np.arange(L) / SR
    sh = np.exp(-tt / 0.0012)
    for t0, a in zip(ev_t, amp):
        circ_add_env(env, int(round(t0 * SR)), sh, abs(a))
    cn = crank_noise(n, 1) if aligned else rng.standard_normal(n)
    rasp = shape(cn * env, bp_resp(f, 1450, 3700, 2))
    rasp *= {"on": 0.22 + 0.05 * x, "light": 0.07, "over": 0.025}[kind] * e_rms / (rms(rasp) + 1e-12)

    # intake roar (air box): band noise, half steady, half pulsed
    env2 = np.zeros(n)
    sh2 = np.exp(-np.arange(int(0.012 * SR)) / SR / 0.004)
    for t0, a in zip(ev_t, amp):
        circ_add_env(env2, int(round(t0 * SR)), sh2, abs(a))
    cn2 = crank_noise(n, 2) if aligned else rng.standard_normal(n)
    intake = shape(cn2 * (0.5 + 0.5 * env2 / (np.max(env2) + 1e-9)), bp_resp(f, 190, 1250, 2))
    intake *= {"on": 0.43, "light": 0.19, "over": 0.10}[kind] * e_rms / (rms(intake) + 1e-12)

    # light piston / rod tick, once per revolution (2 per cycle)
    tick = np.zeros(n)
    sh3 = np.exp(-np.arange(int(0.004 * SR)) / SR / 0.0006)
    cn3 = crank_noise(n, 3) if aligned else rng.standard_normal(n)
    for k in range(ncyc * 2):
        i0 = int(round(k / (ncyc * 2) * n))
        circ_add_env(tick, i0, sh3, 1.0 + 0.3 * rng.standard_normal())
    tick = shape(cn3 * tick, bp_resp(f, 1500, 5200, 2))
    tick *= {"on": 0.05, "light": 0.08, "over": 0.10}[kind] * e_rms / (rms(tick) + 1e-12)

    y = exhaust + rasp + intake + tick
    drive = {"on": 1.25, "light": 1.0, "over": 0.8}[kind]
    y = np.tanh(drive * y / (3 * rms(y)))
    y -= np.mean(y)
    y *= 10 ** (interp_db(RMS_DB[kind], rpm_nom) / 20) / rms(y)
    return y, rpm, ncyc


# ----------------------------------------------------------------------------- beds

def render_bed(kmh: float):
    v = kmh / 3.6
    f_l = v / LUG_PITCH_M
    k = int(round(f_l * 2.5))
    n = int(round(k / f_l * SR))
    f = freqs(n)
    rng = np.random.default_rng(900 + int(kmh))
    t = np.arange(n) / SR
    dur = n / SR

    # track lugs on snow: pulse train at the lug rate, noisy bursts, jittered
    env = np.zeros(n)
    sh = np.exp(-np.arange(int(0.01 * SR)) / SR / 0.0016)
    for i in range(k):
        t0 = i / f_l + rng.normal(0, 0.00015)
        circ_add_env(env, int(round(t0 * SR)), sh, max(0.2, 1 + 0.3 * rng.standard_normal()))
    lug = shape(rng.standard_normal(n) * env, bp_resp(f, 200, 1900, 2))
    # slide rail friction: mid-high band, slowly breathing
    breath = 1 + 0.35 * np.sin(2 * np.pi * round(3 * dur) / dur * t + 0.7) + 0.2 * np.sin(2 * np.pi * round(7.3 * dur) / dur * t + 2.1)
    slide = shape(rng.standard_normal(n), bp_resp(f, 1500, 4800, 2)) * breath
    hiss = shape(rng.standard_normal(n), bp_resp(f, 3500, 9500, 2))
    wind = shape(rng.standard_normal(n), lp_resp(f, 480, 2) * hp_resp(f, 40, 2))
    # sprocket / chain case whine: tone proportional to speed, integer cycles per loop
    f_w = 18.0 * kmh
    cycles_w = max(1, int(round(f_w * dur)))
    f_w = cycles_w / dur
    wob = 0.004 * np.sin(2 * np.pi * round(2 * dur) / dur * t)
    ph = 2 * np.pi * f_w * t + 6 * wob
    whine = np.sin(ph) + 0.45 * np.sin(2 * ph + 0.4) + 0.2 * np.sin(3 * ph + 1.1)
    whine *= 0.8 + 0.2 * np.sin(2 * np.pi * round(5 * dur) / dur * t)
    # snow crunch: sparse short clicks
    crunch = np.zeros(n)
    dens = 6 + 0.35 * kmh
    for _ in range(int(dens * dur)):
        i0 = int(rng.integers(0, n))
        shc = np.exp(-np.arange(int(0.004 * SR)) / SR / 0.0007) * rng.standard_normal(int(0.004 * SR))
        circ_add_env(crunch, i0, shc, float(np.exp(rng.normal(0, 0.6))))
    crunch = shape(crunch, hp_resp(f, 1800, 2) * lp_resp(f, 7500, 2))
    parts = [
        (lug, 0.50), (slide, 0.18), (hiss, 0.17), (wind, 0.13 * (kmh / 55) ** 0.8),
        (whine, 0.032), (crunch, 0.085),
    ]
    y = sum(p * (g / (rms(p) + 1e-12)) for p, g in parts)
    y -= np.mean(y)
    y *= 10 ** (interp_db(BED_RMS_DB, kmh) / 20) / rms(y)
    return y, n, k, f_l, f_w


# ----------------------------------------------------------------------------- one-shots

def oneshot_engage(variant: int):
    """Dry CVT belt take-up: two unequal contacts and a quickly damped housing thud."""
    rng = np.random.default_rng(3300 + variant)
    n = int(0.7 * SR)  # Keep the existing bank offsets and leave a silent tail.
    t = np.arange(n) / SR

    def contact(lo, hi, attack, decay):
        # Fixed, broad bands of noise: no pitched oscillator, chirp, or frequency sweep.
        sos = sps.butter(2, [lo, hi], btype="bandpass", fs=SR, output="sos")
        noise = sps.sosfilt(sos, rng.standard_normal(n))
        hit = noise * (1 - np.exp(-t / attack)) * np.exp(-t / decay)
        return hit / (np.max(np.abs(hit)) + 1e-12)

    body = contact(95, 550, 0.0035, 0.022)
    belt = contact(340, 1250, 0.0015, 0.010)
    settle = contact(130, 780, 0.0025, 0.014)
    delay = round((0.015 if variant == 1 else 0.022) * SR)
    y = 0.75 * body + 0.28 * belt
    y[delay:] += 0.24 * settle[:-delay]
    y *= 1 - smoothstep((t - 0.100) / 0.045)
    return y / np.max(np.abs(y)) * 10 ** (-16 / 20), 0


def oneshot_crackle(variant: int):
    """Overrun crackle: a few pressure pops through the expansion chamber and silencer."""
    rng = np.random.default_rng(4400 + variant)
    n = int(0.42 * SR)
    x = np.zeros(n)
    t = 0.01
    count = [4, 5, 3][variant - 1]
    for k in range(count):
        i0 = int(t * SR)
        L = int(0.012 * SR)
        tt = np.arange(L) / SR
        imp = (1 - np.exp(-tt / 0.0003)) * np.exp(-tt / 0.0022) * (0.6 + 0.4 * rng.random())
        imp += 0.5 * rng.standard_normal(L) * np.exp(-tt / 0.0012)
        x[i0:i0 + L] += imp * (0.85 ** k) * (0.7 + 0.5 * rng.random())
        t += 0.028 + 0.05 * rng.random()
    f = freqs(n)
    w = 2 * np.pi * f
    spec = np.fft.rfft(x)
    pipe = 1 - 0.5 * np.exp(-1j * w * 0.0031) + 0.2 * np.exp(-1j * w * 0.0054)
    y = np.fft.irfft(spec * pipe, n)
    y = shape(y, peak_resp(f, 215, 2.0, 5) * peak_resp(f, 520, 3.0, 3) * lp_resp(f, 2200, 2) * hp_resp(f, 60, 2))
    y = np.tanh(1.5 * y / (3 * rms(y)))
    tt = np.arange(n) / SR
    y *= 1 - smoothstep((tt - 0.37) / 0.05)
    return y / np.max(np.abs(y)) * 10 ** (-9 / 20), 0


def write_wav(path, x):
    import wave
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2").tobytes()
    with wave.open(path, "wb") as wv:
        wv.setnchannels(1)
        wv.setsampwidth(2)
        wv.setframerate(SR)
        wv.writeframes(pcm)


def _at_crank(sig, ncyc, cyc):
    n = len(sig)
    pos = np.mod(cyc, ncyc) / ncyc * n
    i = np.floor(pos).astype(np.int64)
    fr = pos - i
    return sig[i % n] * (1 - fr) + sig[(i + 1) % n] * fr


def gap_correlations(raw):
    out = {}
    pts = [r for r in RPM_POINTS if r >= ALIGNED_FROM_RPM]
    for a, b in zip(pts, pts[1:]):
        mid = math.sqrt(a * b)
        cyc = np.arange(SR) / SR * mid / 120.0 + 0.137
        entry = {}
        for kind in LOADS:
            sa, _, na = raw[(a, kind)]
            sb, _, nb = raw[(b, kind)]
            xa = _at_crank(sa, na, cyc)
            xb = _at_crank(sb, nb, cyc)
            entry[kind] = round(float(np.sum(xa * xb) / math.sqrt(np.sum(xa * xa) * np.sum(xb * xb))), 3)
        out[str(a)] = entry
    return out


def main():
    out_dir = sys.argv[1]
    wav_dir = sys.argv[sys.argv.index("--wav-dir") + 1] if "--wav-dir" in sys.argv else None
    if wav_dir:
        os.makedirs(wav_dir, exist_ok=True)
    os.makedirs(out_dir, exist_ok=True)
    margin = int(MARGIN_S * SR)
    chunks, loops, beds, oneshots, raw = [], [], [], [], {}
    cursor = 0
    for rpm_nom in RPM_POINTS:
        for kind in LOADS:
            if rpm_nom < ALIGNED_FROM_RPM and kind == "over":
                continue  # no overrun loop at idle / slip: light stands in
            sig, rpm_eff, ncyc = render_engine(rpm_nom, kind)
            raw[(rpm_nom, kind)] = (sig, rpm_eff, ncyc)
            n = len(sig)
            chunks.append(np.concatenate([sig[-margin:], sig, sig[:margin]]))
            loops.append({
                "id": f"{kind}_{rpm_nom}", "load": kind, "rpm": round(rpm_eff, 3), "rpmNominal": rpm_nom,
                "cycles": ncyc, "start": (cursor + margin) / SR, "end": (cursor + margin + n) / SR, "frames": n,
                "rmsDb": round(db(rms(sig)), 2), "peakDb": round(db(float(np.max(np.abs(sig)))), 2),
            })
            cursor += len(chunks[-1])
            if wav_dir:
                write_wav(os.path.join(wav_dir, f"loop_{kind}_{rpm_nom}.wav"), np.tile(sig, 3) * 0.7)
            print(f"loop {kind:5s} {rpm_nom:5d} rpm_eff={rpm_eff:8.2f} n={n} cyc={ncyc} rms={db(rms(sig)):6.2f}")
    for kmh in BED_SPEEDS:
        sig, n, k, f_l, f_w = render_bed(kmh)
        chunks.append(np.concatenate([sig[-margin:], sig, sig[:margin]]))
        beds.append({
            "id": f"bed_{kmh}", "speedKmh": kmh, "start": (cursor + margin) / SR, "end": (cursor + margin + n) / SR,
            "frames": n, "lugHz": round(f_l, 3), "whineHz": round(f_w, 3),
            "rmsDb": round(db(rms(sig)), 2), "peakDb": round(db(float(np.max(np.abs(sig)))), 2),
        })
        cursor += len(chunks[-1])
        if wav_dir:
            write_wav(os.path.join(wav_dir, f"bed_{kmh}.wav"), np.tile(sig, 2) * 0.7)
        print(f"bed {kmh} n={n} lug={f_l:.1f}Hz whine={f_w:.1f}Hz rms={db(rms(sig)):.2f}")
    gap_corr = gap_correlations(raw)
    loop_peak = max(float(np.max(np.abs(c[margin:-margin]))) for c in chunks)
    shots = [("engage1", oneshot_engage(1)), ("engage2", oneshot_engage(2)),
             ("crackle1", oneshot_crackle(1)), ("crackle2", oneshot_crackle(2)), ("crackle3", oneshot_crackle(3))]
    for name, (sig, base) in shots:
        pk = float(np.max(np.abs(sig)))
        restore = 1.0
        if pk > loop_peak:
            restore = pk / loop_peak
            sig = sig / restore
        pad = np.zeros(margin)
        oneshots.append({
            "id": name, "rpm": base, "start": (cursor + margin) / SR, "duration": len(sig) / SR,
            "gainDb": round(db(restore), 3), "peakDb": round(db(float(np.max(np.abs(sig)))), 2),
        })
        chunks.append(np.concatenate([pad, sig, pad]))
        cursor += len(sig) + 2 * margin
        if wav_dir:
            write_wav(os.path.join(wav_dir, f"oneshot_{name}.wav"), sig * 0.7)
        print(f"oneshot {name} {len(sig) / SR:.2f}s peak={db(float(np.max(np.abs(sig)))):.2f}")
    full = np.concatenate(chunks)
    peak = float(np.max(np.abs(full)))
    file_gain = min(10 ** (FILE_GAIN_DB / 20), 10 ** (-0.5 / 20) / peak)
    full *= file_gain
    wav_path = os.path.join(out_dir, BANK_FILE.replace(".m4a", ".wav"))
    write_wav(wav_path, full)
    m4a = os.path.join(out_dir, BANK_FILE)
    subprocess.run([
        "ffmpeg", "-y", "-loglevel", "error", "-i", wav_path, "-c:a", "aac", "-aac_coder", "twoloop",
        "-b:a", os.environ.get("SNOW_BITRATE", "72k"), "-ac", "1", "-ar", str(SR), "-movflags", "+faststart", m4a,
    ], check=True)
    if not os.environ.get("KEEP_WAV"):
        os.remove(wav_path)
    meta = {
        "version": VERSION, "sampleRate": SR, "fileGainDb": round(db(file_gain), 3),
        "alignedFromRpm": ALIGNED_FROM_RPM, "varPeriod": VAR_PERIOD,
        "gapCorrelation": gap_corr, "loops": loops, "beds": beds, "oneshots": oneshots,
        "bytes": os.path.getsize(m4a),
    }
    json_path = sys.argv[sys.argv.index("--json") + 1] if "--json" in sys.argv else os.path.join(out_dir, "snowmobile_v1_bank.json")
    with open(json_path, "w") as fh:
        json.dump(meta, fh, indent=1)
        fh.write("\n")
    print("file gain dB", round(db(file_gain), 2), "duration", round(len(full) / SR, 2), "s", "bytes", meta["bytes"])


if __name__ == "__main__":
    main()
