// Livro de resultados idempotente: um resultado oficial por sessão e por partida do calendário.
// `storage` segue a interface de localStorage (getItem/setItem). Em Node, use fileStorage() de tools/matchbridge/.
const KEY = 'asu_matchbridge_ledger_v1';

export function createLedger(storage, key = KEY) {
  const read = () => { try { const o = JSON.parse(storage.getItem(key) || 'null'); return o && o.v === 1 ? o : { v: 1, bySession: {}, byMatch: {} }; } catch { return { v: 1, bySession: {}, byMatch: {} }; } };
  const write = o => storage.setItem(key, JSON.stringify(o));
  return {
    // -> { status: 'committed' | 'duplicate' | 'conflict', record }
    commit({ sessionId, matchId, sport, result, digest, at = Date.now() }) {
      const L = read();
      if (L.bySession[sessionId]) return { status: 'duplicate', record: L.bySession[sessionId] };
      if (L.byMatch[matchId]) return { status: 'conflict', record: L.bySession[L.byMatch[matchId]] };   // outra sessão já fechou esta partida: não gera segundo jogo
      const record = { sessionId, matchId, sport, result, digest, at };
      L.bySession[sessionId] = record; L.byMatch[matchId] = sessionId; write(L);
      return { status: 'committed', record };
    },
    get: sessionId => read().bySession[sessionId] || null,
    byMatch: matchId => { const L = read(), id = L.byMatch[matchId]; return id ? L.bySession[id] : null; },
    list: () => Object.values(read().bySession),
  };
}

// Aplica o resultado no gerente exatamente uma vez. `apply(result)` é o caminho já existente (ex.: gravar placar, estatísticas, avançar calendário).
export function commitOnce(ledger, meta, apply) {
  const r = ledger.commit(meta);
  if (r.status === 'committed') apply(meta.result);
  return r;
}
