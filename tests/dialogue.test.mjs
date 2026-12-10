// Regression tests: narrative data integrity (dialogue pools, intel, endings).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  NPC_ALERT, NPC_CHATTER, NPC_REACT_ALLY, NPC_REACT_BODY, NPC_HURT,
  GIRL_LINES, INTEL_ITEMS, CHOICES, ENDINGS, ACTS,
} from '../src/game/dialogue.js';

test('kidnapper reaction pools exist for both kidnappers', () => {
  for (const pool of [NPC_ALERT, NPC_CHATTER, NPC_REACT_ALLY, NPC_REACT_BODY, NPC_HURT]) {
    assert.ok(pool.k1?.length >= 1, 'k1 pool missing');
    assert.ok(pool.k2?.length >= 1, 'k2 pool missing');
  }
});

test('all three captives have distinct line sets with required pools', () => {
  for (const id of ['priya', 'ananya', 'kavya']) {
    const g = GIRL_LINES[id];
    assert.ok(g, `${id} missing from GIRL_LINES`);
    for (const pool of ['idle', 'scared', 'freed', 'escort', 'safe']) {
      assert.ok(g[pool]?.length >= 1, `${id}.${pool} empty`);
    }
    assert.ok(g.name, `${id} needs a display name`);
  }
  // distinct personalities: line text must not be shared between girls
  const texts = new Set();
  for (const id of Object.keys(GIRL_LINES)) {
    for (const pool of Object.values(GIRL_LINES[id])) {
      if (!Array.isArray(pool)) continue;
      for (const line of pool) {
        assert.ok(!texts.has(line.text), `duplicate line across girls: ${line.text}`);
        texts.add(line.text);
      }
    }
  }
});

test('exactly four evidence items with unique ids and full text', () => {
  assert.equal(INTEL_ITEMS.length, 4);
  const ids = new Set();
  for (const item of INTEL_ITEMS) {
    assert.ok(!ids.has(item.id), `duplicate intel id ${item.id}`);
    ids.add(item.id);
    assert.ok(item.title && item.text && item.pos?.length === 3);
  }
});

test('the choice offers exactly two meaningful options with trust deltas', () => {
  const c = CHOICES.firstContact;
  assert.equal(c.options.length, 2);
  for (const opt of c.options) {
    assert.ok(opt.id && opt.label);
    assert.equal(typeof opt.trust, 'number');
  }
  assert.notEqual(c.options[0].trust, c.options[1].trust);
});

test('four endings exist, each with a title and at least two story lines', () => {
  for (const id of ['ghost', 'clean', 'rough', 'lost']) {
    const e = ENDINGS[id];
    assert.ok(e, `ending ${id} missing`);
    assert.ok(e.title, `ending ${id} needs a title`);
    assert.ok(e.lines?.length >= 2, `ending ${id} needs story lines`);
  }
});

test('three acts are defined with titles and objectives', () => {
  for (const id of ['I', 'II', 'III']) {
    assert.ok(ACTS[id]?.title && ACTS[id]?.objective);
  }
});
