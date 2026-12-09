// QA match matrix (P0): N full games per league with rotating teams/seeds; checks invariants.
// Usage: node tools/qa/matrix.mjs [nhl|mlb] [N=30]
import '../../tests/env.mjs';
import { readJSON } from '../../tests/env.mjs';
const [league = 'nhl', N = 30] = process.argv.slice(2);
const fails = []; const fail = (seed, m) => fails.push(`${seed}: ${m}`);
const t0 = Date.now(); const agg = { goals: 0, sog: 0, runs: 0, ot: 0, so: 0, xi: 0, len: 0 };

if (league === 'nhl') {
  const { fromSnapshot } = await import('../../nhl/src/nhlData.js');
  const { buildLineup } = await import('../../nhl/src/game/lineup.js');
  const { createHockeyEngine } = await import('../../nhl/src/sim/hockeyEngine.js');
  const snap = readJSON('nhl/data/roster_snapshot.json');
  const abbrs = [...new Set(snap.players.map(p => p.team))].sort();
  const team = a => ({ abbr: a, name: a, color: '#000', color2: '#fff', lineup: buildLineup(snap.players.filter(p => p.team === a).map(fromSnapshot)) });
  for (let i = 0; i < N; i++) {
    const h = abbrs[i % abbrs.length], a = abbrs[(i * 7 + 3) % abbrs.length]; if (h === a) continue;
    const seed = `qa${i}`; const e = createHockeyEngine({ home: team(h), away: team(a), seed });
    let guard = 0, maxOn = { home: 0, away: 0 };
    while (!e.state.over && guard++ < 2000) {
      e.simulate(60, { maxEvents: 1e9 });
      for (const s of ['home', 'away']) { const n = e.state.players.filter(p => p.team === s && p.onIce !== false).length; maxOn[s] = Math.max(maxOn[s], n); }
    }
    const S = e.state;
    if (!S.over) { fail(seed, 'não terminou'); continue; }
    if (S.score.home === S.score.away) fail(seed, `empate final ${S.score.home}-${S.score.away}`);
    const g = { home: 0, away: 0 }; for (const ev of S.events) if (ev.type === 'GOAL') g[ev.team]++;
    const soW = S.shootout ? 1 : 0;
    for (const s of ['home', 'away']) if (g[s] + (S.shootout && S.score[s] > S.score[s === 'home' ? 'away' : 'home'] ? soW : 0) !== S.score[s]) fail(seed, `placar ${s} ${S.score[s]} ≠ GOAL events ${g[s]} (SO=${!!S.shootout})`);
    if (!S.players.every(p => Number.isFinite(p.x + p.y)) || !Number.isFinite(S.puck.x + S.puck.y)) fail(seed, 'NaN');
    if (maxOn.home > 6 || maxOn.away > 6) fail(seed, `jogadores no gelo > 6: ${JSON.stringify(maxOn)}`);
    agg.goals += S.score.home + S.score.away; agg.sog += S.shots.home + S.shots.away; if (S.period > 3) agg.ot++; if (S.shootout) agg.so++; agg.len += S.events.length;
  }
} else {
  const { teamBy, D } = await import('../../mlb/src/mlbData.js');
  const { buildLineup, demoRoster } = await import('../../mlb/src/game/lineup.js');
  const { createBaseballEngine } = await import('../../mlb/src/sim/baseballEngine.js');
  const abbrs = D.teams.map(t => t.abbr).filter(Boolean).sort();
  const side = (abbr, s) => { const t = teamBy(abbr); const L = buildLineup(demoRoster(t), ''); const fix = r => r && ({ ...r, id: `${s}-${r.pid}`, team: s }); return { abbr, name: t.name, color: '#000', color2: '#fff', lineup: { ...L, order: L.order.map(fix), field: Object.fromEntries(Object.entries(L.field).map(([k, v]) => [k, fix(v)])), sp: fix(L.sp), bullpen: L.bullpen.map(fix) } }; };
  for (let i = 0; i < N; i++) {
    const h = abbrs[i % abbrs.length], a = abbrs[(i * 7 + 3) % abbrs.length]; if (h === a) continue;
    const seed = `qa${i}`; const e = createBaseballEngine({ home: side(h, 'home'), away: side(a, 'away'), seed });
    let guard = 0; while (!e.state.over && guard++ < 800) e.simulate(60, { maxEvents: 1e9 });
    const S = e.state;
    if (!S.over) { fail(seed, 'não terminou'); continue; }
    if (S.score.home === S.score.away) fail(seed, 'empate final');
    for (const s of ['home', 'away']) { const sum = S.linescore[s].reduce((x, v) => x + (v || 0), 0); if (sum !== S.score[s]) fail(seed, `linescore ${s} ${sum} ≠ placar ${S.score[s]}`); }
    if (S.inning < 9) fail(seed, `terminou no inning ${S.inning}`);
    const lsH = S.linescore.home, lsA = S.linescore.away;
    if (S.score.home > S.score.away && lsH.length === lsA.length) { // home batted in the last inning: walk-off margin must be legal (≤ runs needed + HR)
      const before = S.score.home - (lsH[lsH.length - 1] || 0);
      if (before > S.score.away) fail(seed, `mandante já vencia e bateu a parte baixa do ${lsH.length}º`);
    }
    if (S.score.away > S.score.home && lsH.length < lsA.length) fail(seed, 'visitante venceu sem o mandante bater a parte baixa');
    agg.runs += S.score.home + S.score.away; if (S.inning > 9) agg.xi++; agg.len += S.events.length;
  }
}
console.log(JSON.stringify({ league, N: +N, ms: Date.now() - t0, ...Object.fromEntries(Object.entries(agg).map(([k, v]) => [k, +(v / N).toFixed(2)])) }));
console.log(fails.length ? `FALHAS (${fails.length}):\n` + fails.slice(0, 40).join('\n') : 'OK: nenhuma violação');
