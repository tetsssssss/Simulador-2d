// Gera partidas oficiais headless (motores reais, sem renderizador) e as converte em fluxo MatchBridge: MatchInit + SportEvent* + checkpoints + MatchComplete.
// O gerente é quem simula; o espectador (Unreal ou mock) só recebe o fluxo. Mesma semente = mesmo fluxo e mesmo digest.
import '../../tests/env.mjs';
import { readJSON } from '../../tests/env.mjs';
import { buildInit, teamsFromEngine, lineupsFromEngine, eventMsg, snapshotMsg, doneMsg } from '../../core/matchbridge/adapters.js';
import { EVENT_KINDS } from '../../core/matchbridge/schema.js';
import { createLedger } from '../../core/matchbridge/ledger.js';

const { teamBy } = await import('../../mlb/src/mlbData.js');
const { buildLineup: mlbLineup, demoRoster } = await import('../../mlb/src/game/lineup.js');
const { createBaseballEngine } = await import('../../mlb/src/sim/baseballEngine.js');
const { fromSnapshot } = await import('../../nhl/src/nhlData.js');
const { buildLineup: nhlLineup } = await import('../../nhl/src/game/lineup.js');
const { createHockeyEngine } = await import('../../nhl/src/sim/hockeyEngine.js');

const mlbSide = (abbr, s) => { const t = teamBy(abbr), L = mlbLineup(demoRoster(t), ''), fix = r => r && ({ ...r, id: `${s}-${r.pid}`, team: s });
  return { abbr, name: t.name, color: '#000000', color2: '#ffffff', lineup: { ...L, order: L.order.map(fix), field: Object.fromEntries(Object.entries(L.field).map(([k, v]) => [k, fix(v)])), sp: fix(L.sp), bullpen: L.bullpen.map(fix) } }; };
let nhlSnap = null;
const nhlTeam = a => { nhlSnap ||= readJSON('nhl/data/roster_snapshot.json'); return { abbr: a, name: a, color: '#000000', color2: '#ffffff', lineup: nhlLineup(nhlSnap.players.filter(p => p.team === a).map(fromSnapshot)) }; };

// Executa o motor tick a tick; cada evento novo recebe o placar do instante em que nasceu. `checkpointEvery` em segundos de simulação.
function runEngine(sport, engine, { sessionId, matchId, checkpointEvery = 60, maxTicks = 4e6 }) {
  const S = engine.state, init = buildInit(sport, { sessionId, matchId, teams: teamsFromEngine(S), lineups: lineupsFromEngine(S) });
  const events = [], snapshots = []; let idx = 0, nextCp = checkpointEvery;
  for (let i = 0; i < maxTicks && !S.over; i++) {
    engine.step();
    while (idx < S.events.length) { const ev = S.events[idx++]; if (!EVENT_KINDS[sport].includes(ev.type)) throw new Error(`${sport}: evento ${ev.type} fora do contrato MatchBridge (adicione em EVENT_KINDS)`); events.push(eventMsg(sport, sessionId, events.length + 1, ev, { home: S.score.home, away: S.score.away })); }
    if (S.t >= nextCp) { snapshots.push(snapshotMsg(sport, sessionId, S, events.length)); nextCp += checkpointEvery; }
  }
  if (!S.over) throw new Error(`${sport}: partida não terminou em ${maxTicks} ticks`);
  snapshots.push(snapshotMsg(sport, sessionId, S, events.length));
  return { sport, sessionId, matchId, init, events, snapshots, done: doneMsg(sport, sessionId, S, events), state: S };
}
export function recordMlb({ home = 'NYY', away = 'BOS', seed = 'mb-mlb', sessionId = 'sess-mlb-0001', matchId = `mlb-${away}-${home}-${seed}`, ...o } = {}) {
  return runEngine('mlb', createBaseballEngine({ home: mlbSide(home, 'home'), away: mlbSide(away, 'away'), seed }), { sessionId, matchId, ...o });
}
export function recordNhl({ home = 'BOS', away = 'TOR', seed = 'mb-nhl', sessionId = 'sess-nhl-0001', matchId = `nhl-${away}-${home}-${seed}`, ...o } = {}) {
  return runEngine('nhl', createHockeyEngine({ home: nhlTeam(home), away: nhlTeam(away), seed }), { sessionId, matchId, ...o });
}
export const memoryStorage = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
export { createLedger };

