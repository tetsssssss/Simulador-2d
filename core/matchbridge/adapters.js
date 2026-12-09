// Adaptadores não invasivos: leem o estado/eventos reais dos motores existentes e produzem mensagens MatchBridge.
// Nada aqui altera o motor. O que o motor não fornece vira capacidade ausente (caps) ou campo ausente — nunca valor inventado.
import { make, MSG, CAPS, EVENT_KINDS, digestEvents, toId } from './schema.js';

const r2 = n => Math.round(n * 100) / 100;
const person = (r, side) => ({ id: String(r.id), name: String(r.name || r.p?.name || r.id).slice(0, 80), jersey: r.num ?? r.jersey ?? r.jersey_number ?? null, pos: String(r.pos || r.slot || ''), side });
const scoreOf = s => ({ home: s.score?.home ?? 0, away: s.score?.away ?? 0 });

// Capacidades que o FLUXO atual realmente ENTREGA (verificado em tests/matchbridge.test.mjs). Posições por tick (StateSnapshot reason:'frame'), trajetória da bola,
// relógio de jogada e busca de replay existem no motor/contrato, mas o relay ainda não as transmite — por isso NÃO são anunciadas.
export const CAPS_BY_SPORT = {
  mlb: ['eventStream', 'checkpoints', 'pitchByPitch'],
  nhl: ['eventStream', 'checkpoints', 'penalties', 'overtime'],
  nfl: ['eventStream', 'checkpoints', 'penalties', 'overtime'],
};
console.assert(Object.values(CAPS_BY_SPORT).every(l => l.every(c => CAPS.includes(c))));

export const COORDS = {
  mlb: { units: 'feet', origin: 'home plate', axes: { x: 'right-field line positive', y: 'toward center field positive', z: 'up' }, handedness: 'right', note: 'unidades do motor de beisebol (pés)' },
  nhl: { units: 'feet', origin: 'rink corner (x 0..200, y 0..85)', axes: { x: 'along rink', y: 'across rink', z: 'up' }, handedness: 'right', note: 'unidades do motor de hóquei' },
  nfl: { units: 'yards', origin: 'back of own end zone (x 0..120, y 0..53.33)', axes: { x: 'downfield', y: 'across', facing: 'radians, 0 = +x' }, handedness: 'right', yardToCm: 91.44 },
};

export function buildInit(sport, { sessionId, leagueId = 'default', seasonId = 'default', matchId, ruleset, teams, lineups, venue, playback = {}, assets }) {
  return make(MSG.INIT, sessionId, {
    sport, leagueId: toId(leagueId), seasonId: toId(seasonId), matchId: toId(matchId), ruleset: ruleset || `${sport}-engine`, teams, lineups, venue: venue || { id: 'generic', name: 'Estádio genérico (placeholder)', kind: sport },
    coords: COORDS[sport], caps: CAPS_BY_SPORT[sport], playback: { rate: 1, ...playback }, ...(assets ? { assets } : {}),
  });
}

// Lineups e times a partir do estado do motor (MLB/NHL): sempre os ids estáveis que o motor usa.
export function teamsFromEngine(S) {
  const side = k => ({ id: S[k].abbr, abbr: S[k].abbr, name: S[k].name, side: k, colors: { primary: S[k].color || '#000000', secondary: S[k].color2 || '#ffffff' } });
  return { home: side('home'), away: side('away') };
}
export function lineupsFromEngine(S) {
  const out = { home: [], away: [] };
  for (const r of Object.values(S.roster || {})) { const side = r.team === 'home' || r.team === 'away' ? r.team : String(r.id).split('-')[0]; if (out[side]) out[side].push(person(r, side)); }
  return out;
}

// -- eventos ---------------------------------------------------------------------------------------------
export function eventMsg(sport, sessionId, seq, ev, score) {
  const { type, t, ...rest } = ev;
  return make(MSG.EVENT, sessionId, { seq, t: r2(t ?? 0), kind: type, sport, payload: scrub(rest), ...(score ? { score } : {}) });
}
const scrub = o => { const out = {}; for (const [k, v] of Object.entries(o)) { if (v == null) continue; if (typeof v === 'number') out[k] = r2(v); else if (typeof v === 'string' || typeof v === 'boolean') out[k] = v; else if (Array.isArray(v)) out[k] = v.filter(x => typeof x !== 'function' && typeof x !== 'object').slice(0, 16); else if (typeof v === 'object' && !('rec' in v)) { try { out[k] = JSON.parse(JSON.stringify(v)); } catch { /* referência circular: omite */ } } } return out; };

// -- snapshots (estado do jogo no cursor de eventos) -----------------------------------------------------
export function snapshotMsg(sport, sessionId, S, cursor, reason = 'checkpoint') {
  const base = { reason, cursor, t: r2(S.t ?? 0), score: scoreOf(S) };
  if (sport === 'mlb') return make(MSG.SNAP, sessionId, { ...base, phase: String(S.phase || ''), state: { inning: S.inning, half: S.half, outs: S.outs, balls: S.balls, strikes: S.strikes, runners: (S.runners || []).map(r => ({ base: r.base, id: r.id ?? r.rec?.id ?? null })), hits: { ...S.hits }, errors: { ...S.errors }, linescore: JSON.parse(JSON.stringify(S.linescore)) } });
  if (sport === 'nhl') return make(MSG.SNAP, sessionId, { ...base, phase: String(S.phase || ''), state: { period: S.period, clock: r2(S.clock), strength: S.strength || '', powerPlay: S.powerPlay ? { team: S.powerPlay.team ?? null } : null, shots: { ...S.shots }, onIce: (S.players || []).filter(p => !p.onBench).map(p => p.id) } });
  return make(MSG.SNAP, sessionId, { ...base, phase: String(S.phase || ''), state: { quarter: S.quarter, clock: S.clock, down: S.down, distance: S.distance, ballOn: S.ballOn, possession: S.possession } });   // NFL: S é a visão de nflView() em tools/matchbridge/headless.mjs
}

// -- resultado oficial -----------------------------------------------------------------------------------
export function resultOf(sport, S) {
  const score = scoreOf(S), winner = score.home === score.away ? null : (score.home > score.away ? 'home' : 'away');
  if (sport === 'mlb') return { score, winner, innings: S.inning, hits: { ...S.hits }, errors: { ...S.errors }, linescore: JSON.parse(JSON.stringify(S.linescore)), walkoff: !!S.walkoff };
  if (sport === 'nhl') return { score, winner, periods: S.period, shots: { ...S.shots }, shootout: S.events.some(e => e.type === 'SHOOTOUT') };
  return { score, winner, quarter: S.quarter, overtime: !!S.overtime };
}

export function doneMsg(sport, sessionId, S, events) {
  const result = resultOf(sport, S);
  return make(MSG.DONE, sessionId, { result, stats: S.box ? JSON.parse(JSON.stringify(S.box)) : {}, lastSeq: events.length ? events[events.length - 1].seq : 0, eventCount: events.length, digest: digestEvents(events) });
}
export const KNOWN_KINDS = EVENT_KINDS;
