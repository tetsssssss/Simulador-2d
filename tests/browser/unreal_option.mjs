// Opção "Partida 3D - Unreal" nas telas reais de MLB, NHL e NFL, no Chromium.   node tests/browser/unreal_option.mjs
// Os arquivos do projeto são servidos por page.route (sem abrir porta HTTP). O relay roda em loopback (127.0.0.1) e o espectador é o MOCK de teste — NÃO o Unreal.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startRelay } from '../../tools/matchbridge/relay.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), ORIGIN = 'http://localhost:8765';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.csv': 'text/csv', '.webmanifest': 'application/manifest+json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
let pass = 0, fail = 0; const check = (n, ok, x = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}${x ? ' — ' + x : ''}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MOCK = fileURLToPath(new URL('../../tools/matchbridge/mock_viewer.mjs', import.meta.url));

// Documento servido por page.route é tratado pelo Chrome como "público" e a página não pode falar com o loopback sem a permissão de Local Network Access (um PWA hospedado terá o mesmo pedido de permissão).
// Só neste harness desligamos essa checagem; numa página servida de http://localhost ela não se aplica.
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessForWorkers,BlockInsecurePrivateNetworkRequests,PrivateNetworkAccessRespectPreflightResults'] });
async function newPage(relayPort) {
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 } });
  await ctx.addInitScript(port => { try { localStorage.setItem('asu_3d_quality', 'low'); localStorage.setItem('asu_visual_mode', 'sheet'); localStorage.setItem('asu_unreal_relay', `http://127.0.0.1:${port}`); } catch { /* ignore */ } }, relayPort);
  await ctx.route(`${ORIGIN}/**`, async route => {
    const u = new URL(route.request().url()); let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(ROOT, p)); if (!file.startsWith(ROOT)) return route.fulfill({ status: 403, body: '' });
    try { route.fulfill({ status: 200, body: await readFile(file), contentType: MIME[extname(file)] || 'application/octet-stream' }); } catch { route.fulfill({ status: 404, body: '' }); }
  });
  await ctx.route(/^https?:\/\/(?!localhost:8765|127\.0\.0\.1)/, r => r.abort());   // sem rede externa: elencos caem no demo/snapshot local
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::|CORS|blocked/.test(m.text())) errs.push(m.text()); });
  return { ctx, page, errs };
}
const innerFrame = page => page.frames().find(f => /\/(nfl|nhl|mlb)\/index\.html/.test(f.url()));
async function openSport(page, hash, route) {
  await page.goto(`${ORIGIN}/#${hash}`); await sleep(2500);
  const f = innerFrame(page) || page.frames().find(x => x !== page.mainFrame()); if (route) await f.evaluate(r => { location.hash = r; }, route).catch(() => {}); await sleep(2500); return innerFrame(page) || f;
}

for (const sport of ['mlb', 'nhl']) {
  const route = sport === 'mlb' ? '#diamond' : '#rink', stateKey = sport === 'mlb' ? '__mlbMatch' : '__nhlMatch';
  // --- A) relay desligado: botão existe e explica; o jogo 2D/PlayCanvas segue funcionando ---
  { const { ctx, page, errs } = await newPage(1);
    const f = await openSport(page, sport, route);
    await f.waitForSelector('#mbUnreal', { timeout: 15000 }).catch(() => {});
    check(`${sport}: botão "Partida 3D - Unreal" aparece na tela da partida`, !!(await f.$('#mbUnreal')));
    await sleep(2200);
    check(`${sport}: sem relay o chip diz indisponível`, /indispon/.test(await f.textContent('#mbChip').catch(() => '')));
    await f.click('#mbUnreal', { force: true }); await sleep(600);   // aria-disabled: o usuário ainda pode clicar para ler as instruções
    check(`${sport}: clicar sem relay abre instruções (não quebra)`, /relay local não está rodando/.test(await f.evaluate(() => document.querySelector('.mb-dialog')?.textContent || '')));
    await f.evaluate(() => document.querySelector('.mb-dialog [data-a="x"]')?.click());
    const t0 = await f.evaluate(k => window[k]?.state?.t || 0, stateKey); await sleep(2500); const t1 = await f.evaluate(k => window[k]?.state?.t || 0, stateKey);
    check(`${sport}: a partida original continua avançando sem o Unreal`, t1 > t0, `${t0.toFixed?.(1)} → ${t1.toFixed?.(1)}`);
    check(`${sport}: sem erros de JS`, errs.length === 0, errs.slice(0, 2).join(' | '));
    await ctx.close(); }
  // --- B) relay + espectador de teste: lança, mostra status, conclui e grava uma vez ---
  { const r = await startRelay({ allowedOrigins: [ORIGIN], viewerCommand: [process.execPath, MOCK], timeScale: 1e5, launchTimeoutMs: 15000 });
    const { ctx, page, errs } = await newPage(r.port);
    const f = await openSport(page, sport, route);
    await f.waitForSelector('#mbUnreal', { timeout: 15000 }).catch(() => {}); await sleep(2500);
    { const chip = await f.textContent('#mbChip').catch(() => ''); const probe = await f.evaluate(async () => { try { const r = await fetch(JSON.parse(JSON.stringify(localStorage.getItem('asu_unreal_relay'))) + '/status'); return await r.text(); } catch (e) { return 'ERR ' + e.message; } }); check(`${sport}: com relay e espectador configurados o chip diz pronto`, /pronto/.test(chip), `chip=${chip} probe=${probe.slice(0, 100)}`); }
    await f.click('#mbUnreal');
    let text = ''; for (let i = 0; i < 80; i++) { await sleep(500); text = await f.evaluate(() => document.querySelector('.mb-dialog')?.textContent || ''); if (/concluída/.test(text)) break; }
    check(`${sport}: partida enviada, espectador conectado e concluída pelo painel`, /Partida concluída e resultado gravado/.test(text), text.slice(0, 120));
    const ledger = await f.evaluate(() => JSON.parse(localStorage.getItem('asu_matchbridge_ledger_v1') || 'null'));
    const recs = ledger ? Object.values(ledger.bySession) : [];
    check(`${sport}: exatamente um resultado gravado no ledger, esporte e placar coerentes`, recs.length === 1 && recs[0].sport === sport && Number.isInteger(recs[0].result?.score?.home), JSON.stringify(recs[0]?.result?.score));
    await f.evaluate(() => document.querySelector('.mb-dialog [data-a="close"]')?.click());
    check(`${sport}: sem erros de JS no fluxo Unreal`, errs.length === 0, errs.slice(0, 2).join(' | '));
    await ctx.close(); await r.close(); }
}

