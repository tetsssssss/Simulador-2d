// Lado do gerente: envia o fluxo oficial ao relay, lança o espectador, e grava o resultado UMA vez (ledger) quando o espectador conclui.
// Funciona no navegador e em Node 22+ (usa WebSocket/fetch globais). O gerente continua sendo a única fonte do resultado.
import { MSG, make, decode, digestEvents, validate } from './schema.js';
import { commitOnce } from './ledger.js';

export async function probeRelay(base = 'http://127.0.0.1:8777', { fetchImpl = fetch, timeoutMs = 1500 } = {}) {
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeoutMs);
    const st = await (await fetchImpl(`${base}/status`, { signal: ctl.signal })).json(); clearTimeout(t);
    return { available: !!st.ok, viewerConfigured: !!st.viewerConfigured, schema: st.schema };
  } catch { return { available: false, viewerConfigured: false, reason: 'relay_offline' }; }
}

// stream = { init, events, snapshots, done } (de recordMlb/recordNhl/recordNfl ou do próprio gerente). -> controlador
export function startUnrealMatch({ base = 'http://127.0.0.1:8777', token = null, stream, ledger, apply, onStatus = () => {}, launch = true, fetchImpl = fetch, WebSocketImpl = globalThis.WebSocket, readyTimeoutMs = 35000 }) {
  const sessionId = stream.init.sessionId, matchId = stream.init.matchId;
  let ws = null, status = 'preparing', settled = false, readyTimer = null, resolveFn; let outcome = null;
  const set = (s, extra = {}) => { status = s; onStatus({ status: s, sessionId, ...extra }); };
  const finish = o => { if (settled) return; settled = true; clearTimeout(readyTimer); outcome = o; try { ws?.close(); } catch { /* já fechado */ } resolveFn(o); };
  const promise = new Promise(res => { resolveFn = res; });
  const commit = () => { const r = commitOnce(ledger, { sessionId, matchId, sport: stream.init.sport, result: stream.done.result, digest: stream.done.digest }, apply); return r; };
  (async () => {
    try {
      for (const m of [stream.init, ...stream.events, ...stream.snapshots, stream.done]) { const v = validate(m); if (!v.ok) throw new Error(`fluxo inválido (${m.type}${m.seq ? ' #' + m.seq : ''}): ${v.errors[0]}`); }   // falha cedo e claro, antes de falar com o relay
      if (!token) { const h = await (await fetchImpl(`${base}/handshake`)).json(); token = h.token; }
      ws = new WebSocketImpl(`${base.replace(/^http/, 'ws')}/ws?role=manager&session=${sessionId}&token=${token}`);
      await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = () => bad(new Error('relay_connect_failed')); });
      const send = m => ws.send(JSON.stringify(m));
      ws.onmessage = ev => {
        const d = decode(String(ev.data)); if (!d.ok) return; const m = d.msg;
        if (m.type === MSG.READY) { clearTimeout(readyTimer); set('viewer_ready', { viewer: m.viewer }); }
        else if (m.type === MSG.EXIT) {
          if (m.reason === 'completed') { const r = commit(); send(make(MSG.RESULT_ACK, sessionId, { committed: r.status === 'committed' || r.status === 'duplicate', digest: stream.done.digest })); set('completed', { commit: r.status, viewerDigest: m.digest, digestMatches: m.digest === stream.done.digest }); finish({ status: 'completed', commit: r.status, digestMatches: m.digest === stream.done.digest }); }
          else if (m.reason === 'cancelled') { set('cancelled'); finish({ status: 'cancelled', commit: 'none' }); }
          else set('viewer_lost', { lastSeq: m.lastSeq });   // sem gravar: o usuário decide (reconectar, ver resultado, cancelar)
        } else if (m.type === MSG.ERR) set('error', { code: m.code, message: m.message });
      };
      send(stream.init); for (const e of stream.events) send(e); for (const s of stream.snapshots) send(s); send(stream.done);
      set('sent', { events: stream.events.length });
      if (launch) {
        const r = await fetchImpl(`${base}/launch`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-asu-token': token }, body: JSON.stringify({ sessionId, sport: stream.init.sport }) });
        if (!r.ok) { const j = await r.json().catch(() => ({})); set('launch_failed', { code: j.error || r.status }); return; }
        set('launching'); readyTimer = setTimeout(() => set('timeout'), readyTimeoutMs);
      }
    } catch (e) { set('failed', { message: String(e.message || e) }); }
  })();
  return {
    sessionId, promise, get status() { return status; }, get outcome() { return outcome; },
    // Escolha explícita do usuário quando o espectador não está disponível: grava o resultado oficial já calculado (uma vez só).
    finishWithoutViewer() { if (settled) return outcome; const r = commit(); set('completed', { commit: r.status, viewer: false }); finish({ status: 'completed', commit: r.status, viewer: false }); return outcome; },
    // Nova tentativa de lançar o espectador (mesma sessão: o relay recupera por checkpoint se ele já tinha assistido parte).
    async retry() { if (settled) return false; try { const r = await fetchImpl(`${base}/launch`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-asu-token': token }, body: JSON.stringify({ sessionId, sport: stream.init.sport }) }); if (!r.ok) { set('launch_failed', { code: (await r.json().catch(() => ({}))).error || r.status }); return false; } set('launching'); return true; } catch (e) { set('failed', { message: String(e.message || e) }); return false; } },
    cancel() { if (settled) return outcome; set('cancelled'); finish({ status: 'cancelled', commit: 'none' }); return outcome; },
  };
}
export { digestEvents };
