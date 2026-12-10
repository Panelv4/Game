#!/usr/bin/env python3
"""Procedural sound-effect generator for NIGHTFALL - Silent Extraction.

Synthesises every non-voice sound in the game as 16-bit WAV files:
wind, rain, thunder, footsteps (grass / wood / concrete), doors, gunshot,
reload, takedown, heartbeat, scare stinger, shush, radio, UI, van idle.
Run:  python3 tools/gen_audio.py
"""
import os
import wave

import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100
RNG = np.random.default_rng(1337)
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "audio")
os.makedirs(OUT, exist_ok=True)


# ---------------------------------------------------------------- helpers
def write_wav(name, data, sr=SR):
    d = np.clip(np.asarray(data, dtype=np.float64), -1.0, 1.0)
    if d.ndim == 1:
        d = d[:, None]
    pcm = (d * 32767.0).astype("<i2")
    with wave.open(os.path.join(OUT, name), "wb") as w:
        w.setnchannels(pcm.shape[1])
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())
    print(f"  {name:24s} {pcm.shape[0]/sr:6.2f}s  {pcm.shape[1]}ch")


def t_axis(dur):
    return np.arange(int(dur * SR)) / SR


def noise(dur):
    return RNG.standard_normal(int(dur * SR))


def lp(x, f, order=2):
    sos = butter(order, min(f, SR / 2 - 100) / (SR / 2), btype="low", output="sos")
    return sosfilt(sos, x)


def hp(x, f, order=2):
    sos = butter(order, max(f, 10) / (SR / 2), btype="high", output="sos")
    return sosfilt(sos, x)


def bp(x, lo, hi, order=2):
    sos = butter(
        order,
        [max(lo, 10) / (SR / 2), min(hi, SR / 2 - 100) / (SR / 2)],
        btype="band",
        output="sos",
    )
    return sosfilt(sos, x)


def exp_env(n, attack, decay):
    t = np.arange(n) / SR
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    d = np.exp(-t / max(decay, 1e-4))
    return a * d


def fade_edges(x, fade=0.01):
    n = len(x)
    f = int(fade * SR)
    if n < 2 * f + 1:
        return x
    x = x.copy()
    x[:f] *= np.linspace(0, 1, f)
    x[-f:] *= np.linspace(1, 0, f)
    return x


def loopify(x, cross=0.5):
    """Crossfade the tail into the head so the clip loops seamlessly."""
    c = int(cross * SR)
    head = x[:c]
    tail = x[-c:]
    ramp = np.linspace(0, 1, c)
    mixed = tail * (1 - ramp) + head * ramp
    return np.concatenate([mixed, x[c:-c]])


def normalize(x, peak=0.9):
    m = np.max(np.abs(x)) or 1.0
    return x / m * peak


# ---------------------------------------------------------------- wind / rain
def gen_wind():
    dur = 12.0
    t = t_axis(dur)
    base = noise(dur)
    brown = np.cumsum(base)
    brown = brown - lp(brown, 8)
    brown = normalize(brown)

    # slow gusts: layered sines + randomised envelope
    gust = (
        0.55
        + 0.28 * np.sin(2 * np.pi * t / 7.3 + 1.2)
        + 0.18 * np.sin(2 * np.pi * t / 3.1 + 4.0)
        + 0.12 * np.sin(2 * np.pi * t / 1.7 + 2.2)
    )
    gust = np.clip(gust, 0.08, 1.0)

    low = lp(brown, 220) * gust
    mid = bp(base, 250, 900) * (0.45 + 0.55 * gust) * 0.5
    hiss = hp(base, 1800) * (0.25 + 0.75 * gust) * 0.16

    # whistle when gusting hard
    whistle = np.sin(2 * np.pi * 640 * t + 5 * np.sin(2 * np.pi * 0.23 * t))
    whistle *= np.clip((gust - 0.72) * 3.2, 0, 1) * 0.05

    x = low * 0.85 + mid + hiss + whistle
    x = loopify(normalize(x, 0.85), cross=1.2)
    write_wav("wind_loop.wav", x)


