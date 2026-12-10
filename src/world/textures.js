// Procedural canvas textures for the world (no external art assets needed).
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

function tex(c, repeat = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function woodTexture(repeat = 2, base = '#4a3626') {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // planks
  const planks = 6;
  for (let p = 0; p < planks; p++) {
    const y = (p / planks) * size;
    const h = size / planks;
    const shade = 58 + Math.random() * 26;
    ctx.fillStyle = `rgb(${shade + 22},${shade - 2},${Math.max(18, shade - 26)})`;
    ctx.fillRect(0, y + 1, size, h - 2);
    // grain lines
    ctx.strokeStyle = 'rgba(30,18,10,0.35)';
    for (let g = 0; g < 8; g++) {
      ctx.beginPath();
      const gy = y + 3 + Math.random() * (h - 6);
      ctx.moveTo(0, gy);
      for (let x = 0; x <= size; x += 16) ctx.lineTo(x, gy + Math.sin(x * 0.07 + p) * 1.6);
      ctx.stroke();
    }
    // plank gap
    ctx.fillStyle = 'rgba(12,8,5,0.75)';
    ctx.fillRect(0, y, size, 2);
  }
  grain(ctx, size, 0.1);
  return tex(c, repeat);
}

export function plasterTexture(color = '#565b66', repeat = 2) {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const r = 1 + Math.random() * 7;
    ctx.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},${0.016 + Math.random() * 0.03})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // stains
  for (let i = 0; i < 5; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const g = ctx.createRadialGradient(x, y, 2, x, y, 40 + Math.random() * 50);
    g.addColorStop(0, 'rgba(20,16,12,0.12)');
    g.addColorStop(1, 'rgba(20,16,12,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  grain(ctx, size, 0.07);
  return tex(c, repeat);
}

export function concreteTexture(repeat = 3, base = '#3c4148') {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 1400; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const r = 0.6 + Math.random() * 2.6;
    ctx.fillStyle = `rgba(${Math.random() > 0.5 ? 210 : 10},${Math.random() > 0.5 ? 215 : 12},${Math.random() > 0.5 ? 225 : 16},${0.05 + Math.random() * 0.1})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // cracks
  ctx.strokeStyle = 'rgba(10,10,12,0.35)';
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    let x = Math.random() * size, y = Math.random() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 8; s++) { x += (Math.random() - 0.5) * 40; y += (Math.random() - 0.5) * 40; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  grain(ctx, size, 0.09);
  return tex(c, repeat);
}

export function grassTexture(repeat = 24) {
  const size = 256;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#18251a';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const l = 2 + Math.random() * 6;
    const shade = 26 + Math.random() * 42;
    ctx.strokeStyle = `rgba(${shade * 0.55},${shade + 14},${shade * 0.6},${0.25 + Math.random() * 0.4})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 3, y - l);
    ctx.stroke();
  }
  grain(ctx, size, 0.12);
  return tex(c, repeat);
}

export function fabricTexture(color = '#7a4a44', repeat = 1) {
  const size = 128;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y += 3) {
    ctx.fillStyle = `rgba(255,255,255,${0.03 + Math.random() * 0.03})`;
    ctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += 3) {
    ctx.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.03})`;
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
  for (let i = 0; i < 60; i++) {
    ctx.strokeStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.05})`;
    ctx.beginPath();
    const y = Math.random() * size;
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (Math.random() - 0.5) * 6);
    ctx.stroke();
  }
  grain(ctx, size, 0.06);
  return tex(c, repeat);
}

export function wireTexture() {
  const size = 128;
  const c = canvas(size);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(120,125,135,0.75)';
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
  g.addColorStop(0, 'rgba(160,185,225,0.55)');
  g.addColorStop(0.55, 'rgba(140,165,205,0.22)');
  g.addColorStop(1, 'rgba(120,150,200,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

export function moonShaftTexture() {
  // soft rectangle gradient used for moonlight pools on floors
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
