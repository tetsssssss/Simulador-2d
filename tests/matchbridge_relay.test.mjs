// Relay + gerente + espectador de TESTE (mock). Provam segurança do canal, lançamento, ordem, pausa, falha, recuperação e gravação única.
// O mock NÃO é o Unreal: nada aqui conta como partida 3D entregue.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { startRelay } from '../tools/matchbridge/relay.mjs';
import { memoryStorage } from '../tools/matchbridge/headless.mjs';
import { startUnrealMatch, probeRelay } from '../core/matchbridge/manager.js';
import { createLedger } from '../core/matchbridge/ledger.js';
import { MSG, make, encode } from '../core/matchbridge/schema.js';

const MOCK = fileURLToPath(new URL('../tools/matchbridge/mock_viewer.mjs', import.meta.url));
const ORIGIN = 'http://localhost:8765';
const load = sport => { const m = readFileSync(new URL(`../unreal/fixtures/${sport}.matchbridge.jsonl`, import.meta.url), 'utf8').trim().split('\n').map(l => JSON.parse(l)); return { init: m.find(x => x.type === MSG.INIT), events: m.filter(x => x.type === MSG.EVENT), snapshots: m.filter(x => x.type === MSG.SNAP), done: m.find(x => x.type === MSG.DONE) }; };
const mlb = load('mlb');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = f(); if (v) return v; await sleep(15); } throw new Error('timeout aguardando condição'); };
const relayWith = (o = {}) => startRelay({ allowedOrigins: [ORIGIN], viewerCommand: [process.execPath, MOCK], timeScale: 1e5, launchTimeoutMs: 4000, ...o });
const withSession = (stream, sessionId, matchId) => ({ ...stream, init: { ...stream.init, sessionId, ...(matchId ? { matchId } : {}) }, events: stream.events.map(e => ({ ...e, sessionId })), snapshots: stream.snapshots.map(s => ({ ...s, sessionId })), done: { ...stream.done, sessionId } });
const logOf = f => (existsSync(f) ? readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : []);
const tmpLog = n => `${mkdtempSync(`${tmpdir()}/mb-`)}/${n}.jsonl`;
const open = (url, headers) => new Promise(res => { const ws = new WebSocket(url, headers ? { headers } : undefined); ws.onopen = () => res({ ok: true, ws }); ws.onerror = () => res({ ok: false }); });

test('segurança: só loopback; token, origem e sessão obrigatórios; /launch exige token e espectador configurado; /handshake só para origem permitida', async () => {
  await assert.rejects(() => startRelay({ host: '0.0.0.0' }), /loopback/);
  const r = await startRelay({ allowedOrigins: [ORIGIN] }), base = `http://127.0.0.1:${r.port}`;
  try {
    assert.equal((await open(`ws://127.0.0.1:${r.port}/ws?role=manager&session=sess-sec-0001&token=errado`)).ok, false, 'token errado');
    assert.equal((await open(`ws://127.0.0.1:${r.port}/ws?role=manager&session=../../x&token=${r.token}`)).ok, false, 'sessão inválida');
    assert.equal((await open(`ws://127.0.0.1:${r.port}/ws?role=root&session=sess-sec-0001&token=${r.token}`)).ok, false, 'papel inválido');
    const good = await open(`ws://127.0.0.1:${r.port}/ws?role=manager&session=sess-sec-0001&token=${r.token}`); assert.ok(good.ok); good.ws.close();
    const nativo = { origin: 'http://127.0.0.1' };   // o que o WebSocket do Unreal envia
    const ue = await open(`ws://127.0.0.1:${r.port}/ws?role=viewer&session=sess-sec-0002&token=${r.token}`, nativo); assert.ok(ue.ok, 'espectador Unreal conecta'); ue.ws.close();
    assert.equal((await open(`ws://127.0.0.1:${r.port}/ws?role=viewer&session=sess-sec-0003&token=errado`, nativo)).ok, false, 'token continua obrigatório');
    assert.equal((await open(`ws://127.0.0.1:${r.port}/ws?role=manager&session=sess-sec-0004&token=${r.token}`, nativo)).ok, false, 'a exceção não vale para o gerente');
    assert.equal((await fetch(`${base}/handshake`)).status, 404, 'sem Origin não entrega o token');
    assert.equal((await fetch(`${base}/handshake`, { headers: { origin: 'http://evil.example' } })).status, 403);
    const h = await fetch(`${base}/handshake`, { headers: { origin: ORIGIN } }); assert.equal(h.headers.get('access-control-allow-origin'), ORIGIN); assert.equal((await h.json()).token, r.token);
    assert.equal((await fetch(`${base}/launch`, { method: 'POST', body: '{}' })).status, 403, 'launch sem token');
    assert.equal((await fetch(`${base}/launch`, { method: 'POST', headers: { 'x-asu-token': r.token }, body: JSON.stringify({ sessionId: 'sess-sec-0001' }) })).status, 501, 'sem espectador configurado');
    assert.equal((await probeRelay(base)).viewerConfigured, false);
  } finally { await r.close(); }
  const r2 = await relayWith(); try {
    const bad = await fetch(`http://127.0.0.1:${r2.port}/launch`, { method: 'POST', headers: { 'x-asu-token': r2.token }, body: JSON.stringify({ sessionId: 'a;rm -rf /' }) }); assert.equal(bad.status, 400, 'o id de sessão nunca vira argumento sem validação');
    assert.equal((await fetch(`http://127.0.0.1:${r2.port}/launch`, { method: 'POST', headers: { 'x-asu-token': r2.token }, body: 'x'.repeat(3000) })).status, 413);
  } finally { await r2.close(); }
  assert.equal((await probeRelay('http://127.0.0.1:1', { timeoutMs: 300 })).available, false, 'relay offline é detectado (o app mantém PlayCanvas)');
});