def gen_rain():
    dur = 8.0
    t = t_axis(dur)
    bed = hp(noise(dur), 1200) * 0.22
    bed = bed * (0.8 + 0.2 * np.sin(2 * np.pi * t / 5.0))

    # sparse droplet transients
    drops = np.zeros_like(bed)
    for _ in range(240):
        i = RNG.integers(0, len(drops) - 800)
        ln = int(RNG.uniform(0.01, 0.035) * SR)
        f = RNG.uniform(2500, 7000)
        tt = np.arange(ln) / SR
        drops[i : i + ln] += np.sin(2 * np.pi * f * tt) * exp_env(ln, 0.001, 0.012) * RNG.uniform(0.1, 0.3)

    x = loopify(normalize(bed + drops * 0.5, 0.55), cross=0.8)
    write_wav("rain_loop.wav", x)


def gen_thunder():
    dur = 5.0
    t = t_axis(dur)
    crack = noise(0.25) * exp_env(int(0.25 * SR), 0.001, 0.08)
    crack = hp(crack, 900) * 0.8

    rumble = np.cumsum(noise(dur))
    rumble = rumble - lp(rumble, 25)
    rumble = normalize(rumble) * exp_env(len(rumble), 0.35, 1.6)
    rumble = lp(rumble, 160) * 1.1

    x = np.zeros(int(dur * SR))
    x[: len(crack)] += crack
    x += rumble
    # second distant roll
    roll2 = lp(normalize(np.cumsum(noise(2.0))), 120) * exp_env(int(2.0 * SR), 0.6, 0.8)
    off = int(1.2 * SR)
    x[off : off + len(roll2)] += roll2 * 0.7
    write_wav("thunder.wav", normalize(x, 0.92))


# ---------------------------------------------------------------- footsteps
def footstep_core(dur=0.28, f_thump=90.0, grit_band=(1200, 4200), grit=0.5, thump=0.9, scuff=0.35):
    n = int(dur * SR)
    t = np.arange(n) / SR
    body = np.sin(2 * np.pi * (f_thump * (1 - 0.35 * t / dur)) * t) * exp_env(n, 0.002, 0.045) * thump
    g = bp(noise(dur), *grit_band) * exp_env(n, 0.001, 0.028) * grit
    s = lp(noise(dur), 2200) * exp_env(n, 0.004, 0.09) * scuff
    return normalize(body + g + s, 0.85)


def gen_footsteps():
    variants = {
        "grass": dict(f_thump=70, grit_band=(1400, 5200), grit=0.32, thump=0.55, scuff=0.85),
        "wood": dict(f_thump=120, grit_band=(300, 1400), grit=0.45, thump=1.0, scuff=0.3),
        "concrete": dict(f_thump=95, grit_band=(1800, 6000), grit=0.7, thump=0.8, scuff=0.4),
    }
    for surf, kw in variants.items():
        for i in range(3):
            x = footstep_core(dur=RNG.uniform(0.22, 0.32), **kw)
            # tiny surface resonance
            if surf == "wood":
                n = len(x)
                tt = np.arange(n) / SR
                x = x + np.sin(2 * np.pi * 175 * tt) * exp_env(n, 0.001, 0.03) * 0.25
            if surf == "grass":
                x = x + hp(noise(len(x) / SR), 2500) * exp_env(len(x), 0.002, 0.06) * 0.18
            write_wav(f"footstep_{surf}_{i+1}.wav", fade_edges(x, 0.008))


# ---------------------------------------------------------------- doors
def gen_door():
    dur = 1.6
    n = int(dur * SR)
    t = np.arange(n) / SR
    # creak: jittered sawtooth with rising pitch
    jitter = np.cumsum(RNG.standard_normal(n) * 0.02)
    freq = 160 + 240 * (t / dur) + 22 * np.sin(2 * np.pi * 3.1 * t) + jitter * 30
    phase = 2 * np.pi * np.cumsum(freq) / SR
    creak = (np.abs((phase / (2 * np.pi)) % 1.0 - 0.5) * 2 - 1) * 0.5
    creak *= exp_env(n, 0.15, 0.55) * (0.55 + 0.45 * np.sin(2 * np.pi * 0.9 * t) ** 2)
    wood = lp(noise(dur), 300) * exp_env(n, 0.02, 0.35) * 0.5
    write_wav("door_creak.wav", normalize(fade_edges(creak * 0.8 + wood), 0.8))

    dur2 = 2.2
    n2 = int(dur2 * SR)
    t2 = np.arange(n2) / SR
    freq2 = 240 - 150 * (t2 / dur2) + 18 * np.sin(2 * np.pi * 2.2 * t2)
    phase2 = 2 * np.pi * np.cumsum(freq2) / SR
    creak2 = (np.abs((phase2 / (2 * np.pi)) % 1.0 - 0.5) * 2 - 1)
    creak2 *= exp_env(n2, 0.08, 0.9) * 0.45
    latches = np.zeros(n2)
    for i in (0.05, 1.9):
        off = int(i * SR)
        click = bp(noise(0.06), 800, 3500) * exp_env(int(0.06 * SR), 0.001, 0.015)
        latches[off : off + len(click)] += click * 1.4
    write_wav("door_open.wav", normalize(fade_edges(creak2 + latches), 0.8))


