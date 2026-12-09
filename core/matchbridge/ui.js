// Opção "Partida 3D - Unreal" (opcional) para a tela da partida. O PlayCanvas e a simulação rápida continuam exatamente como estão:
// este módulo só acrescenta um botão e um painel de status; sem o relay/espectador instalados o botão fica desativado com instruções.
import { probeRelay, startUnrealMatch } from './manager.js';
import { recordEngineAsync, newSessionId } from './record.js';
import { createLedger } from './ledger.js';

const FLAG = 'asu_unreal';                      // '0' esconde a opção por completo (desligar o Unreal sem tocar no resto)
const BASE_KEY = 'asu_unreal_relay';
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* modo privado */ } } };
export const unrealEnabled = () => store.get(FLAG) !== '0';
export const relayBase = () => store.get(BASE_KEY) || 'http://127.0.0.1:8777';
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[m]));
const lsStorage = { getItem: k => store.get(k), setItem: (k, v) => store.set(k, v) };
export const defaultLedger = () => createLedger(lsStorage);

const STATUS_PT = {
  preparing: 'Preparando…', sent: 'Partida oficial enviada ao relay.', launching: 'Abrindo o espectador Unreal…', viewer_ready: 'Espectador conectado — a partida está sendo exibida.',
  completed: 'Partida concluída e resultado gravado.', cancelled: 'Cancelada. Nenhum resultado foi gravado.', viewer_lost: 'O espectador fechou ou caiu antes do fim. Nada foi gravado.',
  timeout: 'O espectador não ficou pronto a tempo.', launch_failed: 'Não foi possível abrir o espectador.', error: 'Erro no relay.', failed: 'Não foi possível falar com o relay local.',
};
const HELP = `<ol class="mb-help"><li>Gere o espectador Unreal rodando <code>BUILD_UNREAL.bat</code> (requer Unreal Engine 5.8).</li>
<li>Em <code>unreal/viewer.config.json</code> informe o caminho dele: <code>{"command":["C:/Caminho/SportAmericans.exe"]}</code>.</li>
<li>Inicie o relay local: <code>node tools/matchbridge/relay.mjs</code> (ou <code>START_UNREAL.bat</code> no Windows).</li>
<li>Volte aqui e clique em <b>Verificar de novo</b>. O PlayCanvas continua funcionando sem nada disso.</li></ol>`;

// opts: { sport, buildStream(sessionId, onProgress) -> record, apply(stream), matchLabel }
export function mountUnrealOption(host, opts) {
  if (!host || !unrealEnabled()) return () => {};
  const root = document.createElement('span'); root.className = 'mb-unreal'; root.style.cssText = 'display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap';
  root.innerHTML = `<button type="button" class="mb-btn" id="mbUnreal" aria-describedby="mbChip" title="Assistir esta mesma partida oficial no espectador Unreal (opcional)">🎮 Partida 3D - Unreal</button><small class="muted" id="mbChip" role="status"></small>`;
  host.appendChild(root);
  const btn = root.querySelector('#mbUnreal'), chip = root.querySelector('#mbChip'); let state = 'checking', ctl = null, dlg = null, disposed = false;
  async function refresh() {
    state = 'checking'; chip.textContent = 'verificando…'; const r = await probeRelay(relayBase()); if (disposed) return;
    state = !r.available ? 'off' : !r.viewerConfigured ? 'noviewer' : 'ready';
    chip.textContent = { off: 'indisponível (relay desligado)', noviewer: 'relay ligado, espectador não configurado', ready: 'pronto' }[state];
    btn.setAttribute('aria-disabled', state === 'ready' ? 'false' : 'true'); btn.style.opacity = state === 'ready' ? '' : '0.6';
  }
  const close = () => { dlg?.remove(); dlg = null; };
  function panel(html, actions = []) {
    if (!dlg) { dlg = document.createElement('div'); dlg.className = 'mb-dialog'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true'); dlg.setAttribute('aria-label', 'Partida 3D no Unreal'); dlg.style.cssText = 'position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55)'; document.body.appendChild(dlg); }
    dlg.innerHTML = `<div class="panel" style="max-width:520px;margin:12px;padding:16px;border-radius:10px;background:var(--panel,#16202c);color:var(--text,#e8eef5)"><b>Partida 3D - Unreal</b><p style="margin:.6em 0">${html}</p><div class="call-actions" style="display:flex;gap:8px;flex-wrap:wrap">${actions.map(a => `<button type="button" data-a="${a.id}" class="${a.primary ? 'primary' : ''}">${esc(a.label)}</button>`).join('')}</div></div>`;
    for (const a of actions) dlg.querySelector(`[data-a="${a.id}"]`).onclick = a.run; dlg.querySelector('button')?.focus();
  }
  const showHelp = () => panel(`${state === 'noviewer' ? 'O relay está ligado, mas falta configurar o espectador.' : 'O relay local não está rodando.'}${HELP}`, [{ id: 're', label: 'Verificar de novo', primary: true, run: async () => { await refresh(); state === 'ready' ? close() : showHelp(); } }, { id: 'x', label: 'Fechar', run: close }]);
  const live = (extra = '') => {
    const st = ctl?.status || 'preparing', failed = ['viewer_lost', 'timeout', 'launch_failed', 'error', 'failed'].includes(st), done = ['completed', 'cancelled'].includes(st);
    const acts = [];
    if (failed) { acts.push({ id: 'retry', label: 'Tentar abrir de novo', primary: true, run: async () => { await ctl.retry(); } }, { id: 'fin', label: 'Concluir sem o espectador (gravar resultado)', run: () => ctl.finishWithoutViewer() }); }
    if (!done) acts.push({ id: 'cancel', label: 'Cancelar', run: () => ctl.cancel() }); else acts.push({ id: 'close', label: 'Fechar', primary: true, run: close });
    panel(`${esc(STATUS_PT[st] || st)}${extra ? `<br><small>${esc(extra)}</small>` : ''}`, acts);
  };
  btn.onclick = async () => {
    if (btn.getAttribute('aria-disabled') === 'true' || state !== 'ready') { await refresh(); if (state !== 'ready') return showHelp(); }
    panel('Calculando a partida oficial…<br><small>O gerente simula primeiro; o Unreal só exibe.</small>', [{ id: 'x', label: 'Cancelar', run: () => { disposedBuild = true; close(); } }]); let disposedBuild = false;
    let stream; try { stream = await opts.buildStream(newSessionId(opts.sport), p => { if (dlg && !ctl) dlg.querySelector('p').innerHTML = `Calculando a partida oficial… ${Math.round(p.t)} s simulados<br><small>O gerente simula primeiro; o Unreal só exibe.</small>`; }); } catch (e) { return panel(`Não foi possível preparar a partida: ${esc(e.message)}`, [{ id: 'x', label: 'Fechar', run: close }]); }
    if (disposedBuild || disposed) return;
    ctl = startUnrealMatch({ base: relayBase(), stream, ledger: defaultLedger(), apply: () => opts.apply?.(stream), onStatus: s => { if (!disposed) live(s.code ? `código: ${s.code}` : s.message || ''); } });
    ctl.promise.then(o => { if (o.commit === 'conflict') live('Esta partida do calendário já tinha resultado: nada foi regravado.'); });
    live();
  };
  refresh();
  return () => { disposed = true; try { ctl?.cancel(); } catch { /* já encerrado */ } close(); root.remove(); };
}
export { recordEngineAsync };
