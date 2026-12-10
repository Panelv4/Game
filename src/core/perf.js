// perf.js — on-device performance instrumentation + quality profile manager.
// We MEASURE on hardware (settings panel readout); we never fabricate numbers.
import * as THREE from 'three';

export const QUALITY = {
  low:      { name: 'low',      pixelCap: 1.0,  grass: 200, shadow: 1024, rain: 900,  mist: 1, bloom: false, grain: false },
  balanced: { name: 'balanced', pixelCap: 1.25, grass: 320, shadow: 1536, rain: 1400, mist: 2, bloom: true,  grain: true  },
  high:     { name: 'high',     pixelCap: 1.5,  grass: 420, shadow: 2048, rain: 2000, mist: 3, bloom: true,  grain: true  },
  auto:     { name: 'auto',     pixelCap: 1.5,  grass: 320, shadow: 1536, rain: 1400, mist: 2, bloom: true,  grain: true, dynamic: true },
};

export function initPerf(ctx) {
  const N = 240;                       // 4s ring at 60fps
  const samples = new Float32Array(N);
  let idx = 0, filled = 0;
  let fps = 60, low1 = 60;
  let lastAdjust = 0;
  let renderScale = 1.0;
  const basePixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);

  function sample(dt) {
    samples[idx] = dt * 1000;
    idx = (idx + 1) % N;
    if (filled < N) filled++;
    if (dt > 0) fps += ((1 / dt) - fps) * 0.06;
  }

  function percentile(p) {
    if (!filled) return 0;
    const arr = Array.from(samples.slice(0, filled)).sort((a, b) => a - b);
    return arr[Math.min(arr.length - 1, Math.floor(arr.length * p))];
  }

  function applyPixelRatio() {
    const q = ctx.q;
    ctx.renderer.setPixelRatio(basePixelRatio * renderScale);
    // composer + renderer sizes follow in main's onResize via same pixel ratio
    if (ctx.composer) ctx.composer.setPixelRatio?.(basePixelRatio * renderScale);
  }

  function applyShadowSize() {
    const q = ctx.q;
    ctx.sky?.moon?.shadow && (() => {
      const s = ctx.sky.moon.shadow;
      if (s.mapSize.width !== q.shadow) {
        s.map.dispose(); s.map = null;
        s.mapSize.set(q.shadow, q.shadow);
      }
    })();
  }

  function applyCounts() {
    if (ctx.grassMesh) ctx.grassMesh.count = Math.min(ctx.q.grass, ctx.grassMesh.instanceMatrix.count);
    if (ctx.rainGeo) ctx.rainGeo.setDrawRange(0, ctx.q.rain);
  }

  function setQuality(name) {
    ctx.q = QUALITY[name] || QUALITY.balanced;
    ctx.qName = ctx.q.name;
    if (ctx.bloomPass) ctx.bloomPass.enabled = ctx.q.bloom;
    if (ctx.gradePass) ctx.gradePass.enabled = ctx.q.grain;
    applyPixelRatio(); applyShadowSize(); applyCounts();
    if (ctx.onResize) ctx.onResize();
  }

  // Dynamic resolution for AUTO profile: retarget 55–60 fps.
  function tick(now) {
    if (!ctx.q?.dynamic) return;
    if (now - lastAdjust < 2500) return;
    lastAdjust = now;
    const f = fps;
    if (f < 45 && renderScale > 0.55) renderScale = Math.max(0.55, renderScale * 0.88);
    else if (f < 52 && renderScale > 0.55) renderScale = Math.max(0.55, renderScale * 0.95);
    else if (f > 58 && renderScale < 1) renderScale = Math.min(1, renderScale * 1.05);
    applyPixelRatio();
  }

  function readout() {
    const info = ctx.renderer?.info?.render;
    const mb = (performance.memory && performance.memory.usedJSHeapSize)
      ? ` | mem ${(performance.memory.usedJSHeapSize / 1048576).toFixed(0)}MB` : '';
    return `${fps.toFixed(0)} fps | 1% low ${low1.toFixed(0)} | draws ${info?.calls ?? '-'} | tris ${((info?.triangles ?? 0) / 1000).toFixed(0)}k | ${(renderScale * 100).toFixed(0)}% res${mb}`;
  }

  const api = {
    sample, tick, readout, setQuality,
    get fps() { return fps; },
    get low1() { return low1; },
    get renderScale() { return renderScale; },
    // 1% low = mean of the worst 1% frame times, converted to fps
    updateLow() {
      const worstMs = percentile(0.99);
      if (worstMs > 0) low1 += ((1000 / worstMs) - low1) * 0.05;
    },
  };
  ctx.perf = api;
  return api;
}
