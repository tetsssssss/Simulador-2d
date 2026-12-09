// Gera partidas oficiais headless (motores reais, sem renderizador) e as converte em fluxo MatchBridge: MatchInit + SportEvent* + checkpoints + MatchComplete.
// O gerente é quem simula; o espectador (Unreal ou mock) só recebe o fluxo. Mesma semente = mesmo fluxo e mesmo digest.
import '../../tests/env.mjs';
import { readJSON } from '../../tests/env.mjs';
import { recordEngine, recordNfl as recordNflCore } from '../../core/matchbridge/record.js';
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

export const makeMlbEngine = ({ home = 'NYY', away = 'BOS', seed }) => createBaseballEngine({ home: mlbSide(home, 'home'), away: mlbSide(away, 'away'), seed });
export const makeNhlEngine = ({ home = 'BOS', away = 'TOR', seed }) => createHockeyEngine({ home: nhlTeam(home), away: nhlTeam(away), seed });
export function recordMlb({ home = 'NYY', away = 'BOS', seed = 'mb-mlb', sessionId = 'sess-mlb-0001', matchId = `mlb-${away}-${home}-${seed}`, ...o } = {}) {
  return recordEngine('mlb', createBaseballEngine({ home: mlbSide(home, 'home'), away: mlbSide(away, 'away'), seed }), { sessionId, matchId, ...o });
}
export function recordNhl({ home = 'BOS', away = 'TOR', seed = 'mb-nhl', sessionId = 'sess-nhl-0001', matchId = `nhl-${away}-${home}-${seed}`, ...o } = {}) {
  return recordEngine('nhl', createHockeyEngine({ home: nhlTeam(home), away: nhlTeam(away), seed }), { sessionId, matchId, ...o });
}
export const memoryStorage = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)) }; };
export { createLedger };

// ---- NFL: simulação oficial (simulateGame, com punts/FG/4ª descida/prorrogação) por meio do observer só-leitura ----
const { recordNflMatch } = await import('../../nfl/src/game/bridge.js');
const { roster: nflRoster } = await import('../../nfl/tests/fixtures.mjs');
export async function recordNfl({ home = 'SEA', away = 'NE', seed = 'mb-nfl', quarterMin = 15, sessionId = 'sess-nfl-0001', matchId = `nfl-${away}-${home}-${seed}`, rosterRows = nflRoster() } = {}) {
  return recordNflMatch({ rows: rosterRows, home, away, seed, quarterMin, sessionId, matchId });
}
