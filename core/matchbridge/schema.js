// MatchBridge v2 — contrato versionado entre o gerente/simulação oficial (JS) e qualquer apresentação 3D opcional (Unreal).
// Independe de motor: nada aqui importa PlayCanvas, Unreal ou DOM. O gerente é a única fonte oficial de placar e resultado.
export const SCHEMA_VERSION = '2.0.0';
export const SPORTS = ['mlb', 'nhl', 'nfl'];
export const MAX_MESSAGE_BYTES = 256 * 1024;
export const MAX_QUEUE = 512;                // fila limitada de eventos fora de ordem aguardando o buraco fechar
export const RATE_MIN = 0.25, RATE_MAX = 16;

export const MSG = { INIT: 'MatchInit', READY: 'ViewerReady', SNAP: 'StateSnapshot', EVENT: 'SportEvent', CMD: 'ViewerCommand', ACK: 'CommandAck', DONE: 'MatchComplete', RESULT_ACK: 'ResultAck', EXIT: 'ViewerExit', ERR: 'BridgeError', PING: 'Heartbeat' };
export const TYPES = Object.values(MSG);
export const STATES = ['prepared', 'launching', 'ready', 'running', 'paused', 'completed', 'acknowledged', 'failed', 'closed'];
// Comandos do espectador: só mexem na apresentação. Nenhum comando altera placar, relógio oficial, escalação ou resultado.
export const COMMANDS = ['pause', 'resume', 'setRate', 'requestSnapshot', 'requestReplay', 'cancel'];
export const SNAPSHOT_REASONS = ['checkpoint', 'frame', 'recovery'];
export const ERROR_CODES = ['version_mismatch', 'invalid_message', 'unknown_session', 'out_of_order', 'queue_overflow', 'auth_failed', 'duplicate_session', 'timeout', 'unsupported', 'internal'];
export const CAPS = ['eventStream', 'checkpoints', 'tickPositions', 'pitchByPitch', 'ballTrajectory', 'penalties', 'overtime', 'playClock', 'replaySeek'];

// Tipos de evento realmente emitidos pelos motores (mlb/src/sim/baseballEngine.js, nhl/src/sim/hockeyEngine.js EVENT_TYPES, nfl play outcomes).
export const EVENT_KINDS = {
  mlb: ['INNING_START', 'AT_BAT', 'PITCH', 'BALL', 'STRIKE', 'FOUL', 'STRIKEOUT', 'WALK', 'HIT_BY_PITCH', 'CONTACT', 'HIT', 'HOME_RUN', 'OUT', 'RUN_SCORES', 'ERROR', 'RUNNER_DECISION', 'STOLEN_BASE', 'PICKOFF_ATTEMPT', 'PITCHING_CHANGE', 'INNING_END', 'FINAL'],
  nhl: ['GOALIE_PULLED', 'GOALIE_RETURNS', 'FACEOFF', 'PASS', 'RECEPTION', 'INTERCEPTION', 'TURNOVER', 'TAKEAWAY', 'ZONE_ENTRY', 'BREAKAWAY', 'HIT', 'SHOT', 'BLOCK', 'MISS', 'SAVE', 'REBOUND', 'GOAL', 'PENALTY', 'POWER_PLAY', 'POWER_PLAY_END', 'ICING', 'LINE_CHANGE', 'PERIOD_START', 'PERIOD_END', 'SHOOTOUT', 'FINAL'],
  nfl: ['PLAY_START', 'PLAY_END', 'QUARTER_END', 'FINAL', 'PUNT', 'FIELD_GOAL', 'SNAP', 'HANDOFF', 'PASS_ATTEMPT', 'PASS_COMPLETE', 'INCOMPLETE', 'PASS_BREAKUP', 'TACKLE', 'BROKEN_TACKLE', 'SHED', 'SACK', 'SCRAMBLE', 'INTERCEPTION', 'FUMBLE', 'FUMBLE_RECOVERY', 'TOUCHDOWN', 'PENALTY', 'PENALTY_RESULT', 'OUT_OF_BOUNDS', 'WHISTLE'],
};

