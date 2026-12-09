// NHL Partida 2D view: mount(root, deps) → dispose(). One rAF loop, one keydown listener, both released on dispose.
// Phase B: real lineups at the opening faceoff (cameras/visual). Phase F plugs the HockeySimulationEngine in `engine`.
import { D, teamBy, getRoster, rosterSource } from '../nhlData.js';
import { nhlColor } from '../teamColors.js';
import { buildLineup, faceoffSpots, skaterRecord } from './lineup.js';
import { createRinkRenderer, CAMERAS } from '../rink/rinkRenderer.js';
import { RINK, MIDY } from '../rink/geometry.js';
import { photoUrl } from '../photos.js';
import { getVisualMode, setVisualMode, VISUAL_MODES, AVATAR_STYLES, getAvatarStyle, setAvatarStyle } from '../../../core/render/avatars.js';
import { openAvatarEditor, avatarThumb } from '../../../core/ui/avatarEditor.js';
import { mountFocus } from '../../../core/ui/focusMode.js';
import { showFinal, hideFinal } from '../../../core/ui/finalOverlay.js';
import { nhlFinalData } from './final.js';
import { separateKits, textColorOn } from '../../../core/render/sprites.js';
import { createPresentation } from '../../../core/presentation/presentationEngine.js';
import { createCommentary } from '../../../core/commentary/commentaryEngine.js';
import { mountCommentaryPanel } from '../../../core/commentary/commentaryPanel.js';
import { mountEngineControls } from '../../../core/ui/engineControls.js';
import { readPending, writeResult, goTo } from '../../../core/career/bridge.js';
import { nhlLinesFromState } from '../career/nhlSpec.js';
import { createAtmosphere } from '../../../core/presentation/atmosphere.js';
import { getAudio } from '../../../core/audio/audioEngine.js';
import { NHL_ATMOSPHERE, nhlStands } from '../presentation/atmosphere.js';
import { mount3dOverlay } from '../../../core/render3d/overlay.js';
import { attachPinchZoom, ladderStep } from '../../../core/ui/touchZoom.js';
import { createInstantReplay, mountReplayControls } from '../../../core/ui/instantReplay.js';
import { commentaryPack } from '../../../core/commentary/packs.js';
import { getLocale } from '../../../core/i18n/i18n.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]));
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private */ } } };

