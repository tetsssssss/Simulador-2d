// Gravador do fluxo oficial (seguro para navegador e Node): roda o motor REAL tick a tick e converte para MatchBridge.
// O gerente simula; o espectador (Unreal) só apresenta. Mesma semente = mesmo fluxo/digest (o motor é determinístico).
import { EVENT_KINDS, make, MSG } from './schema.js';
import { buildInit, teamsFromEngine, lineupsFromEngine, eventMsg, snapshotMsg, doneMsg } from './adapters.js';

export const newSessionId = sport => `${sport}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

// Motores tick a tick (MLB/NHL): engine.step() + engine.state. `checkpointEvery` em segundos de simulação.
// Gerador: cede o controle a cada `slice` ticks (para a interface não travar); recordEngine() é a versão síncrona e recordEngineAsync() a que respira entre fatias.
function* recordGen(sport, engine, { sessionId, matchId, checkpointEvery = 60, maxTicks = 4e6, ruleset, venue, slice = 20000 } = {}) {
  const S = engine.state, init = buildInit(sport, { sessionId, matchId, teams: teamsFromEngine(S), lineups: lineupsFromEngine(S), ruleset, venue });
  const events = [], snapshots = []; let idx = 0, nextCp = checkpointEvery;
  for (let i = 0; i < maxTicks && !S.over; i++) {
    engine.step();
    while (idx < S.events.length) {
      const ev = S.events[idx++]; if (!EVENT_KINDS[sport].includes(ev.type)) throw new Error(`${sport}: evento ${ev.type} fora do contrato MatchBridge (adicione em EVENT_KINDS)`);
      events.push(eventMsg(sport, sessionId, events.length + 1, ev, { home: S.score.home, away: S.score.away }));
    }
    if (S.t >= nextCp) { snapshots.push(snapshotMsg(sport, sessionId, S, events.length)); nextCp += checkpointEvery; }
    if (i % slice === slice - 1) yield { ticks: i + 1, t: S.t, events: events.length };
  }
  if (!S.over) throw new Error(`${sport}: partida não terminou em ${maxTicks} ticks`);
  snapshots.push(snapshotMsg(sport, sessionId, S, events.length));
  return { sport, sessionId, matchId, init, events, snapshots, done: doneMsg(sport, sessionId, S, events), state: S };
}
export function recordEngine(sport, engine, o) { const g = recordGen(sport, engine, o); let r; while (!(r = g.next()).done); return r.value; }
export async function recordEngineAsync(sport, engine, o, onProgress) { const g = recordGen(sport, engine, o); let r; while (!(r = g.next()).done) { onProgress?.(r.value); await new Promise(res => setTimeout(res, 0)); } return r.value; }

// NFL: usa a simulação oficial por observer só-leitura. `simulateGame` é injetado (core não importa módulos de esporte).
const gameT = (pre, qLen) => ((Math.min(pre.quarter, 5) - 1) * qLen * 60) + (qLen * 60 - pre.clock);
const r2 = n => Math.round(n * 100) / 100;
const nflView = (g, t, phase) => ({ score: { home: g.homeScore, away: g.awayScore }, t, phase, quarter: g.quarter, clock: r2(g.clock), down: g.down, distance: g.distance, ballOn: g.ballOn, possession: g.possession, overtime: g.quarter > 4, box: g.box, events: [] });
export async function recordNfl({ simulateGame, adaptEvent, roster, home, away, seed, quarterMin = 15, sessionId, matchId, lineups, teams, ruleset }) {
  const events = [], snapshots = []; let scoredSeen = 0, lastView = null;
  const push = (kind, t, payload, score) => { events.push(make(MSG.EVENT, sessionId, { seq: events.length + 1, t: r2(t), kind, sport: 'nfl', payload, ...(score ? { score } : {}) })); };
  const observer = ({ kind, pre, g, sim, res, special }) => {
    const t0 = gameT(pre, quarterMin), preScore = { home: pre.home, away: pre.away };
    const base = { quarter: pre.quarter, clock: r2(pre.clock), down: pre.down, distance: pre.distance, ballOn: pre.ballOn, possession: pre.possession };
    if (kind === 'play') {
      push('PLAY_START', t0, { ...base, call: { type: sim.call.playType, concept: sim.call.concept, defense: sim.call.defLabel } }, preScore);
      for (const ev of sim.events) { const a = adaptEvent(ev); if (a) push(a.kind, t0 + (ev.t || 0), a.payload, preScore); }
    } else push(special === 'FG' ? 'FIELD_GOAL' : 'PUNT', t0, { ...base, text: res.sum?.lines?.[0] || '' }, preScore);
    const newScoring = g.scoring.slice(scoredSeen); scoredSeen = g.scoring.length;
    push('PLAY_END', t0 + (sim?.t || 0), { ...base, outcome: sim ? sim.result.outcome : res.sum.outcome, yards: sim ? sim.result.yards : 0, text: res.sum?.title || '', notes: (res.notes || []).slice(0, 6), scoring: newScoring.map(x => ({ team: x.team, pts: x.pts, text: x.text })), after: { down: g.down, distance: g.distance, ballOn: g.ballOn, possession: g.possession, quarter: g.quarter } }, { home: g.homeScore, away: g.awayScore });
    if (g.quarter !== pre.quarter) push('QUARTER_END', t0 + (sim?.t || 0), { quarter: pre.quarter }, { home: g.homeScore, away: g.awayScore });
    lastView = nflView(g, t0 + (sim?.t || 0), g.over ? 'FINAL' : 'LIVE'); snapshots.push(snapshotMsg('nfl', sessionId, lastView, events.length));
  };
  const g = await simulateGame({ roster, home, away, seed, quarterMin, observer });
  const view = nflView(g, lastView?.t || 0, 'FINAL'); push('FINAL', view.t, { quarter: g.quarter }, view.score); snapshots.push(snapshotMsg('nfl', sessionId, view, events.length));
  const init = buildInit('nfl', { sessionId, matchId, teams, lineups, ruleset: ruleset || `nfl-engine q=${quarterMin}min` });
  return { sport: 'nfl', sessionId, matchId, init, events, snapshots, done: doneMsg('nfl', sessionId, view, events), state: g };
}
