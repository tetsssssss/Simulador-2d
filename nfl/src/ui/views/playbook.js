// Playbook: diagrams generated from the engine's real concepts (PLAYBOOK / DEF_CALLS). Read-only.
import { conceptSvg, defenseSvg, PB_LISTS } from '../playbookSvg.js';
import { PLAYBOOK, DEF_CALLS } from '../../sim/formation.js';
import { conceptLabel } from '../../game/match.js';
const pretty = k => k.replace(/_/g, ' ').toLowerCase().replace(/(^| )\w/g, m => m.toUpperCase());
export function playbookView(ctx) {
  const { content, esc } = ctx;
  const card = (title, sub, svg) => `<div class="pb-card"><div class="pb-h">${esc(title)}</div>${svg}<div class="pb-s">${sub}</div></div>`;
  const pass = k => card(pretty(k), Object.entries(PLAYBOOK.pass[k]).filter(([s]) => s !== 'reads').map(([s, r]) => `${s}: ${pretty(r)}`).join(' · '), conceptSvg('pass', k));
  const deep = k => card(pretty(k), Object.entries(PLAYBOOK.deep[k]).filter(([s]) => s !== 'reads').map(([s, r]) => `${s}: ${pretty(r)}`).join(' · '), conceptSvg('deep', k));
  const run = k => { const c = PLAYBOOK.run[k]; return card(conceptLabel(k), `Esquema ${c.scheme} · lane a ${c.aim} jd${c.pull ? ' · com pull' : ''}`, conceptSvg('run', k)); };
  const def = k => { const c = DEF_CALLS[k]; return card(c.label, `${c.rush.length} no rush · ${Object.keys(c.man).length ? 'homem' : 'zona'}${c.press ? ' · press' : ''}`, defenseSvg(k)); };
  content.innerHTML = `<div class="pb-wrap"><p class="muted">Diagramas gerados dos conceitos reais do motor (rotas, esquemas de corrida e coberturas). Só leitura: nada aqui altera o jogo.
    Ataque sobe no campo; linha vermelha = LOS. Tracejado = rota de check; azul = zonas; vermelho = rushers.</p>
    <h3>Passe curto/médio</h3><div class="pb-grid">${PB_LISTS.pass.map(pass).join('')}</div>
    <h3>Passe profundo</h3><div class="pb-grid">${PB_LISTS.deep.map(deep).join('')}</div>
    <h3>Corrida</h3><div class="pb-grid">${PB_LISTS.run.map(run).join('')}</div>
    <h3>Defesa</h3><div class="pb-grid">${PB_LISTS.def.map(def).join('')}</div></div>`;
}
