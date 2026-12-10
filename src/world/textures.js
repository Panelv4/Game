// Procedural canvas textures + derived normal maps for the world.
import * as THREE from 'three';

function canvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  return c;
}

function grain(ctx, size, alpha = 0.08, dark = true) {
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 255 * alpha;
    d[i] = Math.max(0, Math.min(255, d[i] + (dark ? n * 0.9 : n)));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + (dark ? n * 0.9 : n)));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

function tex(c, repeat = 1, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

// Derive a tangent-space normal map from any canvas-based texture via sobel.
export function normalFromTexture(sourceTex, strength = 0.9, repeat = null) {
  const src = sourceTex.image;
  const size = src.width;
  const sctx = src.getContext('2d');
  const img = sctx.getImageData(0, 0, size, size).data;
  const out = canvas(size);
  const octx = out.getContext('2d');
  const oimg = octx.createImageData(size, size);
  const lum = (x, y) => {
    const i = (((y + size) % size) * size + ((x + size) % size)) * 4;
    return (img[i] + img[i + 1] + img[i + 2]) / 765;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (lum(x - 1, y) - lum(x + 1, y)) * strength;
      const dy = (lum(x, y - 1) - lum(x, y + 1)) * strength;
      const nz = 1;
      const len = Math.sqrt(dx * dx + dy * dy + nz * nz);
      const i = (y * size + x) * 4;
      oimg.data[i] = ((dx / len) * 0.5 + 0.5) * 255;
      oimg.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      oimg.data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      oimg.data[i + 3] = 255;
    }
  }
  octx.putImageData(oimg, 0, 0);
  const t = tex(out, 1, false);
  if (repeat) t.repeat.set(repeat, repeat);
  sourceTex.repeat && t.repeat.copy(sourceTex.repeat);
  return t;
}

export function woodTexture(repeat = 2, base = '#4a3626') {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  const planks = 6;
  for (let p = 0; p < planks; p++) {
    const y = (p / planks) * size;
    const h = size / planks;
    const shade = 58 + Math.random() * 26;
    ctx.fillStyle = `rgb(${shade + 22},${shade - 2},${Math.max(18, shade - 26)})`;
    ctx.fillRect(0, y + 1, size, h - 2);
    ctx.strokeStyle = 'rgba(30,18,10,0.4)';
    for (let g = 0; g < 9; g++) {
      ctx.beginPath();
      const gy = y + 3 + Math.random() * (h - 6);
      ctx.moveTo(0, gy);
      for (let x = 0; x <= size; x += 16) ctx.lineTo(x, gy + Math.sin(x * 0.07 + p) * 1.7);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(12,8,5,0.8)';
    ctx.fillRect(0, y, size, 2);
  }
  grain(ctx, size, 0.12);
  return tex(c, repeat);
}

export function plasterTexture(color = '#565b66', repeat = 2) {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1200; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const r = 1 + Math.random() * 8;
    ctx.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},${0.015 + Math.random() * 0.03})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 6; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const g = ctx.createRadialGradient(x, y, 2, x, y, 45 + Math.random() * 55);
    g.addColorStop(0, 'rgba(18,14,10,0.14)');
    g.addColorStop(1, 'rgba(18,14,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  grain(ctx, size, 0.09);
  return tex(c, repeat);
}

export function concreteTexture(repeat = 3, base = '#3c4148') {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const r = 0.6 + Math.random() * 2.8;
    ctx.fillStyle = `rgba(${Math.random() > 0.5 ? 210 : 10},${Math.random() > 0.5 ? 215 : 12},${Math.random() > 0.5 ? 225 : 16},${0.05 + Math.random() * 0.11})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(10,10,12,0.4)';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    let x = Math.random() * size, y = Math.random() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 8; s++) { x += (Math.random() - 0.5) * 42; y += (Math.random() - 0.5) * 42; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  grain(ctx, size, 0.1);
  return tex(c, repeat);
}

export function brickTexture(repeat = 2, base = '#5a3a2e') {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#3a3632';
  ctx.fillRect(0, 0, size, size);
  const bw = 42, bh = 20;
  for (let row = 0; row * bh < size + bh; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col * bw < size + bw; col++) {
      const x = col * bw + off + 1.5, y = row * bh + 1.5;
      const v = 0.82 + Math.random() * 0.35;
      const r = parseInt(base.slice(1, 3), 16) * v;
      const g = parseInt(base.slice(3, 5), 16) * v;
      const b = parseInt(base.slice(5, 7), 16) * v;
      ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      ctx.fillRect(x, y, bw - 3, bh - 3);
    }
  }
  grain(ctx, size, 0.16);
  return tex(c, repeat);
}

export function grassTexture(repeat = 24) {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#26351f';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 3000; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const l = 2 + Math.random() * 7;
    const shade = 36 + Math.random() * 54;
    ctx.strokeStyle = `rgba(${shade * 0.55},${shade + 20},${shade * 0.6},${0.25 + Math.random() * 0.45})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 3, y - l);
    ctx.stroke();
  }
  grain(ctx, size, 0.14);
  return tex(c, repeat);
}