const ID = /^[A-Za-z0-9_.:-]{1,64}$/;
// Converte textos livres (ex.: "BOS@NYY#0") em ids estáveis válidos; caracteres fora do padrão viram "_".
export const toId = v => String(v ?? '').replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 64) || 'x';
export const SESSION_ID = /^[A-Za-z0-9_-]{8,64}$/;
const sid = v => typeof v === 'string' && SESSION_ID.test(v);
const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const T = {
  id: v => typeof v === 'string' && ID.test(v),
  str: v => typeof v === 'string' && v.length <= 200,
  int: v => Number.isInteger(v) && Math.abs(v) < 1e9,
  num: v => typeof v === 'number' && Number.isFinite(v),
  bool: v => typeof v === 'boolean',
  obj: isObj, arr: Array.isArray,
  score: v => isObj(v) && Number.isInteger(v.home) && Number.isInteger(v.away) && v.home >= 0 && v.away >= 0,
};
const oneOf = list => v => list.includes(v);
const optional = f => v => v === undefined || f(v);
const FIELDS = {
  [MSG.INIT]: { sessionId: sid, sport: oneOf(SPORTS), leagueId: T.id, seasonId: T.id, matchId: T.id, ruleset: T.str, teams: T.obj, lineups: T.obj, venue: T.obj, coords: T.obj, caps: v => Array.isArray(v) && v.every(c => CAPS.includes(c)), playback: T.obj, assets: optional(T.obj) },
  [MSG.READY]: { sessionId: sid, viewer: T.str, viewerVersion: T.str, caps: optional(T.arr), cursor: optional(T.int) },
  [MSG.SNAP]: { sessionId: sid, reason: oneOf(SNAPSHOT_REASONS), cursor: T.int, t: T.num, phase: T.str, score: T.score, state: T.obj, entities: optional(T.arr) },
  [MSG.EVENT]: { sessionId: sid, seq: T.int, t: T.num, kind: T.str, payload: T.obj, score: optional(T.score) },
  [MSG.CMD]: { sessionId: sid, cmdId: T.id, command: oneOf(COMMANDS), args: optional(T.obj) },
  [MSG.ACK]: { sessionId: sid, cmdId: T.id, ok: T.bool, reason: optional(T.str), effect: optional(T.str) },
  [MSG.DONE]: { sessionId: sid, result: T.obj, stats: T.obj, lastSeq: T.int, eventCount: T.int, digest: T.str },
  [MSG.RESULT_ACK]: { sessionId: sid, committed: T.bool, digest: T.str },
  [MSG.EXIT]: { sessionId: sid, reason: oneOf(['completed', 'cancelled', 'error', 'closed']), lastSeq: optional(T.int), digest: optional(T.str) },
  [MSG.ERR]: { sessionId: optional(T.str), code: oneOf(ERROR_CODES), message: T.str },
  [MSG.PING]: { sessionId: optional(T.str), at: T.num },
};

// Compatível quando o maior (major) é igual; menor/patch maior no emissor é tolerado (campos extras são ignorados).
export function versionCompatible(remote, local = SCHEMA_VERSION) {
  const p = s => String(s).split('.').map(Number), a = p(remote), b = p(local);
  return a.length === 3 && a.every(Number.isInteger) && a[0] === b[0];
}

// -> { ok, errors[] }. Aceita objeto já decodificado; use decode() para texto cru (tamanho e JSON).
export function validate(msg, { sport = null } = {}) {
  const errors = [];
  if (!isObj(msg)) return { ok: false, errors: ['mensagem não é objeto'] };
  if (!TYPES.includes(msg.type)) return { ok: false, errors: [`type desconhecido: ${String(msg.type).slice(0, 24)}`] };
  if (typeof msg.schema !== 'string' || !versionCompatible(msg.schema)) errors.push(`schema incompatível: ${String(msg.schema).slice(0, 12)} (local ${SCHEMA_VERSION})`);
  for (const [k, check] of Object.entries(FIELDS[msg.type])) if (!check(msg[k])) errors.push(`campo inválido: ${k}`);
  if (msg.type === MSG.EVENT) {
    if (msg.seq < 1) errors.push('seq deve começar em 1');
    const s = sport || msg.sport; if (s && EVENT_KINDS[s] && !EVENT_KINDS[s].includes(msg.kind)) errors.push(`kind inválido para ${s}: ${msg.kind}`);
  }
  if (msg.type === MSG.CMD && msg.command === 'setRate') { const r = msg.args?.rate; if (!(typeof r === 'number' && r >= RATE_MIN && r <= RATE_MAX)) errors.push(`rate fora de ${RATE_MIN}..${RATE_MAX}`); }
  if (msg.type === MSG.INIT) for (const side of ['home', 'away']) { if (!isObj(msg.teams?.[side]) || !T.id(msg.teams[side].id)) errors.push(`teams.${side}.id`); if (!Array.isArray(msg.lineups?.[side])) errors.push(`lineups.${side}`); }
  return { ok: errors.length === 0, errors };
}

// Texto cru -> { ok, msg, errors }. Rejeita acima de MAX_MESSAGE_BYTES antes de parsear.
export function decode(text) {
  if (typeof text !== 'string') return { ok: false, errors: ['payload não é texto'] };
  if (text.length > MAX_MESSAGE_BYTES) return { ok: false, errors: ['mensagem grande demais'] };
  let msg; try { msg = JSON.parse(text); } catch { return { ok: false, errors: ['JSON inválido'] }; }
  const v = validate(msg); return v.ok ? { ok: true, msg, errors: [] } : { ok: false, msg, errors: v.errors };
}
export const encode = msg => JSON.stringify({ schema: SCHEMA_VERSION, ...msg });
export const make = (type, sessionId, body = {}) => ({ schema: SCHEMA_VERSION, type, sessionId, ...body });

// Resumo estável do fluxo oficial (FNV-1a 64 bits em dois passes de 32). Permite ao gerente e ao espectador provarem que viram os mesmos eventos.
export function digestEvents(events) {
  let a = 0x811c9dc5, b = 0x9747b28c;
  for (const e of events) { const s = `${e.seq}|${e.t}|${e.kind}|${JSON.stringify(e.payload)}|${e.score ? e.score.home + '-' + e.score.away : ''};`; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul(b ^ c, 0x01000193 ^ 0x2f) >>> 0; } }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