# ---------------------------------------------------------------- weapon
def gen_gunshot():
    dur = 0.9
    n = int(dur * SR)
    crack = hp(noise(0.06), 2200) * exp_env(int(0.06 * SR), 0.0004, 0.012) * 1.2
    body = lp(noise(0.14), 900) * exp_env(int(0.14 * SR), 0.001, 0.05) * 1.0
    boom = np.sin(2 * np.pi * 70 * t_axis(0.25)) * exp_env(int(0.25 * SR), 0.001, 0.08) * 0.9
    tail = lp(noise(dur), 2600) * exp_env(n, 0.012, 0.28) * 0.32
    x = np.zeros(n)
    for seg in (crack, body, boom):
        x[: len(seg)] += seg
    x += tail
    write_wav("gunshot.wav", normalize(x, 0.95))

    # reload: magazine out / in + slide
    dur2 = 1.5
    n2 = int(dur2 * SR)
    x2 = np.zeros(n2)
    def clack(off_t, f=1800, dur=0.07, amp=1.0):
        seg = bp(noise(dur), f / 2, f * 2.4) * exp_env(int(dur * SR), 0.001, 0.02) * amp
        off = int(off_t * SR)
        x2[off : off + len(seg)] += seg
    clack(0.12, 1200, 0.08, 1.0)
    clack(0.55, 900, 0.1, 0.8)
    clack(0.92, 2000, 0.06, 1.1)
    clack(1.04, 2600, 0.05, 0.7)
    ping = np.sin(2 * np.pi * 3200 * t_axis(0.05)) * exp_env(int(0.05 * SR), 0.001, 0.012) * 0.35
    x2[int(1.04 * SR) : int(1.04 * SR) + len(ping)] += ping
    write_wav("reload.wav", normalize(x2, 0.75))


def gen_takedown():
    dur = 0.8
    n = int(dur * SR)
    cloth = bp(noise(dur), 300, 2400) * exp_env(n, 0.02, 0.16) * 0.6
    thump = np.sin(2 * np.pi * 55 * t_axis(0.3)) * exp_env(int(0.3 * SR), 0.002, 0.07) * 1.0
    x = np.zeros(n)
    x[: len(thump)] += thump
    x += cloth
    write_wav("takedown.wav", normalize(x, 0.85))


# ---------------------------------------------------------------- body / scare
def gen_heartbeat():
    # one lub-dub pair, ~1.1s
    dur = 1.15
    n = int(dur * SR)
    x = np.zeros(n)
    for off_t, f, amp in ((0.0, 58, 1.0), (0.32, 52, 0.72)):
        ln = int(0.22 * SR)
        tt = np.arange(ln) / SR
        seg = np.sin(2 * np.pi * f * tt * (1 - 0.25 * tt / 0.22)) * exp_env(ln, 0.004, 0.05) * amp
        off = int(off_t * SR)
        x[off : off + ln] += seg
    write_wav("heartbeat.wav", normalize(x, 0.9))