// --- NFL: Spectator (CPU x CPU) ---
{ const r = await startRelay({ allowedOrigins: [ORIGIN], viewerCommand: [process.execPath, MOCK], timeScale: 1e5, launchTimeoutMs: 15000 });
  const { ctx, page, errs } = await newPage(r.port);
  const f = await openSport(page, 'nfl', '#play');
  await f.waitForSelector('[data-mode="SPECTATOR"]', { timeout: 20000 }).catch(() => {});
  check('nfl: na configuração, só Spectator mostra a opção Unreal (Quick não)', !(await f.$('#mbUnreal')));
  await f.click('[data-mode="SPECTATOR"]'); await f.waitForSelector('#mbUnreal', { timeout: 10000 }).catch(() => {}); await sleep(2500);
  check('nfl: modo Spectator mostra "Partida 3D - Unreal" e o chip pronto', !!(await f.$('#mbUnreal')) && /pronto/.test(await f.textContent('#mbChip').catch(() => '')));
  await f.click('#mbUnreal');
  let text = ''; for (let i = 0; i < 90; i++) { await sleep(500); text = await f.evaluate(() => document.querySelector('.mb-dialog')?.textContent || ''); if (/concluída/.test(text)) break; }
  check('nfl: partida oficial (com chutes e 4ª descida) enviada, assistida pelo mock e concluída', /Partida concluída e resultado gravado/.test(text), text.slice(0, 120));
  const ledger = await f.evaluate(() => JSON.parse(localStorage.getItem('asu_matchbridge_ledger_v1') || 'null')), recs = ledger ? Object.values(ledger.bySession) : [];
  check('nfl: um resultado no ledger com placar', recs.length === 1 && recs[0].sport === 'nfl' && Number.isInteger(recs[0].result?.score?.home), JSON.stringify(recs[0]?.result?.score));
  await f.evaluate(() => document.querySelector('.mb-dialog [data-a="close"]')?.click());
  await f.click('[data-start="SPECTATOR"]'); await sleep(2500);
  check('nfl: o modo Spectator original ainda inicia a partida 2D normalmente', !!(await f.$('#fieldCanvas, canvas')));
  check('nfl: sem erros de JS', errs.length === 0, errs.slice(0, 2).join(' | '));
  await ctx.close(); await r.close(); }

// --- Flag: asu_unreal=0 esconde a opção por completo ---
{ const { ctx, page } = await newPage(1); await ctx.addInitScript(() => localStorage.setItem('asu_unreal', '0'));
  const f = await openSport(page, 'mlb', '#diamond'); await sleep(2500); check('flag asu_unreal=0 remove a opção Unreal', !(await f.$('#mbUnreal'))); await ctx.close(); }

await b.close(); console.log(`\n${pass} ok, ${fail} falhas`); process.exit(fail ? 1 : 0);