export function asphaltTexture(repeat = 8) {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2a2e34';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2200; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    ctx.fillStyle = `rgba(${120 + Math.random() * 90},${125 + Math.random() * 90},${135 + Math.random() * 90},${0.04 + Math.random() * 0.1})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.5 + Math.random() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  grain(ctx, size, 0.16);
  return tex(c, repeat);
}

export function fabricTexture(color = '#7a4a44', repeat = 1) {
  const size = 128;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = `rgba(255,255,255,${0.035 + Math.random() * 0.03})`;
    ctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 3) {
    ctx.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.035})`;
    ctx.fillRect(x, 0, 1, size);
  }
  grain(ctx, size, 0.1);
  return tex(c, repeat);
}

export function metalTexture(color = '#2c3138', repeat = 1) {
  const size = 128;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.055})`;
    ctx.beginPath();
    const y = Math.random() * size;
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (Math.random() - 0.5) * 6);
    ctx.stroke();
  }
  grain(ctx, size, 0.07);
  return tex(c, repeat);
}

export function curtainTexture(color = '#6d2f34') {
  const size = 128;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  for (let x = 0; x < size; x += 9) {
    const g = ctx.createLinearGradient(x, 0, x + 9, 0);
    g.addColorStop(0, 'rgba(0,0,0,0.35)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.1)');
    g.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 9, size);
  }
  grain(ctx, size, 0.06);
  return tex(c, 1);
}

export function wireTexture() {
  const size = 128;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(120,125,135,0.8)';
  ctx.lineWidth = 1.4;
  for (let i = -size; i < size * 2; i += 12) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + size, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(i, size); ctx.lineTo(i + size, 0); ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function radialGlowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128) {
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

export function rainStreakTexture() {
  const c = canvas(32);
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 32);
  g.addColorStop(0, 'rgba(190,210,255,0)');
  g.addColorStop(0.5, 'rgba(190,210,255,0.9)');
  g.addColorStop(1, 'rgba(190,210,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(13, 0, 6, 32);
  return new THREE.CanvasTexture(c);
}

export function mistTexture() {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 8, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(160,185,225,0.5)');
  g.addColorStop(0.55, 'rgba(140,165,205,0.2)');
  g.addColorStop(1, 'rgba(120,150,200,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

export function moonShaftTexture() {
  const size = 128;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(140,175,255,0.5)');
  g.addColorStop(1, 'rgba(140,175,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

export function grainDataURL() {
  const size = 160;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 46;
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

// Grayscale roughness variation map (white = rough, dark = smooth).
// Multi-octave value noise; cheap but breaks up uniform specular response.
export function roughnessTexture(scale = 3, lo = 0.55, hi = 1, seedX = 0, seedY = 0) {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0, amp = 1, tot = 0;
      for (let o = 0; o < 3; o++) {
        const fx = ((x / size) * scale * (1 << o) + seedX) * Math.PI * 2;
        const fy = ((y / size) * scale * (1 << o) + seedY) * Math.PI * 2;
        v += (Math.sin(fx) * Math.cos(fy * 1.31) * 0.5 + 0.5) * amp;
        tot += amp;
        amp *= 0.55;
      }
      v /= tot;
      const g = Math.round((lo + (hi - lo) * v) * 255);
      const i = (y * size + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = g;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
