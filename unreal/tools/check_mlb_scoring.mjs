import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const [out, log] = process.argv.slice(2);
if (!out) throw new Error('Usage: node unreal/tools/check_mlb_scoring.mjs <fixture-path> [native-log-path]');
const source = readFileSync(new URL('../fixtures/mlb.matchbridge.jsonl', import.meta.url), 'utf8').trim().split(/\r?\n/).map(JSON.parse);
const init = { ...source[0], sessionId: 'sess-mlb-scoring-check', matchId: 'mlb-scoring-check' };
const top = source.filter(e => e.kind === 'AT_BAT' && e.payload.half === 'top').slice(0, 3).map(e => e.payload);
const bottom = source.find(e => e.kind === 'AT_BAT' && e.payload.half === 'bottom').payload;
const [a, b] = top.map(p => p.batter);
if (!log) {
  let away = 0;
  const seq = [];
  function event(t, kind, payload, half = 'top') {
    seq.push({ schema: init.schema, type: 'SportEvent', sessionId: init.sessionId, seq: seq.length + 1, t, kind, sport: 'mlb',
      payload: { ...payload, inning: 1, half }, score: { home: 0, away } });
  }
  event(0, 'INNING_START', {});
  event(.2, 'AT_BAT', top[0]);
  event(.6, 'HIT', { by: a, bases: 3, team: 'away' });
  event(2.4, 'AT_BAT', top[1]);
  event(2.8, 'HIT', { by: b, bases: 2, team: 'away' });
  event(3.2, 'RUNNER_DECISION', { runner: b, decision: 'ADVANCE', base: 2, to: 3 });
  away = 1;
  event(3.8, 'RUN_SCORES', { runner: a, team: 'away' });
  event(4.2, 'RUN_SCORES', { runner: a, team: 'away' }); // deliberate duplicate, same score stamp
  away = 2;
  event(4.6, 'RUN_SCORES', { runner: b, team: 'away' });
  event(5, 'AT_BAT', top[2]);
  event(5.4, 'INNING_END', {});
  event(5.8, 'INNING_START', {}, 'bottom');
  event(6.2, 'AT_BAT', bottom, 'bottom');
  writeFileSync(out, [init, ...seq].map(x => JSON.stringify(x)).join('\n') + '\n', { flag: 'wx' });
} else {
  const t = readFileSync(log, 'utf8');
  const index = marker => {
    const first = t.indexOf(marker);
    assert.ok(first >= 0, marker + ' is missing');
    assert.equal(t.indexOf(marker, first + marker.length), -1, marker + ' was repeated');
    return first;
  };
  const qa = index('SA_MLB_SCORE_QUEUE id=' + a + ' home=0 away=1');
  const duplicate = index('SA_MLB_SCORE_DUP id=' + a);
  const qb = index('SA_MLB_SCORE_QUEUE id=' + b + ' home=0 away=2');
  const half = index('SA_MLB_SCORE_HALF side=bottom pending=2');
  assert.ok(qa < duplicate && duplicate < qb && qb < half);
  const arrivals = [a, b].map(id => {
    const arrival = index('SA_MLB_SCORE_ARRIVED id=' + id + ' home=0 away=2');
    const retire = index('SA_MLB_SCORE_RETIRE id=' + id + ' reason=arrived');
    const touches = [...t.matchAll(new RegExp('SA_MLB_TOUCH id=' + id + ' base=(\\d)', 'g'))].map(m => Number(m[1]));
    assert.deepEqual(touches, [1, 2, 3, 4]);
    assert.ok(half < arrival && arrival < retire);
    assert.ok(!t.includes('SA_MLB_SCORE_RETIRE id=' + id + ' reason=timeout'));
    return arrival;
  });
  assert.ok(arrivals[0] < arrivals[1]);
  console.log('Two scores: confirmed scoreboard, duplicate ignored, both runners touched home in order after the inning changed and retired once');
}
