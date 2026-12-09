import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
const [out, log, comparison] = process.argv.slice(2);
if (!out) throw new Error('Usage: node unreal/tools/check_mlb_tracking_camera.mjs <replay> [native-log] [legacy-native-log]');
const raw=readFileSync(new URL('../fixtures/mlb.matchbridge.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse);
const init={...raw[0],sessionId:'sess-mlb-camera-smooth',matchId:'mlb-camera-smooth'};
const data=k=>raw.find(x=>x.kind===k).payload;
const pitch=data('PITCH'), contact=data('CONTACT');
if (!log) {
  const list=[[0,'INNING_START',data('INNING_START')],[.1,'AT_BAT',data('AT_BAT')],
    [.5,'PITCH',pitch],[1.4,'CONTACT',{...contact,spray:6,dist:60,apex:8,foul:false}],
    [2.55,'OUT',data('OUT')],[3.1,'AT_BAT',data('AT_BAT')],[4.2,'PITCH',pitch],
    [5.1,'CONTACT',{...contact,spray:14,dist:280,apex:46,foul:false}],
    [7.9,'HIT',data('HIT')],[8.5,'AT_BAT',data('AT_BAT')],[9.8,'PITCH',pitch],
    [10.6,'CONTACT',{...contact,spray:-68,dist:145,apex:22,foul:true}],
    [12.45,'FOUL',data('FOUL')],[13.2,'PITCH',pitch],[15.4,'BALL',data('BALL')]];
  writeFileSync(out,[init,...list.map(([t,kind,payload],i)=>({schema:init.schema,type:'SportEvent',seq:i+1,t,kind,payload,sport:'mlb',
    sessionId:init.sessionId,score:{home:0,away:0}}))].map(x=>JSON.stringify(x)).join('\n')+'\n',{flag:'wx'});
} else {
  const parse=p=>{
    const sections=[];let active=null;
    for(const row of readFileSync(p,'utf8').split(/\r?\n/)){
      const marker=row.match(/SA_MLB_CAMERA_MARK kind=(\w+)/);
      if(marker){active={kind:marker[1],data:[]};sections.push(active);}
      const f=row.match(/SA_MLB_CAMERA_FRAME mode=(\d) cut=(\d) dt=([0-9.]+) d=([0-9.]+) turn=([0-9.]+) zoom=([0-9.]+) z=([0-9.]+) fov=([0-9.]+) yaw=(-?[0-9.]+) ball=(\d) plate=(\d)/);
      if(active&&f){const [mode,cut,dt,d,turn,zoom,z,fov,yaw,ball,plate]=f.slice(1).map(Number);if(mode===1&&!cut&&dt>0)active.data.push({dt,d,turn,zoom,z,fov,yaw,ball,plate});}
    }
    return sections;
  };
  const s=parse(log), all=s.flatMap(x=>x.data);
  const shots=s.filter(x=>x.kind==='CONTACT'), pitchAgain=s.filter(x=>x.kind==='PITCH').at(-1);
  assert.equal(shots.length,3);
  assert.ok(all.length>=90);
  assert.ok(all.every(f=>f.d<=5200*f.dt+1.2 && f.turn<=85*f.dt+.12 && f.zoom<=24*f.dt+.08),'position, rotation or lens moved too fast');
  const bands=shots.map(x=>x.data);
  assert.ok(bands.every(x=>x.length>8));
  const [short,long,foul]=bands;
  assert.ok(Math.max(...short.map(f=>f.z))<2550,'short infield hit jumped to distant camera');
  assert.ok(Math.max(...long.map(f=>f.z))>3700,'camera did not follow the outfield hit');
  assert.ok(Math.max(...foul.map(f=>Math.abs(f.yaw)))>12,'foul did not steer the camera sideways');
  const share=x=>x.reduce((acc,f)=>acc+f.ball,0)/x.length;
  for(const [i,x] of bands.entries()) assert.ok(share(x)>.78,'ball visibility too low on contact '+(i+1)+': '+share(x));
  const end=pitchAgain.data.at(-1);
  assert.ok(end && end.z<1490 && end.plate && Math.abs(end.yaw)<4,'Return pitch did not settle at home plate');
  const maximum=arr=>Math.max(...arr.map(f=>f.d/f.dt));
  if(comparison){
    const legacy=parse(comparison).flatMap(x=>x.data);
    assert.ok(legacy.length>=90);
    assert.ok(maximum(legacy)>1.12*maximum(all),'comparison did not demonstrate a sharper legacy transition');
    console.log('Peak translation legacy/current: '+maximum(legacy).toFixed(0)+' / '+maximum(all).toFixed(0)+' cm/s');
  }
  console.log('MLB camera: short, long and foul framing '+bands.map(x=>(100*share(x)).toFixed(1)+'%').join(' / ')+', bounded motion and return to plate verified');
}
