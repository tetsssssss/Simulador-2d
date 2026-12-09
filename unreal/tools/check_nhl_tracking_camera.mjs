import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const [out,log,legacy]=process.argv.slice(2);
if(!out)throw new Error('Usage: node unreal/tools/check_nhl_tracking_camera.mjs <replay> [native-log] [legacy-log]');
const raw=readFileSync(new URL('../fixtures/nhl.matchbridge.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse);
const init={...raw[0],sessionId:'sess-nhl-camera-check',matchId:'nhl-camera-check'};
const save=side=>raw.find(m=>m.kind==='SAVE'&& m.payload.team===side).payload;
const probe=(t,label,x,y)=>[t,'SA_TEST_PUCK',{label,x,y}];
if(!log){
  const seq=[[0,'PERIOD_START',{}],probe(.5,'board-setup',146,80),
    probe(2,'board-1',147.8,82),probe(2.24,'board-2',144.3,79),
    probe(2.48,'board-3',148,82),probe(2.72,'board-4',144.9,79),
    probe(2.96,'board-5',147.9,82),probe(3.2,'board-6',144.6,79),probe(3.44,'board-7',147.7,82),
    probe(4.1,'crossing',72,46),probe(5.4,'home-back',5,61),
    [7.3,'SAVE',{...save('away'),cover:true,rebound:false}],
    probe(9,'restart',100,42.5),probe(10.5,'away-back',195,27),
    [12.75,'SAVE',{...save('home'),cover:false,rebound:true}],
    [13.8,'REBOUND',{team:'home'}],[15.3,'PERIOD_END',{}]];
  writeFileSync(out,[init,...seq.map(([t,kind,payload],i)=>({schema:init.schema,type:'SportEvent',seq:i+1,t,kind,sport:'nhl',sessionId:init.sessionId,
    score:{home:0,away:0},payload:{period:1,clock:1200-t,...payload}}))].map(x=>JSON.stringify(x)).join('\n')+'\n',{flag:'wx'});
}else{
 const parse=file=>{
   const segments=[];let active;
   for(const line of readFileSync(file,'utf8').split(/\r?\n/)){
     const m=line.match(/SA_NHL_CAMERA_MARK label=([\w-]+)/);
     if(m){active={key:m[1],data:[]};segments.push(active);}
     const f=line.match(/SA_NHL_CAMERA_FRAME mode=(\d) cut=(\d) dt=([0-9.]+) d=([0-9.]+) turn=([0-9.]+) zoom=([0-9.]+) px=(-?[0-9.]+) py=(-?[0-9.]+) eyeZ=([0-9.]+) yaw=(-?[0-9.]+) puck=(\d) net=(\d) phase=(\d)/);
     if(active&&f){const [mode,cut,dt,d,turn,zoom,px,py,z,yaw,puck,net,phase]=f.slice(1).map(Number);if([0,1].includes(mode)&&!cut&&dt>0)active.data.push({dt,d,turn,zoom,px,py,z,yaw,puck,net,phase});}
   }
   return segments;
 };
 const segments=parse(log), frames=segments.flatMap(s=>s.data), at=k=>segments.find(s=>s.key===k)?.data??[];
 assert.ok(frames.length>120);
 assert.ok(frames.every(x=>x.d<=4600*x.dt+1.3&&x.turn<=62*x.dt+.12&&x.zoom<=14*x.dt+.06),'camera exceeded its motion caps');
 const board=segments.filter(s=>/^board-\d+$/.test(s.key)).flatMap(s=>s.data);
 assert.ok(board.length>32 && board.every(x=>x.puck&&x.py>1050),'puck not framed along boards');
 for(const [label,sign] of [['home-back',-1],['away-back',1]]){
   const hit=at(label).filter(x=>x.px*sign>2800).slice(-20);
   assert.equal(hit.length,20,label);
   assert.ok(hit.every(x=>x.puck&&x.net&&x.z>2180),label+' puck and net must share the elevated frame');
 }
 const covered=frames.filter(x=>x.phase===7), loose=frames.filter(x=>x.phase===3);
 assert.ok(covered.length>12 && covered.slice(-12).every(x=>x.puck&&x.net&&x.d<3),'cover should settle without pan');
 assert.ok(loose.length>15 && loose.slice(-12).every(x=>x.puck),'loose rebound left frame');
 const wobble=x=>x.slice(1).reduce((p,n,i)=>p+Math.abs(n.yaw-x[i].yaw),0);
 if(legacy){
   const old=parse(legacy).filter(s=>/^board-\d+$/.test(s.key)).flatMap(s=>s.data);
   assert.ok(old.length>32 && wobble(board)<wobble(old)*.9,'board-side pan did not improve');
   console.log('Board sequence total yaw legacy/current: '+wobble(old).toFixed(2)+' / '+wobble(board).toFixed(2)+' degrees');
 }
 console.log('NHL camera: board battles, both goal backs, covered and loose puck verified');
}
