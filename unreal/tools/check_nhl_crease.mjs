import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const [out, log] = process.argv.slice(2);
if (!out) throw new Error('Usage: node unreal/tools/check_nhl_crease.mjs <fixture-path> [native-log-path]');
const source = readFileSync(new URL('../fixtures/nhl.matchbridge.jsonl', import.meta.url), 'utf8').trim().split(/\r?\n/).map(JSON.parse);
const init = { ...source[0], sessionId: 'sess-nhl-crease-check', matchId: 'nhl-crease-check' };
const saves = ['away', 'home'].map(team => source.find(e => e.kind === 'SAVE' && e.payload.team === team).payload);
const probes = [
  [1, 'home-left', 18, 28], [3, 'home-right', 18, 57], [5, 'home-behind', 6, 58],
  [9, 'away-left', 182, 27], [11, 'away-right', 182, 58], [13, 'away-behind', 194, 27],
];
if (!log) {
  const events = [[0, 'PERIOD_START', {}], ...probes.map(([t, label, x, y]) => [t, 'SA_TEST_PUCK', { label, x, y }]),
    [7, 'SAVE', { ...saves[0], cover: true }], [15, 'SAVE', { ...saves[1], cover: true }]].sort((a, b) => a[0] - b[0]);
  const messages = events.map(([t, kind, payload], i) => ({ schema: init.schema, type: 'SportEvent', sessionId: init.sessionId,
    seq: i + 1, t, kind, sport: 'nhl', payload: { period: 1, clock: 1200 - t, ...payload }, score: { home: 0, away: 0 } }));
  writeFileSync(out, [init, ...messages].map(x => JSON.stringify(x)).join('\n') + '\n', { flag: 'wx' });
} else {
  const t = readFileSync(log, 'utf8');
  const samples = [...t.matchAll(/SA_NHL_CREASE side=(home|away) depth=(-?[\d.]+) across=(-?[\d.]+) yaw=(-?[\d.]+) target=(-?[\d.]+) puckForward=(-?[\d.]+)/g)];
  assert.ok(samples.length > 60, 'not enough native samples');
  for (const m of samples) {
    const [depth, across, yaw, target] = m.slice(2).map(Number);
    assert.ok(depth >= 2.19 && depth <= 3.11 && Math.abs(across) <= 2.36 && Math.abs(yaw) <= 62.01 && Math.abs(target) <= 62.01, m[0]);
    assert.ok((depth/5)**2 + (across/4)**2 <= 1, 'goalie center crossed the painted ellipse');
  }
  for (const [, label] of probes) {
    const start = t.indexOf('SA_NHL_CREASE_SAMPLE ' + label);
    assert.ok(start >= 0, label);
    const ending = t.slice(start + 24).search(/SA_NHL_CREASE_(?:SAMPLE|SAVE)/);
    assert.ok(ending >= 0, label + ' needs following event');
    const settled = samples.filter(m => m[1] === label.split('-')[0] && m.index > start && m.index < start + 24 + ending).slice(-3);
    assert.equal(settled.length, 3, label);
    for (const m of settled) {
      const sign = label === 'home-left' || label === 'away-right' || label === 'away-behind' ? -1 : 1;
      // Behind home is to the positive-Y side; behind away uses negative-Y but positive local yaw.
      const expectedYaw = label === 'away-behind' ? 1 : sign;
      assert.ok(Number(m[4]) * expectedYaw > 30, label + ' ' + m[0]);
      if (label.endsWith('behind')) assert.ok(Number(m[6]) < 0, label + ' did not cross behind goalie');
    }
  }
  for (const s of saves) assert.ok(t.includes('SA_NHL_CREASE_SAVE goalie=' + s.goalie + ' kind=' + s.save), 'save not exercised: ' + s.goalie);
  console.log('NHL crease: facing opposed approaches, behind-net clamp, ellipse bounds and both saves verified in ' + samples.length + ' samples');
}
