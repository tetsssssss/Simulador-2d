import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const [out, log] = process.argv.slice(2);
if (!out) throw new Error('Usage: node unreal/tools/check_mlb_runner_route.mjs <fixture-path> [native-log-path]');
const source = readFileSync(new URL('../fixtures/mlb.matchbridge.jsonl', import.meta.url), 'utf8').trim().split(/\r?\n/).map(JSON.parse);
const init = { ...source[0], sessionId: 'sess-mlb-route-check', matchId: 'mlb-route-check' };
const [first, second] = source.filter(e => e.kind === 'AT_BAT').slice(0, 2).map(e => e.payload);
const a = first.batter, b = second.batter;
const events = [];
function emit(t, kind, fields = {}) {
  events.push({ schema: init.schema, type: 'SportEvent', sessionId: init.sessionId, seq: events.length + 1, t, kind, sport: 'mlb',
    payload: { inning: 1, half: 'top', ...fields }, score: { home: 0, away: 0 } });
}
const hit = (t, id) => emit(t, 'HIT', { by: id, bases: 1, team: 'away' });
const route = (t, runner, decision, base, to) => emit(t, 'RUNNER_DECISION', { runner, decision, base, to, team: 'away' });
if (!log) {
  emit(0, 'INNING_START');
  emit(.15, 'AT_BAT', first);
  hit(.60, a);
  route(1, a, 'ADVANCE', 1, 2);
  route(1.4, a, 'ADVANCE', 1, 2);
  hit(1.8, a);
  route(2.2, a, 'ADVANCE', 2, 3);
  route(2.6, a, 'HOLD', 3, 3);
  emit(6.8, 'AT_BAT', second);
  hit(7.2, b);
  route(11.5, b, 'ADVANCE', 1, 2);
  route(12.5, b, 'RETURN', 1, 1);
  route(15, b, 'STEAL', 1, 2);
  emit(16, 'STOLEN_BASE', { runner: b, base: 2, team: 'away' });
  writeFileSync(out, [init, ...events].map(x => JSON.stringify(x)).join('\n') + '\n');
} else {
  const t = readFileSync(log, 'utf8');
  function touches(id) {
    return [...t.matchAll(new RegExp('SA_MLB_TOUCH id=' + id + ' base=(\\d)', 'g'))].map(m => Number(m[1]));
  }
  function plans(id) {
    return [...t.matchAll(new RegExp('SA_MLB_ROUTE id=' + id + ' order=(\\w+) from=(\\d) to=(\\d) accepted=(\\d) pending=([0-4,]*)', 'g'))]
      .map(m => m.slice(1).join('|'));
  }
  assert.deepEqual(touches(a), [1, 2, 3]);
  assert.deepEqual(touches(b), [1, 1, 2]);
  assert.deepEqual(plans(a), ['advance|0|1|1|1', 'advance|1|2|1|1,2', 'advance|1|2|0|1,2',
    'advance|0|1|0|1,2', 'advance|2|3|1|1,2,3', 'hold|3|3|1|1,2,3']);
  assert.deepEqual(plans(b), ['advance|0|1|1|1', 'advance|1|2|1|2', 'return|1|1|1|1', 'advance|1|2|1|2']);
  console.log('MLB runner route: rapid advance, duplicate hit and target, hold, return, and confirmed steal verified');
}
