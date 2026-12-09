// Character Factory: 400 athlete configurations from the real databases (NFL 150, NHL 100, MLB 150).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { athleteIdentity, BIOTYPES, lookKey } from '../core/char3d/factory.js';

const csv = fs.readFileSync('nfl/data/roster_2026.csv', 'utf8').trim().split('\n'), hd = csv[0].split(',');
const col = k => hd.indexOf(k);
const nflRows = csv.slice(1).map(l => l.split(',')).filter(r => r[col('height')] && r[col('weight')]);
const nfl = [];
for (const g of ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB', 'K', 'P', 'LS']) nfl.push(...nflRows.filter(r => (r[col('depth_chart_position')] || r[col('position')]) && r[col('position')] === g || r[col('depth_chart_position')] === g).slice(0, 14));
const nflIds = nfl.slice(0, 150).map(r => athleteIdentity({ sport: 'nfl', id: r[col('gsis_id')], pos: r[col('depth_chart_position')] || r[col('position')], height: r[col('height')], weight: r[col('weight')], age: 26 }));
const nhlSnap = JSON.parse(fs.readFileSync('nhl/data/roster_snapshot.json', 'utf8')).players.slice(0, 100);
const nhl = nhlSnap.map(p => athleteIdentity({ sport: 'nhl', id: p.id, pos: p.pos }));
const mlbTeams = JSON.parse(fs.readFileSync('mlb/data/roster_snapshot.json', 'utf8')).teams;
const mlbSnap = Object.values(mlbTeams).flatMap(t => t.players).slice(0, 150);
const mlb = mlbSnap.map(p => athleteIdentity({ sport: 'mlb', id: p.id, pos: p.pos, age: p.age, hand: { bats: p.bats, throws: p.throws } }));

test('biotype library sizes: NFL 25, NHL 15, MLB 20', () => {
  assert.equal(BIOTYPES.nfl.length, 25); assert.equal(BIOTYPES.nhl.length, 15); assert.equal(BIOTYPES.mlb.length, 20);
  for (const s of ['nfl', 'nhl', 'mlb']) assert.equal(new Set(BIOTYPES[s].map(b => b.key)).size, BIOTYPES[s].length);
});

test('400 configurations (150/100/150), all visually distinct', () => {
  assert.equal(nflIds.length, 150); assert.equal(nhl.length, 100); assert.equal(mlb.length, 150);
  for (const L of [nflIds, nhl, mlb]) assert.equal(new Set(L.map(lookKey)).size, L.length);
  assert.ok(new Set(nflIds.map(i => i.biotype.key)).size >= 18, 'NFL uses most biotypes');
});

test('NFL: real height/weight are used and position shapes the body (OL ≠ WR)', () => {
  assert.ok(nflIds.every(i => !i.estimated.includes('height') && !i.estimated.includes('weight')));
  const of = g => nflIds.filter(i => ['OL', 'T', 'G', 'C'].includes(i.pos) === (g === 'OL') && (g === 'OL' || i.pos === 'WR'));
  const mean = (L, k) => L.reduce((a, i) => a + i.body[k], 0) / L.length;
  const ol = of('OL'), wr = of('WR'); assert.ok(ol.length && wr.length);
  assert.ok(mean(ol, 'girth') > mean(wr, 'girth') + 0.15, 'OL much thicker');
  assert.ok(mean(ol, 'shoulder') > mean(wr, 'shoulder') + 0.08, 'OL wider');
  assert.ok(ol.every(i => i.biotype.key.startsWith('ol_')) && wr.every(i => i.biotype.key.startsWith('wr_')));
});

test('MLB: real handedness kept (incl. switch hitters); missing size is flagged as estimated', () => {
  const sw = mlbSnap.findIndex(p => p.bats === 'S');
  if (sw >= 0) assert.equal(mlb[sw].hand.bats, 'S');
  assert.ok(mlb.every(i => i.estimated.includes('height') && !i.estimated.includes('hand')));
  assert.ok(nhl.every(i => i.estimated.includes('hand')), 'NHL snapshot has no handedness → estimated');
});

test('persistent identity: same id → same look; age changes beard/grey/build gradually, not the face', () => {
  const a = athleteIdentity({ sport: 'nhl', id: 8478402, pos: 'C', age: 24 }), b = athleteIdentity({ sport: 'nhl', id: 8478402, pos: 'C', age: 24 });
  assert.deepEqual(a, b);
  const old = athleteIdentity({ sport: 'nhl', id: 8478402, pos: 'C', age: 37 });
  assert.equal(old.skin, a.skin); assert.deepEqual([old.face.jaw, old.face.nose], [a.face.jaw, a.face.nose]);
  assert.ok(old.hair.grey > a.hair.grey && old.face.wrinkles > a.face.wrinkles && old.body.girth >= a.body.girth);
  const draftee = athleteIdentity({ sport: 'nfl', id: 'nfl-draft-2031-17', pos: 'WR' });
  assert.notEqual(lookKey(draftee), lookKey(athleteIdentity({ sport: 'nfl', id: 'nfl-draft-2031-18', pos: 'WR' })), 'new prospects get their own look');
});

test('body multipliers are bounded (no grotesque proportions)', () => {
  for (const i of [...nflIds, ...nhl, ...mlb]) for (const [k, v] of Object.entries(i.body)) assert.ok(v >= 0.86 && v <= 1.35, `${i.id} ${k}=${v}`);
});

test('bone scales: rigid equipment on the forearm keeps its size; head keeps its shape; no scale for no body', async () => {
  const { boneScales } = await import('../core/render3d/athletes.js');
  assert.equal(boneScales(null), null);
  for (const i of [...nflIds.slice(0, 40), ...nhl.slice(0, 20), ...mlb.slice(0, 20)]) {
    const s = boneScales(i.body);
    for (const side of ['F', 'B']) { const u = s['upper_' + side], f = s['fore_' + side]; for (let k = 0; k < 3; k++) assert.ok(Math.abs(u[k] * f[k] - 1) < 1e-9, 'stick / bat / glove not stretched'); }
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(s.spine[k] * s.head[k] - 1) < 1e-9, 'head not squashed by the torso');
  }
});
