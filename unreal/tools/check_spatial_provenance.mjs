import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const [out, log] = process.argv.slice(2);
if (!out) throw new Error('Usage: node unreal/tools/check_spatial_provenance.mjs <fixture> [native-log]');
const source = readFileSync(new URL('../fixtures/mlb.matchbridge.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse);
const init={...source[0],sessionId:'sess-spatial-check',matchId:'spatial-check'};
const data = k => source.find(e=>e.kind===k).payload;
const p = {...data('PITCH')}, c = {...data('CONTACT')};
delete p.x; delete p.z; delete p.mph; delete c.dist; delete c.spray; delete c.apex;
if (!log) {
  const events = [[0,'INNING_START',data('INNING_START')],[.1,'AT_BAT',data('AT_BAT')],
    [.4,'PITCH',{...p,x:0,z:0,mph:95}],[1.5,'PITCH',{...p,x:0,mph:95}],
    [2.5,'PITCH',{...p,x:'0',z:2,mph:95}],[3.5,'PITCH',{...p,x:28,z:2,mph:95}],
    [4.5,'PITCH',{...p,x:-1.25,z:2.5,mph:95}],
    [5.6,'CONTACT',{...c,spray:30,dist:100,apex:10}],
    [7,'CONTACT',{...c,spray:0,apex:0}],[8.2,'CONTACT',{...c,spray:0,dist:5000,apex:-1}],
    [9.4,'CONTACT',{...c,spray:0,dist:100,apex:5}]];
  writeFileSync(out,[init,...events.map(([t,kind,payload],i)=>({schema:init.schema,type:'SportEvent',sessionId:init.sessionId,sport:'mlb',seq:i+1,t,kind,payload,score:{home:0,away:0}}))].map(x=>JSON.stringify(x)).join('\n')+'\n',{flag:'wx'});
} else {
  const s=readFileSync(log,'utf8');
  const traces=[...s.matchAll(/SA_SPATIAL kind=(\w+) state=(\w+) auxiliary=(\w+) x=([-0-9.]+) y=([-0-9.]+) z=([-0-9.]+) arc=([-0-9.]+) labelled=(\d)/g)]
    .map(m=>({kind:m[1],state:m[2],aux:m[3],xyz:m.slice(4,7).map(Number),arc:Number(m[7]),label:Number(m[8])}));
  const pitches=traces.filter(x=>x.kind==='PITCH');
  assert.deepEqual(pitches.map(x=>x.state),['valid','missing','invalid','invalid','valid']);
  assert.deepEqual(pitches.map(x=>x.label),[1,0,0,0,1]);
  assert.deepEqual(pitches.map(x=>x.xyz),[[0,0,0],[0,0,110],[0,0,110],[0,0,110],[0,-38.1,76.2]]);
  const hits=traces.filter(x=>x.kind==='CONTACT');
  assert.deepEqual(hits.map(x=>x.state),['valid','missing','invalid','valid']);
  assert.deepEqual(hits.map(x=>x.aux),['valid','valid','invalid','valid']);
  assert.deepEqual(hits.map(x=>x.label),[1,1,0,1]);
  assert.deepEqual(hits[0].xyz,[2639.65,1524,20]);  // 100 ft at 30 degrees, then UE cm
  assert.equal(hits[1].arc,0); // valid zero is accepted, never interpreted as absent
  assert.deepEqual(hits[3].xyz,[3048,0,20]);
  assert.ok(hits[2].xyz[0] < 400 * 30.48,'invalid distance cannot launch outside the venue');
  console.log('MLB provenance: valid zero, incomplete pair, wrong type, out-of-bounds, feet-to-cm and HUD status verified');
}
