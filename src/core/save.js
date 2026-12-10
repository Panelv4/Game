// save.js — local save system (settings + mission progress). localStorage only;
// nothing is transmitted. Safe no-ops where localStorage is unavailable.
const KEY = 'nightfall_save_v1';

const DEFAULTS = {
  quality: 'auto',       // auto | low | balanced | high
  sensitivity: 1.0,      // 0.4 – 2.0
  brightness: 1.0,       // 0.75 – 1.6 (exposure multiplier around the visibility baseline)
  subtitles: true,
  micConsent: null,      // null = not asked, true/false = user decision
  touch: null,           // explicit override for on-screen controls
};

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
function write(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode */ }
}

export function loadSettings() {
  return { ...DEFAULTS, ...(read().settings || {}) };
}
export function saveSettings(patch) {
  const d = read();
  d.settings = { ...(d.settings || {}), ...patch };
  write(d);
  return d.settings;
}

export function loadProgress() {
  const d = read();
  return { endings: d.endings || [], best: d.best || null };
}
export function recordEnding(endingId, stats) {
  const d = read();
  d.endings = Array.from(new Set([...(d.endings || []), endingId]));
  if (!d.best || stats.time < d.best.time) d.best = { ...stats, ending: endingId };
  write(d);
}
