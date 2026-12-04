// Long-career drift check (spec §66): GM career advanced N seasons (auto), per-season league metrics.
// Usage: node tools/qa/long_career.mjs <nfl|nhl|mlb> [seasons=10]
import '../../tests/env.mjs';
import fs from 'node:fs';
globalThis.fetch = async u => { const url = new URL(u); if (!url.protocol.startsWith('file')) throw new Error('offline'); const t = fs.readFileSync(url, 'utf8'); return { ok: true, text: async () => t, json: async () => JSON.parse(t) }; };
const A = await import('../../core/career/api.js');
const [SPORT = 'nfl', NS = 10] = process.argv.slice(2);
const TEAM = { nfl: 'SEA', nhl: 'BOS', mlb: 'NYY' }[SPORT];
const { career: c, spec } = await A.startCareer({ sport: SPORT, role: 'GM', team: TEAM, seed: `long-${SPORT}`, difficulty: 1 });
const t0 = Date.now(), rows = [], issues = [];
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const snapshot = () => {
  const act = Object.values(c.players).filter(p => c.teams.some(t => t.abbr === p.t));
  const ovr = act.map(p => p.ovr).sort((a, b) => b - a), sal = act.filter(p => p.c).map(p => p.c.sal);
  const perTeam = c.teams.map(t => act.filter(p => p.t === t.abbr).length);
  const bad = Object.values(c.players).filter(p => !Number.isFinite(p.ovr) || !Number.isFinite(p.age) || (p.c && !Number.isFinite(p.c.sal))).length;
  if (bad) issues.push(`S${c.season}: ${bad} jogadores com valores não finitos`);
  const ids = Object.keys(c.players); if (new Set(ids).size !== ids.length) issues.push(`S${c.season}: IDs duplicados`);
  const last = c.history.seasons.at(-1);
  const fa = Object.values(c.players).filter(p => p.t === 'FA').length, mn = act.filter(p => p.st === 'MIN').length;
  return { season: c.season, players: act.length, minors: mn, fa, rosterMin: Math.min(...perTeam), rosterMax: Math.max(...perTeam), ovrMean: +mean(ovr).toFixed(1), top50: +mean(ovr.slice(0, 50)).toFixed(1),
    age: +mean(act.map(p => p.age)).toFixed(1), salMean: Math.round(mean(sal)), champ: last?.champion || last?.champ || '—', saveKB: Math.round(JSON.stringify(c).length / 1024) };
};
rows.push(snapshot());
// Snapshot when each regular season starts (rosters are judged on game days, after FA / camp / cut-down).
const end = c.season + Number(NS); let calls = 0, ph = c.phase;
while (c.season < end && calls++ < 900 * NS) {
  await A.advance(spec, c, 'NEXT_WEEK', { auto: true });
  if (c.phase === 'REGULAR' && ph !== 'REGULAR') { rows.push(snapshot()); const short = c.teams.filter(t => t.abbr !== c.userTeam && Object.values(c.players).filter(p => p.t === t.abbr && p.st === 'ACT').length < spec.roster.min).length; rows.at(-1).aiShort = short; }
  ph = c.phase;
}
if (c.season < end) issues.push(`parou na temporada ${c.season} após ${calls} chamadas`);
console.table(rows);
const champs = {}; for (const r of c.history.seasons) { const k = r.champion || r.champ; if (k) champs[k] = (champs[k] || 0) + 1; }
console.log(JSON.stringify({ sport: SPORT, seasons: NS, s: Math.round((Date.now() - t0) / 1000), champions: champs, histKeys: Object.keys(c.history.seasons.at(-1) || {}) }));
console.log(issues.length ? `PROBLEMAS:\n${issues.join('\n')}` : 'OK: sem valores inválidos, IDs únicos');