export function mountMatch(root, deps = {}) {
  const pref = { home: store.get('asu_nhl_home') || 'BOS', away: store.get('asu_nhl_away') || 'TOR', camera: store.get('asu_nhl_cam') || 'BROADCAST', names: store.get('asu_nhl_names') !== '0', visual: getVisualMode(), debug: false };
  const view = { raf: 0, disposed: false, state: null, selected: null, renderer: null, engine: null, last: 0 };
  const teamOpts = sel => D.teams.map(t => `<option value="${t.abbr}" ${t.abbr === sel ? 'selected' : ''}>${esc(t.name)}</option>`).join('');
  root.innerHTML = `<div class="nhl-match">
    <div class="nhl-setup toolbar"><select id="awaySel">${teamOpts(pref.away)}</select><span class="muted">@</span><select id="homeSel">${teamOpts(pref.home)}</select>
      <span class="grow"></span><span id="unrealHost"></span><span class="muted small" id="srcNote"></span></div>
    <div class="nhl-bug" id="bug"></div>
    <div class="nhl-match-grid">
      <div class="nhl-ice-col"><div class="nhl-ice-wrap"><canvas id="rinkCanvas"></canvas><div class="nhl-pcard" id="pcard"></div><div class="evt-flash" id="evtFlash"></div></div>
        <div class="controls nhl-controls" id="controls">
          <div class="seg" id="camSeg">${Object.entries(CAMERAS).map(([k, c]) => `<button data-cam="${k}" class="${k === pref.camera ? 'on' : ''}">${c.label}</button>`).join('')}</div>
          <span id="ctrlExtra" class="ctrl-extra"></span><span class="grow"></span>
          <label class="chk"><input type="checkbox" id="optNames" ${pref.names ? 'checked' : ''}> Nomes</label>
          <label class="chk">Estilo <select id="optStyle">${AVATAR_STYLES.map(([k, l]) => `<option value="${k}" ${k === getAvatarStyle() ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="chk">Visual <select id="optVisual">${VISUAL_MODES.map(([k, l]) => `<option value="${k}" ${k === pref.visual ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="chk"><input type="checkbox" id="optDebug"> Rotas/Debug</label>
          <button id="focusBtn" class="primary" title="Só o rinque 2D em tela cheia (F)">⛶ Modo 2D</button>
        </div>
      </div>
      <aside class="nhl-side"><div id="liveComm"></div><div id="side"></div></aside>
    </div></div>`;
  const $ = s => root.querySelector(s);
  const canvas = $('#rinkCanvas');
  const audio = getAudio();
  // crowd stands: a stable proxy for the renderer, the real stands are rebuilt when the teams change
  const stands = { cur: null, draw: (c, a) => stands.cur?.draw(c, a), setIntensity: v => stands.cur?.setIntensity(v) };
  const renderer = view.renderer = createRinkRenderer(canvas, { ...deps, crowd: deps.crowd || stands });
  renderer.setCamera(pref.camera);

  const pend = readPending('nhl'); // career game handed over by the Career Hub
  view.pending = pend;
  async function setup() {
    $('#bug').innerHTML = '<div class="muted" style="padding:10px">Carregando elencos…</div>';
    if (pend) { pref.home = pend.h; pref.away = pend.a; $('#homeSel').value = pend.h; $('#awaySel').value = pend.a; }
    const [hr, ar] = pend ? [pend.rosters.home, pend.rosters.away] : await Promise.all([getRoster(pref.home), getRoster(pref.away)]);
    if (view.disposed) return;
    const [hk, ak] = separateKits([nhlColor(pref.home), nhlColor(pref.home, 1)], [nhlColor(pref.away), nhlColor(pref.away, 1)]);
    const home = { abbr: pref.home, name: teamBy(pref.home).name, brand: nhlColor(pref.home), color: hk[0], color2: hk[1], lineup: buildLineup(hr) };
    const away = { abbr: pref.away, name: teamBy(pref.away).name, brand: nhlColor(pref.away), color: ak[0], color2: ak[1], lineup: buildLineup(ar) };
    const src = [rosterSource(pref.home), rosterSource(pref.away)];
    $('#srcNote').textContent = pend ? `★ Jogo da carreira “${pend.careerName}” — o resultado volta para o Career Hub` : src.includes('snapshot') ? 'Elencos: snapshot local 2023-24 (NHL API indisponível)' : 'Elencos: NHL Web API';
    view.teams = { home, away };
    if (deps.createEngine) {
      view.engine = deps.createEngine({ home, away, seed: pend ? pend.seed : `${pref.away}@${pref.home}#${view.seedN || 0}` });
      if (pend) { $('#homeSel').disabled = true; $('#awaySel').disabled = true; }
      view.state = view.engine.state;
    } else view.state = faceoffState(home, away);
    startPresentation(`${pref.away}@${pref.home}`);
    drawBug(); drawSide();
  }

  // Opening faceoff (static) — used until/unless an engine drives the state.
  function faceoffState(home, away) {
    const players = [];
    for (const [side, team, dir] of [['home', home, 1], ['away', away, -1]]) {
      const spots = faceoffSpots(dir), L = team.lineup.lines[0], P = team.lineup.pairs[0], G = team.lineup.goalies[0];
      const slots = { C: L.C, LW: L.LW, RW: L.RW, LD: P.LD, RD: P.RD, G };
      for (const [slot, p] of Object.entries(slots)) {
        if (!p) continue;
        const r = skaterRecord(p, slot, side), sp = spots[slot];
        r.x = sp.x; r.y = sp.y; r.facing = dir > 0 ? 0 : Math.PI;
        players.push(r);
      }
    }
    return { t: 0, players, puck: { x: RINK.center, y: MIDY, z: 0, vx: 0, vy: 0, owner: null }, home, away, attack: { home: 1, away: -1 }, possession: null, period: 1, clock: 1200, score: { home: 0, away: 0 }, shots: { home: 0, away: 0 }, events: [] };
  }

  function drawBug() {
    const s = view.state; if (!s) return;
    const side = (k, right) => { const T = s[k]; return `<div class="nb-team ${right ? 'right' : ''} ${s.possession === k ? 'has-puck' : ''}" style="--tc:${T.brand || T.color}"><b>${esc(T.abbr)}</b><small>${esc(T.name.split(' ').slice(-1)[0])}</small><span class="nb-score">${s.score[k]}</span><span class="nb-sog">SOG ${s.shots[k]}</span></div>`; };
    const mm = Math.floor(s.clock / 60), ss = String(Math.floor(s.clock % 60)).padStart(2, '0');
    $('#bug').innerHTML = `${side('away', false)}<div class="nb-mid"><b>${['1st', '2nd', '3rd', 'OT'][Math.min(3, s.period - 1)]}</b><span>${mm}:${ss}</span>${s.strength ? `<em>${esc(s.strength)}</em>` : ''}</div>${side('home', true)}`;
  }

  function drawSide() {
    const s = view.state; if (!s) return;
    const onIce = k => s.players.filter(p => p.team === k);
    const row = p => `<div class="nhl-onice" data-pid="${esc(p.id)}"><img src="${esc(photoUrl(p.p))}" alt="" onerror="this.style.visibility='hidden'"><span class="no-num" style="background:${s[p.team].color};color:${textColorOn(s[p.team].color)};box-shadow:inset 0 0 0 1px ${s[p.team].color2 || 'transparent'}">${esc(p.num)}</span><b>${esc(p.last)}</b><small>${p.pos}</small>${p.energy != null ? `<i class="nhl-energy"><i style="width:${Math.round(p.energy * 100)}%"></i></i>` : ''}</div>`;
    $('#side').innerHTML = ['away', 'home'].map(k => `<div class="panel"><div class="panel-h"><b style="color:${s[k].color === '#111111' ? '#e9f0f7' : 'inherit'}">${esc(s[k].abbr)} · no gelo</b></div>${onIce(k).map(row).join('')}</div>`).join('') + (deps.sidePanels ? deps.sidePanels(s) : '');
  }

  // ---------- instant replay (goals; or the button for the last ~8 s): the engine is paused and a COPY of the state is rendered ----------
  const replay = createInstantReplay({ adapter: { snap: S => ({ t: S.t, lists: { players: S.players }, objs: { puck: S.puck } }), build: (S, l, o, t) => ({ ...S, players: l.players, puck: o.puck, t }) } });
  const replayUi = mountReplayControls(root.querySelector('.nhl-ice-wrap'), { onReplay: () => view.state && !view.simming && replay.now(view.state), onSkip: () => replay.skip() });
  // two-finger pinch = next camera on the ladder (closest -> widest), through the same buttons the user taps
  const un3d = mount3dOverlay({ canvas, sport: 'nhl', createRenderer: (stage, c3d) => import('../rink/rinkRenderer3d.js').then(m => m.createNhlRenderer3d(stage, { canvas3d: c3d, base: new URL('../../../', import.meta.url).pathname })), onFallback: () => { pref.visual = 'sheet'; setVisualMode('sheet'); const s = $('#optVisual'); if (s) s.value = 'sheet'; } });   // 3D (PlayCanvas) visual mode
  const unPinch = attachPinchZoom(canvas, s => { const next = ladderStep(['PUCK', 'BROADCAST', 'TACTICAL', 'FULL'], pref.camera, s); root.querySelector(`#camSeg [data-cam="${next}"]`)?.click(); });
  // ---------- frame loop ----------
  function frame(ts) {
    if (view.disposed || !canvas.isConnected) { dispose(); return; }
    const dt = view.last ? Math.min(0.1, (ts - view.last) / 1000) : 0; view.last = ts;
    let alpha = 1;
    if (view.engine && !view.paused && !view.simming && !replay.active) { alpha = view.engine.advance(dt); view.state = view.engine.state; if (!view.simming) replay.record(view.state); }
    if (view.engine && (view.uiT = (view.uiT || 0) + dt) > 0.25) { view.uiT = 0; drawBug(); if ((view.sideT = (view.sideT || 0) + 1) % 4 === 0) drawSide(); }
    const rp = view.state && !view.simming ? replay.step(dt, view.state) : null; replayUi.sync(!!rp, !!view.state && !view.simming);
    if (view.state) renderer.render(rp ? rp.state : view.state, rp ? rp.alpha : alpha, { replay: !!rp, camera: pref.camera, showNames: pref.names, visual: pref.visual, debug: pref.debug, selected: view.selected, drawDebug: deps.drawDebug });
    if (view.state) un3d.render(rp ? rp.state : view.state, rp ? rp.alpha : alpha, { replay: !!rp, camera: pref.camera, selected: view.selected });   // 3D mode (no-op otherwise)
    if (view.state?.players && !view.paused) { let v = 0, n = 0; for (const q of view.state.players) { if (q.onBench || q.goalie) continue; v += Math.hypot(q.vx || 0, q.vy || 0); n++; } audio.setBedLevel('skates', n ? Math.min(1, v / n / 24) : 0); } else audio.setBedLevel('skates', 0);
    drainEvents();
    pres.engine?.tick(dt);
    if (view.engine?.state.over && !view.finalShown && !view.simming) showFinalCard();
    if (pend && view.engine?.state.over && !view.reported) reportToCareer();
    if (deps.onFrame) deps.onFrame(view, dt);
    view.raf = requestAnimationFrame(frame);
  }

  // ---------- controls ----------
  $('#controls').addEventListener('click', e => { if (e.target.closest('button')) audio.play('uiTick', { category: 'UI' }); });
  $('#camSeg').onclick = e => { const k = e.target.dataset.cam; if (!k) return; pref.camera = k; store.set('asu_nhl_cam', k); root.querySelectorAll('#camSeg button').forEach(b => b.classList.toggle('on', b.dataset.cam === k)); };
  $('#optNames').onchange = e => { pref.names = e.target.checked; store.set('asu_nhl_names', pref.names ? '1' : '0'); };
  $('#optStyle').onchange = e => { setAvatarStyle(e.target.value); };
  $('#optVisual').onchange = e => { pref.visual = e.target.value; setVisualMode(pref.visual); };
  const unfocus = mountFocus(root.querySelector('.nhl-match'), { button: $('#focusBtn') });
  $('#optDebug').onchange = e => { pref.debug = e.target.checked; };
  $('#homeSel').onchange = e => { pref.home = e.target.value; store.set('asu_nhl_home', pref.home); restart(); };
  $('#awaySel').onchange = e => { pref.away = e.target.value; store.set('asu_nhl_away', pref.away); restart(); };
  canvas.addEventListener('click', ev => {
    const r = canvas.getBoundingClientRect(); const p = un3d.active ? un3d.pick(ev.clientX - r.left, ev.clientY - r.top) : renderer.pick(ev.clientX - r.left, ev.clientY - r.top);
    view.selected = p && view.selected !== p.id ? p.id : null;
    const el = $('#pcard');
    if (!view.selected) { el.classList.remove('show'); return; }
    el.innerHTML = `<span id="pcThumb"></span><div><b>${esc(p.name)}</b><div class="muted small">#${esc(p.num)} · ${p.pos} · ${esc(view.state[p.team].abbr)}</div>${p.energy != null ? `<div class="muted small">Energia ${Math.round(p.energy * 100)}%</div>` : ''}${p.goalie ? `<div class="muted small">Goleiro: ${esc(p.state || 'READY')}</div>` : p.skate ? `<div class="muted small">Patinação: ${esc(p.skate)}${p.back ? ' (de costas)' : ''}</div>` : ''}<button id="pcEdit" class="small">✎ Editar boneco</button></div>`;
    const tm = view.state[p.team] || {}, pid = p.p?.id ?? p.pid ?? p.id, ctxA = { sport: 'nhl', id: pid, color: tm.color, color2: tm.color2, number: p.num, kit: 'hockey', prop: 'stick' };
    if (pref.visual === 'photo') el.querySelector('#pcThumb').innerHTML = `<img src="${esc(photoUrl(p.p))}" alt="" onerror="this.style.visibility='hidden'">`; else el.querySelector('#pcThumb').appendChild(avatarThumb(ctxA));
    el.querySelector('#pcEdit').onclick = () => openAvatarEditor({ ...ctxA, name: p.name, pos: p.pos, role: p.goalie ? 'goalie' : 'skater', onSave: () => el.querySelector('#pcThumb').replaceChildren(avatarThumb(ctxA)) });
    el.classList.add('show');
  });
  // ---------- presentation (commentary) — one per engine run; events drained from state.events ----------
  const pres = { comm: null, engine: null, unmount: null, idx: 0 };
  function startPresentation(seed) {
    pres.unmount?.(); pres.engine?.dispose(); pres.unControls?.();
    const s0 = view.state;
    stands.cur = s0 ? nhlStands({ home: s0.home.abbr, away: s0.away.abbr, homeColor: s0.home.color, awayColor: s0.away.color }) : null;
    pres.atmosphere = createAtmosphere({ rules: NHL_ATMOSPHERE, audio, crowd: stands });
    pres.comm = createCommentary({ pack: commentaryPack('nhl', getLocale()), seed });
    pres.engine = createPresentation({ sport: 'nhl', listeners: [pres.comm, pres.atmosphere] });
    if (deps.commentaryCtx && s0) pres.atmosphere.refreshBaseline(deps.commentaryCtx(s0));
    pres.unmount = mountCommentaryPanel($('#liveComm'), pres.comm, { sport: 'nhl', voiceVolume: () => audio.volume('COMMENTARY') });
    pres.idx = 0;
    pres.comm.subscribe(l => { if (l.priority >= 3) flash(l.text, l.tone); });
    drawEngineControls();
  }
  // Big moments (goal, breakaway, big save…) flash over the ice for ~2.5 s.
  function flash(text, tone) {
    const el = $('#evtFlash'); if (!el) return;
    el.className = `evt-flash show tone-${tone}`; el.textContent = text;
    clearTimeout(view.flashT); view.flashT = setTimeout(() => { if (!view.disposed) el.classList.remove('show'); }, 2600);
  }
  // Speed / pause / simulation controls (only when an engine drives the match).
  function drawEngineControls() {
    pres.unControls?.(); pres.unControls = null;
    const e = view.engine, el = $('#ctrlExtra'); if (!el) return;
    if (!e?.setSpeed) { el.innerHTML = ''; return; }
    pres.unControls = mountEngineControls(el, { engine: e, view, storeKey: 'asu_nhl_speed', periodKey: s => s.period, labels: { period: 'Sim período' },
      onChunk: () => { drainEvents(); view.redraw(); }, onNewGame: () => { view.seedN = (view.seedN || 0) + 1; restart(); } });
  }
  function drainEvents() {
    const s = view.state, ev = s?.events; if (!ev || !pres.engine) return;
    if (pres.idx > ev.length) pres.idx = 0;
    if (pres.idx === ev.length) return;
    const ctx = deps.commentaryCtx ? deps.commentaryCtx(s) : {};
    while (pres.idx < ev.length) { const e = ev[pres.idx++]; pres.engine.emit(e, ctx); deps.onEvent?.(e, s, view); if (e.type === 'GOAL' && !view.simming) replay.trigger(s); }
  }
  function showFinalCard() {
    view.finalShown = true; const wrap = root.querySelector('.nhl-ice-wrap'); if (!wrap) return;
    const acts = [{ id: 'close', label: 'Ver o gelo', onClick: () => hideFinal(wrap) }];
    if (!pend) acts.unshift({ id: 'new', label: 'Nova partida', primary: true, onClick: () => { view.seedN = (view.seedN || 0) + 1; restart(); } });
    else acts.unshift({ id: 'hub', label: 'Voltar ao Career Hub ↩', primary: true, onClick: () => goTo('career') });
    showFinal(wrap, { ...nhlFinalData(view.engine.state), actions: acts });
    audio.play('uiConfirm', { category: 'UI' });
  }
  // career game finished → result (score + per-player lines keyed by raw roster id) back to the Career Hub
  function reportToCareer(S = view.engine.state) {
    view.reported = true;
    writeResult({ careerId: pend.careerId, key: pend.key, h: pend.h, a: pend.a, hs: S.score.home, as: S.score.away, ot: S.period >= 4, lines: nhlLinesFromState(S) });
    const el = $('#ctrlExtra');
    if (el) { el.insertAdjacentHTML('afterbegin', '<button class="primary" id="backHub">Voltar ao Career Hub ↩</button>'); el.querySelector('#backHub').onclick = () => goTo('career'); }
    flash('Resultado enviado para a carreira ★', 'score');
  }
  view.presentation = pres;
  function restart() { view.finalShown = false; hideFinal(root.querySelector('.nhl-ice-wrap') || root); view.engine?.dispose?.(); view.engine = null; view.state = null; setup().catch(err => { $('#bug').innerHTML = `<div class="nhl-notice bad">${esc(err.message)}</div>`; }); }

  function dispose() {
    if (view.disposed) return;
    view.disposed = true; view.unUnreal?.(); un3d?.(); unPinch?.(); replayUi.dispose(); audio.setBedLevel('skates', 0); unfocus?.(); cancelAnimationFrame(view.raf); renderer.dispose(); view.engine?.dispose?.(); pres.unmount?.(); pres.engine?.dispose(); pres.unControls?.();
    window.__nhlLoops = Math.max(0, (window.__nhlLoops || 1) - 1);
  }
  // Opção "Partida 3D - Unreal" (opcional): grava a MESMA partida oficial (mesma semente/elencos) e a envia ao relay; PlayCanvas segue intacto.
  if (store.get('asu_unreal') !== '0') import('../../../core/matchbridge/ui.js').then(m => { if (view.disposed || !$('#unrealHost')) return; view.unUnreal = m.mountUnrealOption($('#unrealHost'), {
    sport: 'nhl',
    buildStream: async (sessionId, onProgress) => {
      if (!view.teams || !deps.createEngine) throw new Error('elencos ainda carregando');
      const seed = pend ? pend.seed : `${pref.away}@${pref.home}#${view.seedN || 0}`, clone = t => { try { return structuredClone(t); } catch { return t; } };
      const { recordEngineAsync } = await import('../../../core/matchbridge/record.js');
      return recordEngineAsync('nhl', deps.createEngine({ home: clone(view.teams.home), away: clone(view.teams.away), seed }), { sessionId, matchId: pend ? `career:${pend.careerId}:${pend.key}` : `nhl:${seed}` }, onProgress);
    },
    apply: stream => { if (pend && !view.reported) reportToCareer(stream.state); },
  }); }).catch(() => {});
  window.__nhlLoops = (window.__nhlLoops || 0) + 1;
  restart();
  view.raf = requestAnimationFrame(frame);
  view.redraw = () => { drawBug(); drawSide(); };
  window.__nhlMatch = view;
  return dispose;
}
