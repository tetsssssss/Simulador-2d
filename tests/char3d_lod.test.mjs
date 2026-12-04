// LOD policy: budgets from the brief, measured against the real assets (docs/char3d/audit.json, Blender 5.3).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LOD_BUDGET, LOD_ASSET, LOD_THRESH, lodFor, fitsBudget, lodsFor } from '../core/char3d/lod.js';
import { cameraRig } from '../nfl/src/ui/render3dLogic.js';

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

test('hysteresis: an athlete on a boundary keeps its LOD; a clear crossing changes it', () => {
  const N = LOD_THRESH.near, F = LOD_THRESH.far;
  assert.equal(lodFor(N + 0.5, { prev: 1 }), 1, 'inside the hysteresis band, stays at 1');
  assert.equal(lodFor(N + 0.5, { prev: 2 }), 2, 'inside the band, stays at 2');
  assert.equal(lodFor(N - 3, { prev: 2 }), 1, 'clear crossing to near');
  assert.equal(lodFor(N + 3, { prev: 1 }), 2, 'clear crossing to mid');
  assert.equal(lodFor(F + 3, { prev: 2 }), 3, 'clear crossing to far');
  for (let d = 0; d < 60; d += 0.25) for (const prev of [1, 2, 3]) { const l = lodFor(d, { prev }); assert.ok(l >= 1 && l <= 3); }
});

// Geometry check: athletes in the normal broadcast view must be LOD 2 (HD), not LOD 3. Positions are the field
// (NFL: 120 yd × 53.3 yd, 1 yd = 0.9144 m), the cameras are the real presets of nfl/src/ui/render3dLogic.js.
// Play area = ±15 yd around the ball (where the action is); the far sideline may be LOD 3 by design.
function playGrid(ball) { const out = []; for (let x = ball - 15; x <= ball + 15; x += 2) for (let y = 0; y <= 53.33; y += 3) out.push({ x: x * 0.9144, z: -(y * 0.9144), y: 0.9 }); return out; }
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
test('the normal broadcast camera shows the play area at LOD 2 (HD)', () => {
  for (const ball of [40, 60, 80]) {
    const r = cameraRig('BROADCAST', { ballX: ball, losX: ball }), cam = { x: r.pos[0], y: r.pos[1], z: r.pos[2] };
    const lods = playGrid(ball).map(p => lodFor(dist(p, cam)));
    const share2 = lods.filter(l => l === 2).length / lods.length;
    assert.ok(share2 >= 0.75, `BROADCAST ball=${ball}: LOD 2 share ${share2.toFixed(2)}`);
    assert.ok(lods.every(l => l >= 2), 'no athlete in the play area drops to LOD 1 in the broadcast view');
  }
});
test('the close QB camera puts the QB at LOD 1', () => {
  const qb = { x: 60, y: 26.7 }, r = cameraRig('QB', { qb, losX: 60 }), cam = { x: r.pos[0], y: r.pos[1], z: r.pos[2] };
  const q = { x: 60 * 0.9144, y: 0.9, z: -26.7 * 0.9144 };
  assert.equal(lodFor(dist(q, cam)), 1);
});
