// ESPECTADOR DE TESTE (não é o Unreal): implementa só o contrato do lado do espectador para provar lançamento, ordem, pausa, recuperação e conclusão.
// Uso (feito pelo relay): ASU_MATCH_TOKEN=... node mock_viewer.mjs -MatchSession=<id> -MatchRelay=ws://127.0.0.1:<porta>/ws
// Variáveis só de teste: MOCK_RATE (velocidade), MOCK_CRASH_AT (encerra ao receber esse seq), MOCK_LOG (arquivo JSONL do que recebeu), MOCK_CMD (ex.: pause:resume), MOCK_CURSOR0 (reconecta com estado perdido).
import { appendFileSync } from 'node:fs';
import { MSG, make, decode, digestEvents } from '../../core/matchbridge/schema.js';
import { createInbox } from '../../core/matchbridge/session.js';
const arg = k => (process.argv.find(a => a.startsWith(`-${k}=`)) || '').split('=').slice(1).join('=');
const id = arg('MatchSession'), relay = arg('MatchRelay'), token = process.env.ASU_MATCH_TOKEN;
const log = o => process.env.MOCK_LOG && appendFileSync(process.env.MOCK_LOG, JSON.stringify(o) + '\n');
const ws = new WebSocket(`${relay}?role=viewer&session=${id}&token=${token}`); const inbox = createInbox(); let init = null, lastScore = null, recovered = false;
const send = m => ws.send(JSON.stringify(m));
ws.onopen = () => { send(make(MSG.READY, id, { viewer: 'mock-viewer', viewerVersion: '0', caps: [], cursor: +process.env.MOCK_CURSOR_START || 0 })); if (process.env.MOCK_RATE) send(make(MSG.CMD, id, { cmdId: 'r1', command: 'setRate', args: { rate: +process.env.MOCK_RATE } })); for (const [i, c] of (process.env.MOCK_CMD || '').split(':').filter(Boolean).entries()) setTimeout(() => send(make(MSG.CMD, id, { cmdId: 'c' + i, command: c })), 20 + i * 60); };
ws.onmessage = ev => {
  const d = decode(String(ev.data)); if (!d.ok) return log({ invalid: d.errors }); const m = d.msg; log({ type: m.type, seq: m.seq, cursor: m.cursor, reason: m.reason, ok: m.ok });
  if (m.type === MSG.INIT) init = m;
  else if (m.type === MSG.SNAP && m.reason === 'recovery') { inbox.recoverTo(m.cursor); lastScore = m.score; recovered = true; }
  else if (m.type === MSG.EVENT) { inbox.push(m); if (m.score) lastScore = m.score; if (+process.env.MOCK_CRASH_AT === m.seq) process.exit(3); }
  else if (m.type === MSG.DONE) {   // após recuperação por snapshot o log local é parcial: confere só o cursor final
    const ok = recovered ? inbox.last === m.lastSeq : (m.digest === inbox.digest() && m.eventCount === inbox.log.length); log({ done: true, digestOk: ok, got: inbox.log.length, lastScore }); send(make(MSG.EXIT, id, { reason: ok ? 'completed' : 'error', lastSeq: inbox.last, digest: inbox.digest() })); }
  else if (m.type === MSG.EXIT) { log({ managerExit: m.reason }); setTimeout(() => process.exit(0), 20); }
  else if (m.type === MSG.RESULT_ACK) { log({ resultAck: m.committed }); setTimeout(() => process.exit(0), 20); }
};
ws.onerror = () => process.exit(2);
