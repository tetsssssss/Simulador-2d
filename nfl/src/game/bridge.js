// NFL -> MatchBridge: grava a partida oficial (simulateGame com observer só-leitura) e monta times/elencos com os ids estáveis do roster (gsis_id).
import { simulateGame } from './match.js';
import { recordNfl } from '../../../core/matchbridge/record.js';
import { adaptEvent } from '../../../core/matchbridge/nflEvents.js';

const idOf = p => String(p.gsis_id || p.player_id || p.id || p.full_name);
const side = (rows, ab, s) => rows.filter(p => p.team === ab).slice(0, 53).map(p => ({ id: idOf(p), name: String(p.full_name), jersey: p.jersey_number ?? null, pos: String(p.position || ''), side: s }));
export function recordNflMatch({ rows, home, away, seed, quarterMin = 15, tuning, sessionId, matchId, colors = {} }) {
  const mk = (ab, s) => ({ id: ab, abbr: ab, name: ab, side: s, colors: { primary: colors[ab] || '#000000', secondary: '#ffffff' } });
  return recordNfl({ simulateGame: a => simulateGame({ ...a, tuning }), adaptEvent, roster: rows, home, away, seed, quarterMin, sessionId, matchId,
    lineups: { home: side(rows, home, 'home'), away: side(rows, away, 'away') }, teams: { home: mk(home, 'home'), away: mk(away, 'away') } });
}
