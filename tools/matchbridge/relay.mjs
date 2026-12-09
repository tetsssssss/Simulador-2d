// Relay local do MatchBridge:  node tools/matchbridge/relay.mjs [porta]   (somente 127.0.0.1)
// O gerente (navegador/PWA ou Node) fala ws://127.0.0.1:<porta>/ws?role=manager; o espectador 3D (Unreal, ou o mock de teste) fala role=viewer.
// O relay NÃO simula nada: guarda o fluxo oficial vindo do gerente, controla só o relógio de APRESENTAÇÃO (pausa/velocidade do espectador) e valida tudo.
// Segurança: só loopback; token por execução (comparação em tempo constante); Origin do navegador precisa estar na lista; mensagens validadas e limitadas;
// o executável do espectador vem de um arquivo de configuração local e nunca de uma requisição (os argumentos são fixos).
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { attachWebSocketServer } from '../unreal/ws.mjs';
import { SCHEMA_VERSION, SESSION_ID, MSG, decode, make, digestEvents, RATE_MIN, RATE_MAX } from '../../core/matchbridge/schema.js';
import { createSession, createInbox } from '../../core/matchbridge/session.js';

const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const MAX_EVENTS = 60000, MAX_SESSIONS = 8;
// O WebSocket do Unreal (libwebsockets) sempre envia este Origin; só vale para o papel viewer, e o token continua obrigatório.
const NATIVE_ORIGIN = 'http://127.0.0.1';