// ---- NFL: usa a simulação oficial (simulateGame, com punts/FG/4ª descida/prorrogação) por meio do observer só-leitura ----
const { simulateGame } = await import('../../nfl/src/game/match.js');
const { roster: nflRoster } = await import('../../nfl/tests/fixtures.mjs');
const { adaptEvent } = await import('../../core/matchbridge/nflEvents.js');
const { make, MSG } = await import('../../core/matchbridge/schema.js');
const gameT = (pre, qLen) => ((Math.min(pre.quarter, 5) - 1) * qLen * 60) + (qLen * 60 - pre.clock);
const nflView = (g, t, phase) => ({ score: { home: g.homeScore, away: g.awayScore }, t, phase, quarter: g.quarter, clock: Math.round(g.clock * 100) / 100, down: g.down, distance: g.distance, ballOn: g.ballOn, possession: g.possession, overtime: g.quarter > 4, box: g.box, events: [] });
export async function recordNfl({ home = 'SEA', away = 'NE', seed = 'mb-nfl', quarterMin = 15, sessionId = 'sess-nfl-0001', matchId = `nfl-${away}-${home}-${seed}`, rosterRows = nflRoster() } = {}) {
  const events = [], snapshots = []; let scoredSeen = 0, lastView = null;
  const push = (kind, t, payload, score) => { events.push(make(MSG.EVENT, sessionId, { seq: events.length + 1, t: Math.round(t * 100) / 100, kind, sport: 'nfl', payload, ...(score ? { score } : {}) })); };
  const observer = ({ kind, pre, g, sim, res, special }) => {
    const t0 = gameT(pre, quarterMin), preScore = { home: pre.home, away: pre.away };
    const base = { quarter: pre.quarter, clock: Math.round(pre.clock * 100) / 100, down: pre.down, distance: pre.distance, ballOn: pre.ballOn, possession: pre.possession };
    if (kind === 'play') {
      push('PLAY_START', t0, { ...base, call: { type: sim.call.playType, concept: sim.call.concept, defense: sim.call.defLabel } }, preScore);
      for (const ev of sim.events) { const a = adaptEvent(ev); if (a) push(a.kind, t0 + (ev.t || 0), a.payload, preScore); }
    } else push(special === 'FG' ? 'FIELD_GOAL' : 'PUNT', t0, { ...base, text: res.sum?.lines?.[0] || '' }, preScore);
    const newScoring = g.scoring.slice(scoredSeen); scoredSeen = g.scoring.length;
    push('PLAY_END', t0 + (sim?.t || 0), { ...base, outcome: sim ? sim.result.outcome : res.sum.outcome, yards: sim ? sim.result.yards : 0, text: res.sum?.title || '', notes: (res.notes || []).slice(0, 6), scoring: newScoring.map(x => ({ team: x.team, pts: x.pts, text: x.text })), after: { down: g.down, distance: g.distance, ballOn: g.ballOn, possession: g.possession, quarter: g.quarter } }, { home: g.homeScore, away: g.awayScore });
    if (g.quarter !== pre.quarter) push('QUARTER_END', t0 + (sim?.t || 0), { quarter: pre.quarter }, { home: g.homeScore, away: g.awayScore });
    lastView = nflView(g, t0 + (sim?.t || 0), g.over ? 'FINAL' : 'LIVE'); snapshots.push(snapshotMsg('nfl', sessionId, lastView, events.length));
  };
  const g = await simulateGame({ roster: rosterRows, home, away, seed, quarterMin, observer });
  const view = nflView(g, lastView?.t || 0, 'FINAL'); push('FINAL', view.t, { quarter: g.quarter }, view.score); snapshots.push(snapshotMsg('nfl', sessionId, view, events.length));
  const rosterOf = ab => rosterRows.filter(p => p.team === ab);
  const lineups = { home: rosterOf(home).slice(0, 53).map(p => ({ id: String(p.player_id || p.id || p.gsis_id), name: String(p.full_name), jersey: p.jersey_number ?? null, pos: String(p.position || ''), side: 'home' })), away: rosterOf(away).slice(0, 53).map(p => ({ id: String(p.player_id || p.id || p.gsis_id), name: String(p.full_name), jersey: p.jersey_number ?? null, pos: String(p.position || ''), side: 'away' })) };
  const mk = ab => ({ id: ab, abbr: ab, name: ab, side: ab === home ? 'home' : 'away', colors: { primary: '#000000', secondary: '#ffffff' } });
  const init = buildInit('nfl', { sessionId, matchId, teams: { home: mk(home), away: mk(away) }, lineups, ruleset: `nfl-engine q=${quarterMin}min` });
  return { sport: 'nfl', sessionId, matchId, init, events, snapshots, done: doneMsg('nfl', sessionId, view, events), state: g };
}
