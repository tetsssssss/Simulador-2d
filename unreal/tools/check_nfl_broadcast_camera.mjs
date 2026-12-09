import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const [out,log,legacy]=process.argv.slice(2);
if(!out)throw new Error('Usage: node unreal/tools/check_nfl_broadcast_camera.mjs <replay> [native-log] [legacy-log]');
const source=readFileSync(new URL('../fixtures/nfl.matchbridge.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse);
const init={...source[0],sessionId:'sess-nfl-broadcast',matchId:'nfl-broadcast'};
const p=(side,keys)=>init.lineups[side].find(e=>keys.includes(e.pos)).id;
const qb=side=>p(side,['QB']), wr=side=>p(side,['WR']);
const rb=p('home',['RB','FB']), db=p('away',['DB','CB','S']), state=(possession,ballOn)=>({possession,ballOn,down:1,distance:10,quarter:1,clock:895});
const end=(t, possession,ballOn)=>[t,'PLAY_END',state(possession,ballOn)];
if(!log){
  const ev=[[0,'PLAY_START',state('home',25)],[.8,'SNAP',{losX:35}],
    [1.3,'HANDOFF',{from:qb('home'),to:rb}],[2.5,'TACKLE',{by:db,carrier:rb,x:44}],
    [3.05,'WHISTLE',{spotX:44}],[3.06,'PLAY_END',state('home',25)],
    [4,'PLAY_START',state('home',16)],[5,'SNAP',{losX:26}],
    [5.8,'PASS_ATTEMPT',{passer:qb('home'),target:wr('home'),airYards:57,throwAway:false}],
    [7.95,'PASS_COMPLETE',{receiver:wr('home'),x:83}],[8.45,'WHISTLE',{spotX:86}],end(8.46,'home',16),
    [9.4,'PLAY_START',state('away',21)],[10.25,'SA_TEST_CAMERA_NEXT',{}],[10.9,'SNAP',{losX:31}],
    [11.6,'PASS_ATTEMPT',{passer:qb('away'),target:wr('away'),airYards:60,throwAway:false}],
    [13.8,'PASS_COMPLETE',{receiver:wr('away'),x:91}],[14.15,'WHISTLE',{spotX:91}],
    [14.65,'SA_TEST_CAMERA_NEXT',{}],[15.2,'SA_TEST_CAMERA_NEXT',{}],end(15.5,'away',21)];
  writeFileSync(out,[init,...ev.map(([t,kind,payload],i)=>({schema:init.schema,type:'SportEvent',sport:'nfl',sessionId:init.sessionId,
    seq:i+1,t,kind,payload,score:{home:0,away:0}}))].map(x=>JSON.stringify(x)).join('\n')+'\n',{flag:'wx'});
}else{
 const parse=file=>{
  let band; const segments=[]; const all=[];
  for(const row of readFileSync(file,'utf8').split(/\r?\n/)){
   const m=row.match(/SA_NFL_CAMERA_MARK kind=(\w+)/);
   if(m){band={k:m[1],a:[]};segments.push(band);}
   const f=row.match(/SA_NFL_CAMERA_FRAME mode=(\d) cut=(\d) dt=([0-9.]+) d=([0-9.]+) turn=([0-9.]+) zoom=([0-9.]+) line=(\d) ball=(\d) receiver=(\d) landing=(\d) home=(\d) lineX=(-?[0-9.]+) targetX=(-?[0-9.]+)/);
   if(f){const [mode,cut,dt,d,turn,zoom,line,ball,receiver,landing,home,lineX,targetX]=f.slice(1).map(Number);
    const x={mode,cut,dt,d,turn,zoom,line,ball,receiver,landing,home,lineX,targetX};
    all.push(x); if(band)band.a.push(x);}
  }
  return {all,segments};
 };
 const a=parse(log), all=a.all.filter(x=>!x.cut&&x.mode!==2&&x.dt>0);
 assert.ok(all.length>100);
 assert.deepEqual(a.all.filter(x=>x.cut).map(x=>x.mode),[0,1,2,0], 'only startup and explicit mode selection may cut');
 assert.ok(all.every(f=>f.d<=6300*f.dt+1.3&&f.turn<=70*f.dt+.13&&f.zoom<=25*f.dt+.09),'NFL camera exceeded continuous caps');
 const pull=(x,k)=>x.segments.filter(s=>s.k===k).map(s=>s.a);
 const keep=x=>x.reduce((sum,f)=>sum+(f.line&&f.ball),0)/x.length;
 assert.ok(pull(a,'SNAP').every(g=>g.length>10&&keep(g)>.96),'snap lost the line or ball');
 assert.ok(pull(a,'HANDOFF').every(g=>g.length>10&&keep(g)>.96),'run lost the line or ball');
 const passes=pull(a,'PASS_ATTEMPT');
 assert.equal(passes.length,2);
 for(const [i,g] of passes.entries()){
  assert.ok(g.length>20&&g.every(x=>x.home===(i?0:1)));
  assert.ok((g[0].targetX-g[0].lineX)*(i?-1:1)>4400,'deep receiver end is not ahead in its attack direction');
  assert.ok(g.filter(x=>x.receiver&&x.ball&&x.line).length/g.length>.95,'live receiver, ball and line lost shared framing');
  assert.ok(g.slice(-12).every(x=>x.line&&x.landing),'deep destination and line did not settle in frame');
 }
 const ratio=g=>g.filter(x=>x.landing&&x.line).length/g.length;
 if(legacy){
  const before=pull(parse(legacy),'PASS_ATTEMPT');assert.equal(before.length,2);
  const avg=z=>z.reduce((n,g)=>n+ratio(g),0)/z.length;
  assert.ok(avg(passes)>avg(before)+.07,'no framing improvement over legacy');
  console.log('Deep destination + line in frame legacy/current: '+(100*avg(before)).toFixed(1)+'% / '+(100*avg(passes)).toFixed(1)+'%');
 }
 console.log('NFL broadcast: snap, run, opposing deep passes, bounded camera and only three requested cuts verified');
}