export async function startRelay({ port = 0, host = '127.0.0.1', token = randomBytes(24).toString('hex'), allowedOrigins = [], viewerCommand = null, timeScale = 1, tickMs = 40, launchTimeoutMs = 30000, log = () => {} } = {}) {
  if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1') throw new Error('o relay só escuta em loopback');
  const sessions = new Map();
  const originOk = o => !o || allowedOrigins.includes(o);
  const send = (ws, m) => { if (ws) ws.send(JSON.stringify(m)); };
  const err = (ws, sessionId, code, message) => send(ws, make(MSG.ERR, sessionId, { code, message }));

  function getSession(id) {
    if (sessions.has(id)) return sessions.get(id);
    if (sessions.size >= MAX_SESSIONS) return null;
    const s = { id, fsm: createSession({ sessionId: id, sport: null, matchId: null }), init: null, inbox: createInbox(), events: [], snaps: [], done: null, mgr: null, viewer: null, delivered: 0, simT: 0, rate: 1, paused: false, finished: false, child: null, launchTimer: null, cancelled: false };
    sessions.set(id, s); return s;
  }
  const stopLaunchTimer = s => { clearTimeout(s.launchTimer); s.launchTimer = null; };
  const fail = (s, code, message) => { stopLaunchTimer(s); s.fsm.transition('failed', code); err(s.mgr, s.id, code, message); };

  // Relógio de apresentação: libera ao espectador os eventos oficiais cujo tempo de simulação já passou. Nunca antecipa nada (sem spoilers).
  function pump(s) {
    if (!s.viewer || s.paused || s.cancelled || !s.fsm.is('running')) return;
    s.simT += (tickMs / 1000) * s.rate * timeScale;
    while (s.delivered < s.events.length && s.events[s.delivered].t <= s.simT) send(s.viewer, s.events[s.delivered++]);
    if (!s.finished && s.done && s.delivered >= s.events.length) { s.finished = true; s.fsm.transition('completed'); send(s.viewer, s.done); }
  }
  const timer = setInterval(() => { for (const s of sessions.values()) pump(s); }, tickMs);

  function onManager(ws, s, text) {
    const d = decode(text); if (!d.ok) return err(ws, s.id, 'invalid_message', d.errors.join('; ').slice(0, 180));
    const m = d.msg; if (m.sessionId !== s.id) return err(ws, s.id, 'unknown_session', 'sessionId diferente do canal');
    if (m.type === MSG.INIT) { if (s.init && s.init.matchId !== m.matchId) return err(ws, s.id, 'duplicate_session', 'sessão já iniciada para outra partida'); s.init = m; s.fsm.sport = m.sport; return; }
    if (!s.init) return err(ws, s.id, 'invalid_message', 'MatchInit deve vir primeiro');
    if (m.type === MSG.EVENT) {
      if (s.events.length >= MAX_EVENTS) return err(ws, s.id, 'queue_overflow', 'fluxo grande demais');
      const r = s.inbox.push(m); if (r.overflow) return err(ws, s.id, 'queue_overflow', 'fila de eventos cheia');
      for (const e of r.released) s.events.push(e); if (r.gap) err(ws, s.id, 'out_of_order', `esperava seq ${s.inbox.last + 1}`); return;
    }
    if (m.type === MSG.SNAP) { s.snaps.push(m); if (s.snaps.length > 4000) s.snaps.shift(); return; }
    if (m.type === MSG.DONE) {
      if (m.eventCount !== s.events.length || m.digest !== digestEvents(s.events)) return err(ws, s.id, 'invalid_message', 'MatchComplete não confere com os eventos recebidos (digest/contagem)');
      s.done = m; return;
    }
    if (m.type === MSG.RESULT_ACK) { send(s.viewer, m); if (m.committed) s.fsm.transition('acknowledged'); return; }
    if (m.type === MSG.PING) return;
    err(ws, s.id, 'unsupported', `${m.type} não é aceito do gerente`);
  }

  function onViewer(ws, s, text) {
    const d = decode(text); if (!d.ok) return err(ws, s.id, 'invalid_message', d.errors.join('; ').slice(0, 180));
    const m = d.msg; if (m.sessionId !== s.id) return err(ws, s.id, 'unknown_session', 'sessionId diferente do canal');
    if (m.type === MSG.READY) {
      if (!s.init) return err(ws, s.id, 'unknown_session', 'gerente ainda não enviou MatchInit');
      stopLaunchTimer(s); if (s.fsm.is('prepared')) s.fsm.transition('launching'); if (s.fsm.is('failed')) s.fsm.transition('launching', 'reconexão');
      if (s.fsm.is('launching')) s.fsm.transition('ready'); if (s.fsm.is('running') || s.fsm.is('paused')) { /* reconexão durante a partida */ }
      send(ws, s.init);
      const c = m.cursor ?? 0;
      if (c === 0 && s.delivered > 0) {   // espectador perdeu o estado: recupera por checkpoint já exibido (≤ delivered), sem adiantar o jogo
        const snap = [...s.snaps].reverse().find(x => x.cursor <= s.delivered);
        if (snap) { send(ws, { ...snap, reason: 'recovery' }); s.delivered = snap.cursor; }
        else s.delivered = 0;
      } else s.delivered = Math.min(c, s.delivered || c);
      s.viewer = ws; s.finished = false; if (s.fsm.is('ready')) s.fsm.transition('running');
      send(s.mgr, m); return;
    }
    if (m.type === MSG.CMD) {
      const ack = (ok, reason, effect) => send(ws, make(MSG.ACK, s.id, { cmdId: m.cmdId, ok, ...(reason ? { reason } : {}), ...(effect ? { effect } : {}) }));
      if (m.command === 'pause') { s.paused = true; if (s.fsm.is('running')) s.fsm.transition('paused'); return ack(true, null, 'apenas a apresentação foi pausada; o jogo oficial já está decidido pelo gerente'); }
      if (m.command === 'resume') { s.paused = false; if (s.fsm.is('paused')) s.fsm.transition('running'); return ack(true); }
      if (m.command === 'setRate') { s.rate = Math.max(RATE_MIN, Math.min(RATE_MAX, m.args.rate)); return ack(true, null, `rate=${s.rate}`); }
      if (m.command === 'requestSnapshot') { const snap = [...s.snaps].reverse().find(x => x.cursor <= s.delivered); if (snap) send(ws, { ...snap, reason: 'recovery' }); return ack(!!snap, snap ? null : 'sem checkpoint ainda'); }
      if (m.command === 'requestReplay') return ack(true, null, 'somente leitura: o replay usa eventos já entregues e nunca volta ao gerente');
      if (m.command === 'cancel') { s.cancelled = true; ack(true, null, 'partida cancelada; nenhum resultado foi gravado'); send(s.mgr, make(MSG.EXIT, s.id, { reason: 'cancelled', lastSeq: s.delivered })); return; }
    }
    if (m.type === MSG.EXIT) { send(s.mgr, m); return; }
    if (m.type === MSG.PING || m.type === MSG.ERR) { if (m.type === MSG.ERR) send(s.mgr, m); return; }
    err(ws, s.id, 'unsupported', `${m.type} não é aceito do espectador`);
  }

  const parse = req => { try { return new URL(req.url, 'http://127.0.0.1'); } catch { return null; } };
  const authorize = req => {
    const u = parse(req); if (!u) return false;
    const role = u.searchParams.get('role'), id = u.searchParams.get('session'), tok = u.searchParams.get('token');
    return (role === 'manager' || role === 'viewer') && SESSION_ID.test(id || '') && safeEq(tok || '', token) && (originOk(req.headers.origin) || (role === 'viewer' && req.headers.origin === NATIVE_ORIGIN));
  };
  const http = createServer(async (req, res) => {
    const origin = req.headers.origin, allowed = originOk(origin) && !!origin;
    const cors = allowed ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'content-type,x-asu-token', 'access-control-allow-methods': 'GET,POST,OPTIONS', vary: 'origin' } : {};
    const json = (code, body) => { res.writeHead(code, { 'content-type': 'application/json', ...cors }); res.end(JSON.stringify(body)); };
    if (!originOk(origin)) return json(403, { error: 'origin_not_allowed' });
    if (req.method === 'OPTIONS') { res.writeHead(204, { ...cors, ...(allowed && req.headers['access-control-request-private-network'] ? { 'access-control-allow-private-network': 'true' } : {}) }); return res.end(); }   // Private Network Access: páginas não-loopback (PWA hospedado) → relay local, só para origem permitida
    const u = parse(req); if (!u) return json(400, { error: 'bad_url' });
    if (u.pathname === '/status') return json(200, { ok: true, schema: SCHEMA_VERSION, viewerConfigured: !!viewerCommand, sessions: sessions.size });
    if (u.pathname === '/handshake' && origin) return json(200, { token, schema: SCHEMA_VERSION });   // só com Origin permitido (página do próprio app)
    if (u.pathname === '/launch' && req.method === 'POST') {
      if (!safeEq(req.headers['x-asu-token'] || '', token)) return json(403, { error: 'auth_failed' });
      if (!viewerCommand) return json(501, { error: 'viewer_not_configured', hint: 'Defina unreal/viewer.config.json com o caminho do espectador instalado.' });
      let body = ''; for await (const c of req) { body += c; if (body.length > 2000) return json(413, { error: 'too_large' }); }
      let j; try { j = JSON.parse(body); } catch { return json(400, { error: 'invalid_json' }); }
      if (!SESSION_ID.test(j?.sessionId || '')) return json(400, { error: 'invalid_session' });
      const s = getSession(j.sessionId); if (!s) return json(429, { error: 'too_many_sessions' });
      if (s.child && s.child.exitCode === null) return json(409, { error: 'already_launched' });
      const [exe, ...fixed] = viewerCommand;
      try { s.child = spawn(exe, [...fixed, `-MatchSession=${s.id}`, `-MatchRelay=ws://127.0.0.1:${http.address().port}/ws`], { env: { ...process.env, ASU_MATCH_TOKEN: token }, stdio: process.env.ASU_RELAY_DEBUG ? 'inherit' : 'ignore', shell: false }); }
      catch (e) { return json(500, { error: 'spawn_failed', message: String(e.message).slice(0, 120) }); }
      s.child.on('error', e => { log('viewer error', e.message); fail(s, 'internal', 'não foi possível iniciar o espectador'); }); s.fsm.transition('launching', 'spawn');
      s.launchTimer = setTimeout(() => { if (s.fsm.is('launching')) { fail(s, 'timeout', 'espectador não ficou pronto a tempo'); try { s.child?.kill(); } catch { /* já saiu */ } } }, launchTimeoutMs);
      return json(202, { ok: true, sessionId: s.id });
    }
    json(404, { error: 'not_found' });
  });
  attachWebSocketServer(http, (ws, req) => {
    const u = parse(req), role = u.searchParams.get('role'), id = u.searchParams.get('session'), s = getSession(id);
    if (!s) { err(ws, id, 'internal', 'limite de sessões'); return ws.close(); }
    if (role === 'manager') { if (s.mgr) { err(ws, id, 'duplicate_session', 'já existe gerente conectado'); return ws.close(); } s.mgr = ws; ws.on('message', t => onManager(ws, s, t)); ws.on('close', () => { if (s.mgr === ws) { s.mgr = null; if (!s.fsm.is('acknowledged', 'closed') && !s.cancelled) { s.cancelled = true; send(s.viewer, make(MSG.EXIT, s.id, { reason: 'closed' })); } } }); }   // gerente saiu antes do fim: avisa o espectador, nada é gravado
    else { if (s.viewer) { try { s.viewer.close(); } catch { /* substituído */ } } ws.on('message', t => onViewer(ws, s, t)); ws.on('close', () => { if (s.viewer === ws) { s.viewer = null; if (!s.finished && !s.cancelled && s.fsm.is('running', 'paused', 'ready')) { s.fsm.transition('failed', 'viewer desconectou'); send(s.mgr, make(MSG.EXIT, s.id, { reason: 'closed', lastSeq: s.delivered })); } } }); }
  }, '/ws', authorize);
  await new Promise(r => http.listen(port, host, r));
  return {
    port: http.address().port, token, sessions,
    close: () => new Promise(r => { clearInterval(timer); for (const s of sessions.values()) { try { s.child?.kill(); } catch { /* já saiu */ } stopLaunchTimer(s); try { s.mgr?.close(); s.viewer?.close(); } catch { /* já fechado */ } } http.closeAllConnections?.(); let done = false; const fin = () => { if (!done) { done = true; r(); } }; http.close(fin); setTimeout(fin, 400); }),
  };
}

// pathToFileURL: no Windows o pathname da URL nunca é igual ao caminho do argv
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cfgPath = new URL('../../unreal/viewer.config.json', import.meta.url);
  let viewerCommand = null; try { const { readFileSync } = await import('node:fs'); const c = JSON.parse(readFileSync(cfgPath, 'utf8')); if (Array.isArray(c.command) && c.command.every(x => typeof x === 'string')) viewerCommand = c.command; } catch { /* sem espectador configurado */ }
  const origins = (process.env.ASU_ORIGINS || 'http://localhost:8765,http://127.0.0.1:8765').split(',');
  const r = await startRelay({ port: +process.argv[2] || 8777, allowedOrigins: origins, viewerCommand, log: console.log });
  console.log(`MatchBridge relay em ws://127.0.0.1:${r.port}/ws  (espectador ${viewerCommand ? 'configurado' : 'NÃO configurado'}; origens: ${origins.join(', ')})`);
}