test('ponta a ponta (MLB gravado): gerente envia, relay lança o espectador, espectador recebe tudo em ordem, digest confere, resultado gravado exatamente uma vez', async () => {
  const r = await relayWith(), ledger = createLedger(memoryStorage()), logf = tmpLog('happy'); process.env.MOCK_LOG = logf; let applied = 0;
  try {
    const stream = withSession(mlb, 'sess-e2e-0001'); const states = [];
    const c = startUnrealMatch({ base: `http://127.0.0.1:${r.port}`, token: r.token, stream, ledger, apply: () => applied++, onStatus: s => states.push(s.status) });
    const out = await Promise.race([c.promise, sleep(15000).then(() => { throw new Error(`sem conclusão; estados ${states}`); })]);
    assert.deepEqual([out.status, out.commit, out.digestMatches], ['completed', 'committed', true]); assert.equal(applied, 1);
    await until(() => logOf(logf).some(l => l.resultAck !== undefined)); const log = logOf(logf); const evs = log.filter(l => l.type === MSG.EVENT).map(l => l.seq);
    assert.deepEqual(evs, stream.events.map(e => e.seq), 'o espectador viu cada evento uma vez e em ordem'); assert.ok(log.some(l => l.done && l.digestOk) && log.some(l => l.resultAck === true));
    assert.equal(log.findIndex(l => l.type === MSG.DONE) > log.findLastIndex(l => l.type === MSG.EVENT), true, 'MatchComplete só depois do último evento (sem spoiler)');
    assert.ok(states.includes('viewer_ready') && states.includes('completed'));
    assert.equal(ledger.get('sess-e2e-0001').result.score.home, mlb.done.result.score.home);
    // mesma sessão de novo: não regrava; outra sessão para a mesma partida: conflito
    const again = startUnrealMatch({ base: `http://127.0.0.1:${r.port}`, token: r.token, stream: withSession(mlb, 'sess-e2e-0002'), ledger, apply: () => applied++, launch: false });
    await until(() => again.status === 'sent'); again.finishWithoutViewer(); const o2 = await again.promise; assert.equal(o2.commit, 'conflict'); assert.equal(applied, 1, 'segunda sessão da mesma partida não reaplica');
  } finally { delete process.env.MOCK_LOG; await r.close(); }
});

test('entrega desordenada/duplicada do gerente: o espectador ainda recebe a sequência oficial uma única vez', async () => {
  const r = await relayWith(), logf = tmpLog('shuffle'); process.env.MOCK_LOG = logf;
  try {
    const stream = withSession(mlb, 'sess-shuf-0001'), id = stream.init.sessionId;
    const m = await open(`ws://127.0.0.1:${r.port}/ws?role=manager&session=${id}&token=${r.token}`, { origin: ORIGIN }); assert.ok(m.ok); const errors = []; m.ws.onmessage = e => { const j = JSON.parse(e.data); if (j.type === MSG.ERR) errors.push(j.code); };
    m.ws.send(JSON.stringify(stream.init));
    const pairs = stream.events.map((e, i) => (i % 7 === 3 ? [stream.events[i + 1] ?? e, e] : [e])).flat(); for (const e of [...pairs, ...stream.events.slice(0, 40)]) m.ws.send(JSON.stringify(e));   // pares trocados + repetição dos 40 primeiros
    m.ws.send(JSON.stringify(stream.done)); await sleep(150);
    const res = await fetch(`http://127.0.0.1:${r.port}/launch`, { method: 'POST', headers: { 'x-asu-token': r.token }, body: JSON.stringify({ sessionId: id }) }); assert.equal(res.status, 202);
    await until(() => logOf(logf).some(l => l.resultAck !== undefined || l.done), 12000);
    const log = logOf(logf); assert.deepEqual(log.filter(l => l.type === MSG.EVENT).map(l => l.seq), stream.events.map(e => e.seq)); assert.ok(log.find(l => l.done).digestOk);
    m.ws.close();
  } finally { delete process.env.MOCK_LOG; await r.close(); }
});

