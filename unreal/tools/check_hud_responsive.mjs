import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
const [out,...checks]=process.argv.slice(2);
if(!out) throw new Error('Usage: node unreal/tools/check_hud_responsive.mjs <fixture> [native-log ...]');
const raw=readFileSync(new URL('../fixtures/mlb.matchbridge.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse);
const original=raw[0];
const init={...original,sessionId:'sess-hud-layout',matchId:'hud-layout',teams:{
 home:{...original.teams.home,name:'Nova York Metropolitanos da Liga Atlântica de Beisebol Profissional Oeste'},
 away:{...original.teams.away,name:'Boston Estrelas do Campeonato Internacional de Beisebol Profissional do Atlântico'}}};
const data=k=>raw.find(e=>e.kind===k).payload;
if(!checks.length){
  const events=[[0,'INNING_START',data('INNING_START')],[.1,'AT_BAT',data('AT_BAT')],[.8,'PITCH',data('PITCH')],[1.4,'STRIKE',data('STRIKE')],
    [2,'PITCH',data('PITCH')],[2.6,'CONTACT',data('CONTACT')],[3.2,'HIT',data('HIT')],
    [4.3,'SA_TEST_HUD_NEXT',{}],[5.7,'SA_TEST_HUD_NEXT',{}],[7,'SA_TEST_HUD_NEXT',{}]];
  writeFileSync(out,[init,...events.map(([t,kind,payload],i)=>({schema:init.schema,type:'SportEvent',sessionId:init.sessionId,sport:'mlb',seq:i+1,t,kind,payload,
    score:{home:129,away:118}}))].map(x=>JSON.stringify(x)).join('\n')+'\n',{flag:'wx'});
}else for(const file of checks){
  const blocks=[];let b;const toggles=[];
  for(const row of readFileSync(file,'utf8').split(/\r?\n/)){
    const m=row.match(/SA_HUD_LAYOUT w=(\d+) h=(\d+) pref=(\d) compact=(\d) count=(\d+) score=(\d+):(\d+)/);
    if(m){const [w,h,pref,compact,count,away,home]=m.slice(1).map(Number);b={w,h,pref,compact,count,away,home,parts:{}};blocks.push(b);}
    const t=row.match(/SA_HUD_TOGGLE pref=(\d)/);if(t)toggles.push(+t[1]);
    const r=row.match(/SA_HUD_(RECT|TEXT) tag=(\w+) x=([-0-9.]+) y=([-0-9.]+) w=([0-9.]+) h=([0-9.]+)(?: clip=(\d) text=(.*))?/);
    if(r&&b){const [x,y,w,h]=r.slice(3,7).map(Number);b.parts[r[2]]={x,y,w,h,clip:+(r[7]??0),t:r[8]??''};}
  }
  const shown=blocks.filter(r=>r.away===118&&r.home===129);
  assert.ok(shown.length>=4);
  const size=[shown[0].w,shown[0].h];
  assert.ok(['800x600','1920x1080'].includes(size.join('x')));
  assert.deepEqual(toggles,[1,2,0]);
  for(const pref of [0,1,2]){
    const x=shown.find(r=>r.pref===pref&&r.count>0);
    assert.ok(x,'missing rendered preset '+pref);
    const fit=x.parts;
    assert.equal(x.compact,pref===1||(pref===0&&x.w===800)?1:0);
    assert.ok(!x.compact||x.count===1);
    for(const [k,v] of Object.entries(fit)){
      assert.ok(v.x>=-.1&&v.y>=-.1&&v.x+v.w<=x.w+.1&&v.y+v.h<=x.h+.1,JSON.stringify({k,v,x}));
    }
    assert.equal(fit.score.t,'118 x 129');
    assert.equal(fit.score.clip,0);
    assert.ok(fit.score.h>=15);
    assert.ok(fit.away_role.t.includes('VISITANTE')&&fit.away_role.t.includes('BOS'));
    assert.ok(fit.home_role.t.includes('MANDANTE')&&fit.home_role.t.includes('NYY'));
    assert.ok(fit.away_name.x+fit.away_name.w<fit.score.x, 'away overlaps score');
    assert.ok(fit.score.x+fit.score.w<fit.home_name.x, 'home overlaps score');
    assert.ok(fit.caption.t.includes('ilustrativ')|| fit.caption.t.includes('Ilustrativ'));
    assert.ok(fit.status.t.includes('Câmera')&&fit.controls.t.includes('H: painel')&&fit.controls.t.includes('C: câmera')&&!fit.controls.clip);
    assert.ok(fit.latest.t.startsWith('Mais recente: '), 'last play relies on color only');
    assert.ok(fit.board.y+fit.board.h<=.26*x.h && fit.ticker.x+fit.ticker.w<=.47*x.w && fit.ticker.y>=.65*x.h);
    assert.ok(fit.footer.y>=.85*x.h);
  }
  const long=shown.find(x=>x.parts.away_name?.clip||x.parts.home_name?.clip);
  assert.ok(long,'long-name fixture did not exercise shrinking/fallback');
  console.log('HUD '+size.join('x')+': auto/compact/full, three-digit score, names, labels, controls and clear center verified');
}
