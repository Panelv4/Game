// Regression tests: save system + quality profiles.
import { test } from 'node:test';
import assert from 'node:assert/strict';

// minimal localStorage mock (node has none)
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const { loadSettings, saveSettings, loadProgress, recordEnding } = await import('../src/core/save.js');
const { QUALITY } = await import('../src/core/perf.js');

test('settings round-trip through save.js', () => {
  saveSettings({ quality: 'high', brightness: 1.25 });
  const s = loadSettings();
  assert.equal(s.quality, 'high');
  assert.equal(s.brightness, 1.25);
  assert.equal(s.subtitles, true); // default preserved
});

test('progress records each ending once and keeps the best time', () => {
  recordEnding('ghost', { time: 300 });
  recordEnding('ghost', { time: 400 });
  recordEnding('rough', { time: 250 });
  const p = loadProgress();
  assert.deepEqual([...p.endings].sort(), ['ghost', 'rough']);
  assert.equal(p.best.time, 250);
});

test('quality profiles expose the documented knobs', () => {
  for (const name of ['low', 'balanced', 'high', 'auto']) {
    const q = QUALITY[name];
    assert.ok(q, `profile ${name} missing`);
    assert.ok(q.pixelCap > 0 && q.grass > 0 && q.shadow >= 1024 && q.rain > 0);
  }
  assert.equal(QUALITY.auto.dynamic, true);
  assert.equal(QUALITY.low.bloom, false);
  assert.equal(QUALITY.high.bloom, true);
});
