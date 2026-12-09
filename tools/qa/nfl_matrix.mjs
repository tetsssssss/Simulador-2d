// NFL full-game matrix: N games (real engine, every snap simulated) with invariant checks.
// Usage (from nfl/): node ../tools/qa/nfl_matrix.mjs [N=10] [quarterMin=15]
import { roster } from '../../nfl/tests/fixtures.mjs';
import { simulateGame } from '../../nfl/src/game/match.js';
import { readFileSync } from 'node:fs';
const [N = 10, QM = 15] = process.argv.slice(2).map(Number);
const R = roster(), teams = JSON.parse(readFileSync(new URL('../../nfl/data/teams.json', import.meta.url))).map(t => t.abbr);
const fails = [], agg = { pts: 0, ties: 0, ot: 0, fga: 0, fgm: 0, punts: 0, xpa: 0, xpm: 0, plays: 0, td: 0, tod: 0 };
const t0 = Date.now();
for (let i = 0; i < N; i++) {
  const home = teams[i % teams.length], away = teams[(i * 7 + 5) % teams.length]; const seed = `QA${i}`;
  const g = await simulateGame({ roster: R, home, away, seed, quarterMin: QM });
  const f = m => fails.push(`${seed} ${away}@${home}: ${m}`);
  if (!g.over) f(`não terminou (Q${g.quarter} ${g.clock}s, ${g.playNo} jogadas)`);
  const sp = { [home]: 0, [away]: 0 }; for (const s of g.scoring) sp[s.team] += s.pts ?? 0;
  if (sp[home] !== g.homeScore || sp[away] !== g.awayScore) f(`placar ${g.awayScore}-${g.homeScore} ≠ soma do scoring ${sp[away]}-${sp[home]}`);
  if (g.ballOn < 1 || g.ballOn > 99 || g.down < 1 || g.down > 4) f(`estado inválido ballOn=${g.ballOn} down=${g.down}`);
  if (g.homeScore === g.awayScore) { agg.ties++; if (g.quarter < 5) f('empate sem prorrogação'); }
  if (g.quarter >= 5) agg.ot++;
  for (const k of Object.values(g.box.kick || {})) { agg.fga += k.fga; agg.fgm += k.fgm; agg.punts += k.punts; agg.xpa += k.xpa; agg.xpm += k.xpm; }
  agg.pts += g.homeScore + g.awayScore; agg.plays += g.playNo; agg.td += g.scoring.filter(s => /^TD/.test(s.text)).length;
  agg.tod += g.log.filter(l => /Turnover on downs/.test(l.text)).length;
}
const pg = k => +(agg[k] / N).toFixed(2);
console.log(JSON.stringify({ N, QM, s: Math.round((Date.now() - t0) / 1000), ptsPerGame: pg('pts'), playsPerGame: pg('plays'), tdPerGame: pg('td'), fgaPerGame: pg('fga'), fgPct: +(agg.fgm / Math.max(1, agg.fga)).toFixed(3), xpPct: +(agg.xpm / Math.max(1, agg.xpa)).toFixed(3), puntsPerGame: pg('punts'), turnoverOnDownsPerGame: pg('tod'), otRate: pg('ot'), tieRate: pg('ties') }));
console.log(fails.length ? `FALHAS (${fails.length}):\n${fails.join('\n')}` : 'OK: nenhuma violação');
