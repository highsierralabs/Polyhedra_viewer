// Unit tests of src/ui/about.js, the words of the family cards. Owner: T00 (M6).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAMILIES, SOLIDS } from '../../../src/contracts.js';
import { solidData } from '../../../src/core/solids.js';
import { ABOUT } from '../../../src/ui/about.js';

test('every family has a card, and every card is a family', () => {
  assert.deepEqual(Object.keys(ABOUT).sort(), FAMILIES.map((f) => f.id).sort());
  for (const f of FAMILIES) {
    const a = ABOUT[f.id];
    assert.ok(a.title && a.text.length, f.id);
    for (const p of a.text) assert.ok(p.length > 40, `${f.id}: a paragraph that says something`);
  }
});

test('a card lists its family\'s solids, in the panel\'s order, and no other', () => {
  for (const f of FAMILIES) {
    const ids = SOLIDS.filter((s) => s.family === f.id).map((s) => s.id);
    assert.deepEqual(Object.keys(ABOUT[f.id].members), ids, f.id);
  }
});

test('the faces a card counts add up to the planes of the geometry', () => {
  for (const f of FAMILIES) {
    for (const [id, m] of Object.entries(ABOUT[f.id].members)) {
      const counts = [...m.faces.matchAll(/\d+/g)].map((x) => Number(x[0]));
      assert.ok(counts.length >= 1, id);
      const sum = counts.reduce((s, n) => s + n, 0);
      assert.equal(sum, solidData(id).normals.length, `${id}: ${m.faces}`);
    }
  }
});