test('mensagens inválidas do gerente e do espectador viram BridgeError, nunca alteram o fluxo; MatchComplete com digest errado é recusado', async () => {
  const r = await relayWith({ viewerCommand: null }), id = 'sess-bad-0001';
  try {
    const m = await open(`ws://127.0.0.1:${r.port}/ws?role=manager&session=${id}&token=${r.token}`); const errs = []; m.ws.onmessage = e => errs.push(JSON.parse(e.data).code);
    m.ws.send('{ não é json'); m.ws.send(JSON.stringify(make(MSG.EVENT, id, { seq: 1, t: 0, kind: 'X', payload: {} })));   // antes do MatchInit
    const stream = withSession(mlb, id); m.ws.send(JSON.stringify(stream.init)); m.ws.send(JSON.stringify({ ...stream.events[0], kind: 'GOAL' })); for (const e of stream.events.slice(0, 5)) m.ws.send(JSON.stringify(e));
    m.ws.send(JSON.stringify({ ...stream.done, digest: 'ffffffffffffffff' })); await sleep(200);
    assert.ok(errs.filter(c => c === 'invalid_message').length >= 4, `erros: ${errs}`); assert.equal(r.sessions.get(id).events.length, 5, 'só os 5 eventos válidos e contíguos entraram'); assert.equal(r.sessions.get(id).done, null, 'digest errado não é aceito');
    m.ws.close();
    const v = await open(`ws://127.0.0.1:${r.port}/ws?role=viewer&session=${id}&token=${r.token}`); const verr = []; v.ws.onmessage = e => verr.push(JSON.parse(e.data));
    v.ws.send(JSON.stringify(make(MSG.CMD, id, { cmdId: 'c1', command: 'setRate', args: { rate: 9999 } }))); v.ws.send(JSON.stringify(make(MSG.CMD, id, { cmdId: 'c2', command: 'setScore', args: { home: 99 } }))); await sleep(150);
    assert.equal(verr.filter(x => x.type === MSG.ERR && x.code === 'invalid_message').length, 2, 'rate absurdo e comando inexistente são recusados'); v.ws.close();
  } finally { await r.close(); }
});

test('apresentação: pausar o espectador só pausa a entrega; retomar continua; comando cancel não grava resultado; replay é só leitura', async () => {
  const r = await relayWith({ timeScale: 600 }), ledger = createLedger(memoryStorage()); let applied = 0;
  try {
    const stream = withSession(mlb, 'sess-pres-0001'), c = startUnrealMatch({ base: `http://127.0.0.1:${r.port}`, token: r.token, stream, ledger, apply: () => applied++, launch: false });
    await until(() => c.status === 'sent');
    const v = await open(`ws://127.0.0.1:${r.port}/ws?role=viewer&session=${stream.init.sessionId}&token=${r.token}`), got = [], acks = []; v.ws.onmessage = e => { const j = JSON.parse(e.data); if (j.type === MSG.EVENT) got.push(j.seq); if (j.type === MSG.ACK) acks.push(j); };
    const cmd = (id, command, args) => v.ws.send(JSON.stringify(make(MSG.CMD, stream.init.sessionId, { cmdId: id, command, ...(args ? { args } : {}) })));
    v.ws.send(JSON.stringify(make(MSG.READY, stream.init.sessionId, { viewer: 'teste', viewerVersion: '1' }))); await until(() => got.length > 10);
    cmd('p1', 'pause'); await sleep(120); const frozen = got.length; await sleep(300); assert.equal(got.length, frozen, 'pausado: nada novo chega'); assert.ok(acks.find(a => a.cmdId === 'p1').effect.includes('apresentação'));
    cmd('rp', 'requestReplay'); await sleep(60); assert.ok(acks.find(a => a.cmdId === 'rp').ok); assert.equal(applied, 0);
    cmd('r1', 'resume'); await until(() => got.length > frozen + 20); assert.deepEqual(got, got.map((_, i) => i + 1), 'continua em ordem, sem pular nem repetir');
    cmd('x1', 'cancel'); const out = await Promise.race([c.promise, sleep(3000).then(() => null)]); assert.equal(out?.status, 'cancelled'); assert.equal(applied, 0, 'cancelado: nenhum resultado gravado'); assert.equal(ledger.list().length, 0);
    v.ws.close();
  } finally { await r.close(); }
});

