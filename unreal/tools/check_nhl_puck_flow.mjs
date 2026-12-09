import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const [out, log] = process.argv.slice(2);
if (!out) throw new Error('Usage: node unreal/tools/check_nhl_puck_flow.mjs <fixture> [native-log]');
const src = readFileSync(new URL('../fixtures/nhl.matchbridge.jsonl', import.meta.url), 'utf8').trim().split(/\r?\n/).map(JSON.parse);
const init = { ...src[0], sessionId: 'sess-nhl-puck-check', matchId: 'nhl-puck-check' };
const found = src.findIndex(e => e.kind === 'SAVE' && e.payload.rebound === true);
const shot = src[found - 1].payload, save = src[found].payload;
const owner = src.find((e, i) => i > found && e.kind === 'REBOUND').payload.by;
const faceoff = src.find(e => e.kind === 'FACEOFF').payload;
if (!log) {
  const fields = [[0, 'PERIOD_START', {}], [.6, 'FACEOFF', faceoff], [2, 'SHOT', shot],
    [2.55, 'SAVE', save], [3.1, 'REBOUND', { team: save.team }],
    [3.5, 'REBOUND', { by: 'not-in-roster', team: save.team }], [4.1, 'REBOUND', { by: owner, team: save.team }],
    [5.3, 'SHOT', { ...shot, by: owner }], [5.9, 'SAVE', { ...save, rebound: false, cover: true }],
    [7.3, 'SHOT', { ...shot, by: owner }], [7.9, 'SAVE', { goalie: save.goalie, team: save.team, save: 'PAD_SAVE' }]];
  const messages = fields.map(([t, kind, payload], i) => ({ schema: init.schema, type: 'SportEvent', sessionId: init.sessionId,
    seq: i + 1, t, kind, sport: 'nhl', payload: { period: 1, clock: 1200 - t, ...payload }, score: { home: 0, away: 0 } }));
  writeFileSync(out, [init, ...messages].map(x => JSON.stringify(x)).join('\n') + '\n', { flag: 'wx' });
} else {
  const t = readFileSync(log, 'utf8');
  const rows = [...t.matchAll(/SA_NHL_PUCK step=(\w+) owner=([^ ]+) held=(\d) x=(-?[\d.]+) y=(-?[\d.]+) goalX=(-?[\d.]+) goalY=(-?[\d.]+)/g)]
    .map(m => ({ step:m[1], owner:m[2], held:Number(m[3]), x:Number(m[4]), y:Number(m[5]), gx:Number(m[6]), gy:Number(m[7]) }));
  const first = rows.findIndex(x => x.step === 'shot');
  assert.ok(first > 0);
  const probe = rows.slice(first);
  assert.deepEqual(probe.map(x => x.step), ['shot','save_rebound','loose','unclaimed_rebound','unclaimed_rebound','pickup','held',
    'shot','save_contact','covered','shot','save_contact','saved_unknown']);
  const [attempt, contact, loose, unknown, bad, pickup, held] = probe;
  assert.ok([attempt, contact, loose, unknown, bad].every(x => x.owner === 'none' && !x.held));
  assert.ok(Math.abs(contact.gx - loose.x) < 20, 'puck did not first reach goalie contact');
  assert.ok(Math.abs(loose.gx) < Math.abs(loose.x) - 300, 'rebound does not deflect toward ice');
  assert.equal(pickup.owner, owner);
  assert.equal(pickup.held, 0);
  assert.equal(held.owner, owner);
  assert.equal(held.held, 1);
  assert.ok(Math.hypot(held.gx - held.x, held.gy - held.y) < 60, 'pickup attached before reaching carrier');
  assert.ok(probe.filter(x => x.step === 'covered' || x.step === 'saved_unknown').every(x => x.owner === 'none' && !x.held));
  console.log('NHL puck flow: shot, contact, loose rebound, unknown owners, explicit pickup, covered and unknown outcomes verified');
}