def gen_stinger():
    dur = 3.2
    n = int(dur * SR)
    t = t_axis(dur)
    boom = np.sin(2 * np.pi * (46 * t - 6 * t * t)) * exp_env(n, 0.01, 0.9) * 1.1
    cluster = np.zeros(n)
    for f in (233, 246.9, 261.6, 311):
        cluster += np.sin(2 * np.pi * f * t + RNG.uniform(0, 6)) * (0.25 + 0.2 * np.sin(2 * np.pi * 5.5 * t + f))
    cluster *= exp_env(n, 0.25, 1.1) * 0.22
    swell = hp(noise(dur), 2000) * np.clip((t / dur) ** 2, 0, 1)[::-1] * 0.12
    x = boom + cluster + swell
    write_wav("stinger.wav", normalize(x, 0.92))

    # alert sting (short, harsh)
    dur2 = 1.1
    n2 = int(dur2 * SR)
    t2 = t_axis(dur2)
    hit = np.sin(2 * np.pi * (110 * t2)) * exp_env(n2, 0.002, 0.3) * 1.0
    hit += bp(noise(dur2), 700, 3800) * exp_env(n2, 0.001, 0.12) * 0.55
    hit += np.sin(2 * np.pi * 880 * t2) * exp_env(n2, 0.001, 0.07) * 0.3
    write_wav("alert_sting.wav", normalize(hit, 0.9))


def gen_shush():
    dur = 0.75
    n = int(dur * SR)
    t = t_axis(dur)
    x = bp(noise(dur), 3200, 8200) * (np.sin(np.pi * t / dur) ** 1.4)
    write_wav("shush.wav", normalize(x, 0.7))


def gen_misc():
    # radio blip
    dur = 0.35
    n = int(dur * SR)
    x = np.zeros(n)
    for off_t in (0.02, 0.12):
        ln = int(0.06 * SR)
        tt = np.arange(ln) / SR
        sq = np.sign(np.sin(2 * np.pi * 1180 * tt)) * exp_env(ln, 0.001, 0.02)
        off = int(off_t * SR)
        x[off : off + ln] += sq * 0.5
    x += hp(noise(dur), 3000) * 0.02
    write_wav("radio_blip.wav", normalize(x, 0.6))

    # ui click
    dur = 0.09
    x = np.sin(2 * np.pi * 1900 * t_axis(dur)) * exp_env(int(dur * SR), 0.001, 0.02)
    write_wav("ui_click.wav", normalize(x, 0.5))

    # van idle loop
    dur = 6.0
    t = t_axis(dur)
    hum = np.sin(2 * np.pi * 52 * t) * 0.5 + np.sin(2 * np.pi * 104 * t + 0.7) * 0.22 + np.sin(2 * np.pi * 39 * t + 2.1) * 0.3
    rumble = lp(noise(dur), 140) * 0.5
    x = loopify(normalize((hum + rumble) * (0.9 + 0.1 * np.sin(2 * np.pi * t / 2.7)), 0.6), cross=1.0)
    write_wav("van_idle.wav", x)

    # cinematic whoosh
    dur = 1.4
    n = int(dur * SR)
    t = t_axis(dur)
    swo = np.zeros(n)
    chunk = int(0.02 * SR)
    for i in range(0, n - chunk, chunk):
        f = 300 + 2200 * np.sin(np.pi * i / n) ** 2
        swo[i : i + chunk] = bp(noise(chunk / SR), f * 0.6, f * 1.6) * (np.sin(np.pi * i / n) ** 2)
    write_wav("whoosh.wav", normalize(swo, 0.75))

    # soft cloth movement (for girls / frisk)
    dur = 0.6
    x = bp(noise(dur), 500, 2600) * exp_env(int(dur * SR), 0.05, 0.18)
    write_wav("cloth.wav", normalize(x, 0.5))

    # flashlight click
    dur = 0.12
    x = bp(noise(dur), 1200, 4200) * exp_env(int(dur * SR), 0.001, 0.025)
    x += np.sin(2 * np.pi * 2400 * t_axis(dur)) * exp_env(int(dur * SR), 0.001, 0.015) * 0.4
    write_wav("flashlight_click.wav", normalize(x, 0.55))


# ---------------------------------------------------------------- main
if __name__ == "__main__":
    print("Generating sound effects ->", os.path.abspath(OUT))
    gen_wind()
    gen_rain()
    gen_thunder()
    gen_footsteps()
    gen_door()
    gen_gunshot()
    gen_takedown()
    gen_heartbeat()
    gen_stinger()
    gen_shush()
    gen_misc()
    print("Done.")
