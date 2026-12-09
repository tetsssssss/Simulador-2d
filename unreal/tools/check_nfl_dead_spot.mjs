import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const [fixture, log] = process.argv.slice(2);
if (!fixture) throw new Error('Usage: node unreal/tools/check_nfl_dead_spot.mjs <fixture> [native-log]');
const source = readFileSync(new URL('../fixtures/nfl.matchbridge.jsonl', import.meta.url), 'utf8');
const init = { ...JSON.parse(source.split(/\r?\n/)[0]), matchId:'nfl-dead-spot-check', sessionId:'sess-nfl-dead-spot-check' };
const p = (side, pos) => init.lineups[side].find(x => x.pos === pos).id;
const start = (possession, ballOn) => ({ quarter:1,clock:893,down:2,distance:8,possession,ballOn });
const qb = p('home','QB'), receiver = p('home','WR'), db = init.lineups.away.find(x => ['CB','DB'].includes(x.pos)).id;
const playEnd = { ...start('home',25),after:{ possession:'away',ballOn:13,down:1,distance:10 } };
if (!log) {
  const events = [
    [0,'PLAY_START',start('home',25)],[.5,'PASS_ATTEMPT',{passer:qb,target:receiver,airYards:7}],
    [1.2,'PASS_COMPLETE',{receiver,x:42}],[1.6,'WHISTLE',{spotX:48.5,contactX:7,yards:14,outcome:'COMPLETE'}],
    [1.61,'PLAY_END',playEnd],[2.1,'PASS_COMPLETE',{receiver,x:43}],[2.5,'WHISTLE',{spotX:47}],
    [3,'PLAY_START',start('home',38)],[3.5,'PASS_ATTEMPT',{passer:qb,target:receiver,airYards:25}],
    [3.95,'INCOMPLETE',{}],[4,'WHISTLE',{spotX:48,outcome:'INCOMPLETE'}],[4.8,'PLAY_END',playEnd],
    [5.2,'PLAY_START',start('away',60)],[5.8,'SACK',{qb:p('away','QB'),by:p('home','DL'),x:66}],
    [6.3,'WHISTLE',{spotX:65.8,contactX:-3,yards:-4,outcome:'SACK'}],[6.8,'PLAY_END',playEnd],
    [7.2,'PLAY_START',start('home',28)],[7.6,'INTERCEPTION',{by:db,x:55}],
    [8.1,'WHISTLE',{spotX:52.7,outcome:'INTERCEPTION'}],[8.8,'PLAY_END',playEnd],
    [9.2,'PLAY_START',start('home',15)],[9.6,'PASS_ATTEMPT',{passer:qb,target:receiver,airYards:12}],
    [10,'WHISTLE',{contactX:8,yards:12}],[10.8,'PLAY_END',playEnd],
    [11.2,'PLAY_START',start('away',30)],[11.6,'FUMBLE',{x:36}],
    [11.9,'WHISTLE',{spotX:900}],[12.6,'PLAY_END',playEnd],
    [13,'PLAY_START',start('home',44)],[13.5,'PASS_ATTEMPT',{passer:qb,target:receiver,airYards:6}],
    [13.8,'PLAY_END',playEnd],[14.7,'QUARTER_END',{quarter:1}]
  ];
  writeFileSync(fixture,[init,...events.map(([t,kind,payload],i)=>({schema:init.schema,type:'SportEvent',sessionId:init.sessionId,
    sport:'nfl',seq:i+1,t,kind,payload,score:{home:0,away:0}}))].map(e=>JSON.stringify(e)).join('\n')+'\n',{flag:'wx'});
} else {
  const body = readFileSync(log,'utf8');
  const shown = [...body.matchAll(/SA_NFL_WHISTLE_X ([-0-9.]+)/g)].map(m=>Number(m[1]) + 0);
  assert.deepEqual(shown,[48.5,48,54.2,52.7], 'only the first valid whistle of each play may mark an engine spot');
  const rows = [...body.matchAll(/SA_NFL_DEAD (lock|hold) kind=(\w+) source=(\w+) x=([-0-9.]+) y=([-0-9.]+) z=([-0-9.]+) priorX=([-0-9.]+) priorY=([-0-9.]+) priorZ=([-0-9.]+) held=(\d)/g)]
    .map(m=>({step:m[1],kind:m[2],source:m[3],pos:m.slice(4,7).map(Number),prior:m.slice(7,10).map(Number),held:Number(m[10])}));
  const locks = rows.filter(r=>r.step==='lock');
  assert.deepEqual(locks.map(r=>r.source),['engine','engine','engine','engine','missing','invalid','missing']);
  assert.deepEqual(locks.slice(0,4).map(r=>r.pos[0]),[48.5,48,54.2,52.7]);
  assert.ok(Math.abs(locks[0].pos[1]) > 100, 'completed pass must retain its displayed lateral location');
  for (const row of locks.slice(0,4)) {
    assert.equal(row.pos[1],row.prior[1]);
    assert.equal(row.pos[2],20);
  }
  for (const row of locks.slice(4)) assert.deepEqual(row.pos,row.prior,'bad/absent result must preserve the actual rendered position');
  let last;
  let observedLate = false;
  for (const row of rows) {
    assert.equal(row.held,0,'ball remained attached at or after the whistle');
    if (row.step==='lock') last=row;
    else { assert.deepEqual(row.pos,last.pos); if (row.kind==='PASS_COMPLETE') observedLate=true; }
  }
  assert.ok(observedLate);
  assert.ok(rows.filter(r=>r.step==='hold').length>=7);
  console.log('NFL dead spot: gain, incomplete, away sack, turnover, missing/invalid inputs and stationary detached ball verified');
}