test('falha do espectador: queda no meio vira viewer_lost sem gravar; novo espectador recupera por checkpoint e conclui; resultado gravado uma vez', async () => {
  const r = await relayWith({ timeScale: 2000 }), ledger = createLedger(memoryStorage()), logA = tmpLog('crash'), logB = tmpLog('recover'); let applied = 0; const states = [];
  try {
    const stream = withSession(mlb, 'sess-crash-0001'); process.env.MOCK_LOG = logA; process.env.MOCK_CRASH_AT = '300';
    const c = startUnrealMatch({ base: `http://127.0.0.1:${r.port}`, token: r.token, stream, ledger, apply: () => applied++, onStatus: s => states.push(s.status) });
    await until(() => states.includes('viewer_lost'), 12000); assert.equal(applied, 0, 'queda do espectador não grava nada'); assert.equal(ledger.list().length, 0);
    delete process.env.MOCK_CRASH_AT; process.env.MOCK_LOG = logB;
    const res = await fetch(`http://127.0.0.1:${r.port}/launch`, { method: 'POST', headers: { 'x-asu-token': r.token }, body: JSON.stringify({ sessionId: stream.init.sessionId }) }); assert.equal(res.status, 202, 'novo lançamento após a queda é permitido');
    const out = await Promise.race([c.promise, sleep(15000).then(() => { throw new Error(`sem conclusão ${states}`); })]);
    assert.equal(out.commit, 'committed'); assert.equal(applied, 1); const b = logOf(logB);
    assert.ok(b.some(l => l.type === MSG.SNAP && l.reason === 'recovery'), 'recuperou por checkpoint (estado perdido)'); assert.ok(b.some(l => l.done && l.digestOk));
    const seqs = b.filter(l => l.type === MSG.EVENT).map(l => l.seq), snap = b.find(l => l.type === MSG.SNAP); assert.ok(seqs[0] > 1 && seqs[0] === snap.cursor + 1, `retomou logo após o checkpoint (cursor ${snap.cursor}, primeiro seq ${seqs[0]}), não do início`); assert.deepEqual(seqs, stream.events.slice(snap.cursor).map(e => e.seq), 'daí em diante, sequência completa e sem repetição');
  } finally { delete process.env.MOCK_LOG; delete process.env.MOCK_CRASH_AT; await r.close(); }
});

test('espectador que não abre: timeout vira erro explícito; sem gravar até o usuário escolher "concluir sem espectador", que grava uma vez', async () => {
  const sleeper = [process.execPath, '-e', 'setTimeout(()=>{}, 3000)'], r = await relayWith({ viewerCommand: sleeper, launchTimeoutMs: 300 }), ledger = createLedger(memoryStorage()); let applied = 0; const states = [];
  try {
    const stream = withSession(mlb, 'sess-tmo-0001'), c = startUnrealMatch({ base: `http://127.0.0.1:${r.port}`, token: r.token, stream, ledger, apply: () => applied++, onStatus: s => states.push(`${s.status}${s.code ? ':' + s.code : ''}`) });
    await until(() => states.includes('error:timeout')); assert.equal(applied, 0);
    const o = c.finishWithoutViewer(); assert.deepEqual([o.status, o.commit, o.viewer], ['completed', 'committed', false]); assert.equal(applied, 1); assert.equal(c.finishWithoutViewer().commit, 'committed', 'chamar de novo não regrava'); assert.equal(applied, 1);
  } finally { await r.close(); }
});

test('cancelar no gerente avisa o espectador (ele encerra) e não grava nada', async () => {
  const r = await relayWith({ timeScale: 200 }), ledger = createLedger(memoryStorage()), logf = tmpLog('mgrcancel'); process.env.MOCK_LOG = logf; let applied = 0;
  try {
    const stream = withSession(mlb, 'sess-cnl-0001'), c = startUnrealMatch({ base: `http://127.0.0.1:${r.port}`, token: r.token, stream, ledger, apply: () => applied++ });
    await until(() => logOf(logf).filter(l => l.type === MSG.EVENT).length > 5, 10000); c.cancel();
    await until(() => logOf(logf).some(l => l.managerExit === 'closed'), 5000); assert.equal(applied, 0); assert.equal(ledger.list().length, 0); assert.equal(c.cancel().status, 'cancelled', 'cancelar de novo é inofensivo');
  } finally { delete process.env.MOCK_LOG; await r.close(); }
});
