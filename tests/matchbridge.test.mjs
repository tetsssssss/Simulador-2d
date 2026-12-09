// MatchBridge v2: contrato, ordem/duplicatas/recuperação, máquina de estados, livro idempotente e fluxos oficiais gravados dos motores reais (MLB, NHL, NFL).
// Nenhum teste aqui prova uma partida no Unreal: provam o contrato e o fluxo que o Unreal consumirá.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toId, validate, decode, encode, make, MSG, SCHEMA_VERSION, MAX_MESSAGE_BYTES, versionCompatible, digestEvents, EVENT_KINDS } from '../core/matchbridge/schema.js';
import { createSession, createInbox, canTransition } from '../core/matchbridge/session.js';
import { createLedger, commitOnce } from '../core/matchbridge/ledger.js';
import { recordMlb, recordNhl, recordNfl, memoryStorage, makeMlbEngine, makeNhlEngine } from '../tools/matchbridge/headless.mjs';
import { lines, FIXTURE_SEEDS } from '../tools/matchbridge/make_fixtures.mjs';

const fx = sport => readFileSync(new URL(`../unreal/fixtures/${sport}.matchbridge.jsonl`, import.meta.url), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const manifest = JSON.parse(readFileSync(new URL('../unreal/fixtures/manifest.json', import.meta.url), 'utf8'));
const parts = msgs => ({ init: msgs.find(m => m.type === MSG.INIT), events: msgs.filter(m => m.type === MSG.EVENT), snaps: msgs.filter(m => m.type === MSG.SNAP), done: msgs.find(m => m.type === MSG.DONE) });

test('schema: mensagens válidas passam; versão major incompatível, tipo desconhecido, id ruim, kind fora do esporte e rate fora da faixa falham', () => {
  const ok = make(MSG.CMD, 'sess-abc-0001', { cmdId: 'c1', command: 'setRate', args: { rate: 2 } });
  assert.ok(validate(ok).ok, JSON.stringify(validate(ok)));
  assert.ok(!validate({ ...ok, schema: '1.0.0' }).ok); assert.ok(!validate({ ...ok, schema: '3.0.0' }).ok); assert.ok(validate({ ...ok, schema: '2.9.1' }).ok, 'menor/patch maior é tolerado');
  assert.ok(versionCompatible('2.0.0') && !versionCompatible('abc') && !versionCompatible('2.0'));
  assert.ok(!validate({ ...ok, type: 'rm -rf' }).ok); assert.ok(!validate(null).ok); assert.ok(!validate([]).ok);
  assert.ok(!validate({ ...ok, sessionId: '../../etc' }).ok); assert.ok(!validate({ ...ok, sessionId: 'a b c d e f g h' }).ok);
  for (const rate of [0, 0.1, 99, NaN, '2']) assert.ok(!validate({ ...ok, args: { rate } }).ok, `rate ${rate}`);
  assert.ok(!validate({ ...ok, command: 'setScore' }).ok, 'não existe comando que altere o placar');
  assert.ok(!validate({ ...ok, command: 'exec' }).ok, 'nenhum comando executa programa');
  const ev = make(MSG.EVENT, 'sess-abc-0001', { seq: 1, t: 0, kind: 'GOAL', sport: 'nhl', payload: {} });
  assert.ok(validate(ev).ok); assert.ok(!validate({ ...ev, sport: 'mlb' }).ok, 'GOAL não existe no MLB'); assert.ok(!validate({ ...ev, seq: 0 }).ok); assert.ok(!validate({ ...ev, seq: 1.5 }).ok);
  assert.ok(!decode('{ nope').ok); assert.ok(!decode('x'.repeat(MAX_MESSAGE_BYTES + 1)).ok); assert.ok(!decode(42).ok);
  assert.ok(decode(encode({ type: MSG.PING, at: 1 })).ok);
});

test('fixtures gravadas: 3 esportes, todas as mensagens válidas, seq contíguo, placar monótono e igual ao resultado oficial, digest confere', () => {
  for (const sport of ['mlb', 'nhl', 'nfl']) {
    const { init, events, snaps, done } = parts(fx(sport));
    assert.equal(init.sport, sport); assert.equal(init.schema, SCHEMA_VERSION); assert.ok(validate(init).ok, `${sport} init: ${validate(init).errors}`);
    for (const m of [...events, ...snaps, done]) { const v = validate(m); assert.ok(v.ok, `${sport} ${m.type} ${m.seq ?? ''}: ${v.errors}`); }
    assert.deepEqual(events.map(e => e.seq), events.map((_, i) => i + 1), `${sport}: seq contíguo a partir de 1`);
    let prevT = -1; for (const e of events) { assert.ok(e.t >= prevT - 1e-9, `${sport}: tempo não recua (seq ${e.seq}: ${e.t} < ${prevT})`); prevT = e.t; }
    let h = 0, a = 0; for (const e of events) if (e.score) { assert.ok(e.score.home >= h && e.score.away >= a, `${sport}: placar nunca diminui (seq ${e.seq})`); h = e.score.home; a = e.score.away; }
    assert.deepEqual({ home: h, away: a }, done.result.score, `${sport}: último placar do fluxo = placar oficial`);
    assert.equal(done.eventCount, events.length); assert.equal(done.lastSeq, events.length); assert.equal(done.digest, digestEvents(events));
    assert.equal(manifest.fixtures[sport].digest, done.digest);
    assert.ok(snaps.every(s => s.cursor >= 0 && s.cursor <= events.length) && snaps.at(-1).cursor === events.length, `${sport}: último snapshot no fim do fluxo`);
    assert.ok(done.result.winner === 'home' || done.result.winner === 'away', `${sport}: houve vencedor`);
    assert.ok(init.lineups.home.length >= 9 && init.lineups.away.length >= 9 && init.lineups.home.every(p => p.id && p.name));
    assert.ok(!init.caps.includes('pitchByPitch') || sport === 'mlb', 'capacidades só anunciadas onde o motor as fornece');
    for (const c of ['tickPositions', 'ballTrajectory', 'playClock', 'replaySeek']) assert.ok(!init.caps.includes(c), `${sport}: ${c} não é entregue pelo fluxo, então não é anunciado`);
    if (sport === 'mlb') assert.ok(events.some(e => e.kind === 'PITCH' && e.payload.mph > 0 && e.payload.pitchType), 'MLB: pitchByPitch tem tipo e velocidade reais do motor');
  }
});

test('fixtures não derivam: gravar de novo com a mesma semente reproduz byte a byte (determinismo dos motores)', async () => {
  const fresh = { mlb: recordMlb({ seed: FIXTURE_SEEDS.mlb }), nhl: recordNhl({ seed: FIXTURE_SEEDS.nhl }), nfl: await recordNfl({ seed: FIXTURE_SEEDS.nfl }) };
  for (const sport of Object.keys(fresh)) assert.equal(lines(fresh[sport]), readFileSync(new URL(`../unreal/fixtures/${sport}.matchbridge.jsonl`, import.meta.url), 'utf8').replace(/\r\n/g, '\n'),`${sport} mudou: rode node tools/matchbridge/make_fixtures.mjs e revise o diff`);
  assert.notEqual(recordMlb({ seed: 'other' }).done.digest, fresh.mlb.done.digest, 'semente diferente = outro jogo');
});

test('paridade: o observer do NFL não altera a partida oficial (mesmo placar, jogadas e log com e sem observer)', async () => {
  const { simulateGame } = await import('../nfl/src/game/match.js'); const { roster } = await import('../nfl/tests/fixtures.mjs');
  const rows = roster(), args = { roster: rows, home: 'SEA', away: 'NE', seed: 'parity-1', quarterMin: 15 };
  const plain = await simulateGame(args); let calls = 0; const watched = await simulateGame({ ...args, observer: () => { calls++; } });
  assert.deepEqual([plain.homeScore, plain.awayScore, plain.playNo, plain.quarter, plain.log.length], [watched.homeScore, watched.awayScore, watched.playNo, watched.quarter, watched.log.length]);
  assert.deepEqual(plain.scoring, watched.scoring); assert.equal(calls, watched.playNo, 'um aviso por jogada oficial (scrimmage + chutes)');
});

test('casos de regra reais: MLB extra innings e walk-off, NHL prorrogação/pênalti/powerplay e shootout, NFL prorrogação — fluxo coerente com o resultado', async () => {
  const x = recordMlb({ seed: 'edge-m2' }); assert.ok(x.state.inning > 9 && x.done.result.innings === x.state.inning, 'extra innings');
  assert.ok(x.events.some(e => e.kind === 'INNING_START' && e.payload.inning === 10));
  const w = recordMlb({ seed: 'edge-m12' }); assert.ok(w.done.result.walkoff && w.events.at(-1).kind === 'FINAL', 'walk-off termina na entrada final');
  const o = recordNhl({ seed: 'edge-h0' }); assert.ok(o.done.result.periods > 3 && o.events.some(e => e.kind === 'POWER_PLAY') && o.events.some(e => e.kind === 'PENALTY'), 'prorrogação + powerplay + penalidade');
  const s = recordNhl({ seed: 'edge-h9' }); assert.ok(s.done.result.shootout && s.events.some(e => e.kind === 'SHOOTOUT'), 'shootout');
  const n = await recordNfl({ seed: 'edge-n29' }); assert.ok(n.state.quarter > 4 && n.done.result.overtime, 'prorrogação NFL'); assert.ok(n.events.some(e => e.kind === 'PUNT') && n.events.some(e => e.kind === 'FIELD_GOAL') || n.events.some(e => e.kind === 'TOUCHDOWN'));
  for (const r of [x, w, o, s, n]) { const last = r.events.filter(e => e.score).at(-1).score; assert.deepEqual(last, r.done.result.score); for (const m of [...r.events, ...r.snapshots, r.done]) assert.ok(validate(m).ok, validate(m).errors.join()); }
  const kinds = new Set(o.events.map(e => e.kind)); for (const k of kinds) assert.ok(EVENT_KINDS.nhl.includes(k));
});

test('inbox: duplicata ignorada, fora de ordem espera o buraco fechar, fila limitada, snapshot recupera o cursor sem perder o digest oficial', () => {
  const { events, done } = parts(fx('mlb')); const inbox = createInbox();
  assert.equal(inbox.push(events[0]).released.length, 1); assert.ok(inbox.push(events[0]).duplicate, 'repetido é descartado');
  const early = inbox.push(events[2]); assert.ok(early.gap && early.released.length === 0 && inbox.last === 1, 'seq 3 sem o 2: espera');
  const fill = inbox.push(events[1]); assert.deepEqual(fill.released.map(e => e.seq), [2, 3], 'o buraco fechou: libera 2 e 3 em ordem'); assert.ok(!inbox.gap);
  const small = createInbox({ maxQueue: 3 }); for (const e of events.slice(5, 8)) small.push(e); const over = small.push(events[9]); assert.ok(over.overflow && small.stats.overflows === 1);
  for (const e of [...events].reverse()) inbox.push(e); for (const e of events) inbox.push(e);   // tudo ao contrário e depois repetido
  assert.equal(inbox.last, events.length); assert.equal(inbox.log.length, events.length, 'cada evento entregue exatamente uma vez'); assert.equal(inbox.digest(), done.digest);
  const lost = createInbox(); lost.push(events[0]); lost.push(events[5]); const out = lost.recoverTo(5);
  assert.deepEqual(out.map(e => e.seq), [6], 'snapshot no cursor 5 fecha o buraco e libera o evento 6 que esperava'); assert.equal(lost.last, 6); assert.ok(!lost.gap);
});

test('máquina de estados: caminho feliz, reconexão, falha com retry, e transições inválidas são recusadas', () => {
  const s = createSession({ sessionId: 'sess-fsm-0001', sport: 'mlb', matchId: 'm1' });
  for (const to of ['launching', 'ready', 'running', 'paused', 'running', 'completed', 'acknowledged', 'closed']) assert.ok(s.transition(to).ok, to);
  assert.ok(!s.transition('running').ok, 'fechada não reabre');
  const f = createSession({ sessionId: 'sess-fsm-0002', sport: 'nhl', matchId: 'm2' });
  assert.ok(!f.transition('running').ok, 'não pula launching/ready'); f.transition('launching'); f.transition('failed', 'timeout'); assert.ok(f.transition('launching').ok, 'retry explícito');
  const r = createSession({ sessionId: 'sess-fsm-0003', sport: 'nfl', matchId: 'm3' }); ['launching', 'ready', 'running'].forEach(t => r.transition(t)); assert.ok(r.transition('launching', 'reconexão').ok);
  assert.ok(canTransition('completed', 'acknowledged') && !canTransition('completed', 'running'), 'depois de concluída nunca volta a rodar');
});

test('ledger: um resultado por sessão e por partida; duplicata e segunda sessão não reaplicam; apply roda uma única vez', () => {
  const st = memoryStorage(), L = createLedger(st); let applied = 0, got = null; const apply = r => { applied++; got = r; };
  const meta = { sessionId: 'sess-led-0001', matchId: 'mlb-BOS-NYY-1', sport: 'mlb', result: { score: { home: 3, away: 2 } }, digest: 'abc' };
  assert.equal(commitOnce(L, meta, apply).status, 'committed'); assert.equal(commitOnce(L, meta, apply).status, 'duplicate');
  assert.equal(commitOnce(L, { ...meta, sessionId: 'sess-led-0002', result: { score: { home: 0, away: 9 } } }, apply).status, 'conflict', 'outra sessão para a mesma partida do calendário');
  assert.equal(applied, 1); assert.deepEqual(got.score, { home: 3, away: 2 });
  const L2 = createLedger(st); assert.equal(L2.get('sess-led-0001').digest, 'abc', 'sobrevive a recarregar'); assert.equal(L2.list().length, 1);
  assert.equal(createLedger({ getItem: () => '{corrompido', setItem() {} }).list().length, 0, 'armazenamento corrompido não derruba');
});

test('paridade com o caminho do PlayCanvas: o motor avançado por quadros (advance, como no jogo ao vivo) termina com o mesmo placar e os mesmos eventos que o gravador do MatchBridge', () => {
  for (const [sport, make, rec] of [['mlb', makeMlbEngine, recordMlb], ['nhl', makeNhlEngine, recordNhl]]) {
    const live = make({ seed: 'parity-live' }); let guard = 0; while (!live.state.over && guard++ < 2e6) live.advance(1 / 60);   // 60 fps de relógio de parede, velocidade 1
    const rec1 = rec({ seed: 'parity-live' });
    assert.deepEqual(live.state.score, rec1.done.result.score, `${sport}: mesmo placar`); assert.equal(live.state.events.length, rec1.events.length, `${sport}: mesma contagem de eventos`);
    assert.deepEqual(live.state.events.map(e => e.type), rec1.events.map(e => e.kind), `${sport}: mesma ordem de eventos`);
  }
});

test('ids livres (ex.: "BOS@NYY#0") viram ids válidos e o gerente recusa um fluxo inválido antes de falar com o relay', async () => {
  assert.equal(toId('BOS@NYY#0'), 'BOS_NYY_0'); assert.equal(toId(''), 'x'); assert.equal(toId('a'.repeat(100)).length, 64);
  const r = recordMlb({ seed: 'toid', matchId: 'BOS@NYY#0' }); assert.equal(r.init.matchId, 'BOS_NYY_0'); assert.ok(validate(r.init).ok);
  const { startUnrealMatch } = await import('../core/matchbridge/manager.js'); const states = [];
  const bad = { ...r, init: { ...r.init, matchId: 'ruim com espaço' } };
  const c = startUnrealMatch({ stream: bad, ledger: createLedger(memoryStorage()), apply() { assert.fail('não pode gravar'); }, launch: false, token: 'x', onStatus: s => states.push(s) });
  await new Promise(res => setTimeout(res, 80)); assert.equal(c.status, 'failed'); assert.match(states.at(-1).message, /fluxo inválido \(MatchInit\)/);
});
