// Máquina de estados da sessão e caixa de entrada ordenada (dedup, buraco, fila limitada, recuperação por snapshot).
// Usada dos dois lados: o gerente (emissor oficial) e qualquer espectador. Não decide placar: só garante ordem e idempotência.
import { MAX_QUEUE, digestEvents } from './schema.js';

const NEXT = {
  prepared: ['launching', 'failed', 'closed'],
  launching: ['ready', 'failed', 'closed'],
  ready: ['running', 'failed', 'closed'],
  running: ['paused', 'completed', 'failed', 'closed', 'launching'],   // launching: reconexão do mesmo espectador à mesma sessão
  paused: ['running', 'completed', 'failed', 'closed'],
  completed: ['acknowledged', 'failed', 'closed'],
  acknowledged: ['closed'],
  failed: ['launching', 'closed'],                                       // retry explícito pelo usuário
  closed: [],
};
export const canTransition = (from, to) => (NEXT[from] || []).includes(to);

export function createSession({ sessionId, sport, matchId, now = () => Date.now() }) {
  let state = 'prepared'; const history = [{ state, at: now() }];
  const api = {
    sessionId, sport, matchId,
    get state() { return state; },
    get history() { return history.slice(); },
    transition(to, why = '') {
      if (!canTransition(state, to)) return { ok: false, error: `transição inválida ${state} -> ${to}` };
      state = to; history.push({ state, at: now(), why }); return { ok: true, state };
    },
    is: (...s) => s.includes(state),
  };
  return api;
}

// Recebe eventos possivelmente repetidos ou fora de ordem e libera só a sequência contígua, uma vez cada.
export function createInbox({ maxQueue = MAX_QUEUE, startSeq = 0 } = {}) {
  let last = startSeq; const pending = new Map(); const log = []; const stats = { accepted: 0, duplicates: 0, buffered: 0, overflows: 0 };
  return {
    get last() { return last; },
    get log() { return log; },
    get stats() { return { ...stats }; },
    get gap() { return pending.size > 0; },
    push(evt) {
      const out = { released: [], duplicate: false, gap: false, overflow: false };
      if (evt.seq <= last || (pending.has(evt.seq))) { stats.duplicates++; out.duplicate = true; return out; }
      if (evt.seq > last + 1) {
        if (pending.size >= maxQueue) { stats.overflows++; out.overflow = true; out.gap = true; return out; }
        pending.set(evt.seq, evt); stats.buffered++; out.gap = true; return out;
      }
      let cur = evt;
      while (cur) { last = cur.seq; log.push(cur); out.released.push(cur); stats.accepted++; cur = pending.get(last + 1); if (cur) pending.delete(cur.seq); }
      out.gap = pending.size > 0; return out;
    },
    // Recuperação: um snapshot com cursor c descarta o que já está contido nele e restabelece o ponto de leitura sem apagar o log oficial.
    recoverTo(cursor) { if (cursor > last) { last = cursor; for (const k of [...pending.keys()]) if (k <= cursor) pending.delete(k); let cur = pending.get(last + 1); const out = []; while (cur) { last = cur.seq; log.push(cur); out.push(cur); pending.delete(cur.seq); cur = pending.get(last + 1); } return out; } return []; },
    digest: () => digestEvents(log),
  };
}
