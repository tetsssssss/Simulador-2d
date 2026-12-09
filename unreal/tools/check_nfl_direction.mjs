import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const [fixture, log] = process.argv.slice(2);
if (!fixture) throw new Error('Usage: node unreal/tools/check_nfl_direction.mjs <fixture> [native-log]');
const src = readFileSync(new URL('../fixtures/nfl.matchbridge.jsonl', import.meta.url), 'utf8').trim().split(/\r?\n/).map(JSON.parse);
const init = { ...src[0], matchId: 'nfl-direction-check', sessionId: 'sess-nfl-direction-check' };
const state = (possession, ballOn, down, distance) => ({ possession, ballOn, down, distance, clock: 895, quarter: 1 });
const h = state('home', 25, 2, 7), a = state('away', 60, 1, 10);
const qb = side => init.lineups[side].find(p => p.pos === 'QB').id;
const wr = side => init.lineups[side].find(p => p.pos === 'WR').id;
const db = init.lineups.away.find(p => ['CB','DB'].includes(p.pos)).id;
if (!log) {
  const events = [[0,'PLAY_START',h],[.6,'SNAP',{losX:35,down:2,distance:7}],
    [1.5,'PASS_ATTEMPT',{passer:qb('home'), target:wr('home'), airYards:15}], [2.3,'INTERCEPTION',{by:db,x:50}],
    [3.2,'WHISTLE',{spotX:50}],[3.3,'PLAY_END',{...h,after:a}],
    [5,'PLAY_START',a],[5.6,'SNAP',{losX:70,down:1,distance:10}],
    [6.5,'PASS_ATTEMPT',{passer:qb('away'),target:wr('away'),airYards:15}], [7.4,'WHISTLE',{spotX:85}],
    [9.2,'PUNT',state('away',55,4,8)],[11,'FIELD_GOAL',state('away',76,4,4)]];
  writeFileSync(fixture, [init, ...events.map(([t,kind,payload],i) => ({ schema:init.schema,type:'SportEvent',sport:'nfl',
    sessionId:init.sessionId,seq:i+1,t,kind,payload,score:{home:0,away:0} }))].map(e=>JSON.stringify(e)).join('\n')+'\n', {flag:'wx'});
} else {
  const s = readFileSync(log,'utf8');
  const rows = [...s.matchAll(/SA_NFL_SET home=(\d) line=(-?[\d.]+) off=(\d+) def=(\d+) errors=(\d+)/g)].map(m=>m.slice(1).map(Number));
  assert.deepEqual(rows.slice(-4), [[1,35,11,11,0],[0,50,11,11,0],[0,55,11,11,0],[0,34,11,11,0]]);
  const traces = k => [...s.matchAll(new RegExp('SA_NFL_'+k+' ([0-9.-]+)', 'g'))].map(m=>Number(m[1]) + 0);
  assert.deepEqual(traces('SNAP_QB_DX'),[-2,2]);
  assert.deepEqual(traces('PASS_X'),[50,35]);
  assert.deepEqual(traces('INTERCEPTION_X'),[50]);
  assert.deepEqual(traces('WHISTLE_X'),[50,35]);
  assert.deepEqual(traces('PUNT_X'),[10]);
  assert.deepEqual(traces('FG_X'),[0]);
  console.log('NFL: geometry for both formations, turnover continuity, opposing passes, quarterback dropbacks and away kicks verified');
}
