// LOD policy: budgets from the brief, measured against the real assets (docs/char3d/audit.json, Blender 5.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LOD_BUDGET, LOD_ASSET, lodFor, fitsBudget, lodsFor } from '../core/char3d/lod.js';

const audit = JSON.parse(fs.readFileSync('docs/char3d/audit.json', 'utf8'));
const tris = name => audit.find(a => a.file.endsWith(name)).tris;

test('distance → LOD is monotonic and presentation forces LOD 0', () => {
  let prev = 0;
  for (let d = 0; d <= 80; d += 0.5) { const l = lodFor(d); assert.ok(l >= prev, `d=${d}`); prev = l; }
  assert.equal(lodFor(3, { presentation: true }), 0);
  assert.throws(() => lodFor(-1), RangeError); assert.throws(() => lodFor(NaN), RangeError);
});

test('measured assets land inside the budget of the LOD they serve', () => {
  assert.ok(fitsBudget(3, tris('exports/anim/athlete_football.glb')) || fitsBudget(3, tris('assets/models3d/football.glb')), 'LOD 3 low-poly');
  assert.ok(fitsBudget(2, tris('assets/models3d/football_hd.glb')), 'LOD 2 HD');
  assert.ok(fitsBudget(1, tris('exports/anim/athlete_football_hd.glb')), 'LOD 1 riggeada Meshy');
});

test('LOD 0 has no asset yet: the gap is explicit (test flips when a 25k+ asset is added)', () => {
  const big = audit.filter(a => lodsFor(a.tris).includes(0));
  assert.equal(big.length, 0, 'no measured asset is in the LOD 0 band');
  assert.equal(LOD_ASSET[0], LOD_ASSET[1], 'LOD 0 reuses the LOD 1 asset');
});

test('budgets match the brief', () => {
  assert.deepEqual(LOD_BUDGET[0], [25000, 45000]); assert.deepEqual(LOD_BUDGET[1], [10000, 20000]);
  assert.deepEqual(LOD_BUDGET[2], [3000, 8000]); assert.deepEqual(LOD_BUDGET[3], [500, 2000]);
});
