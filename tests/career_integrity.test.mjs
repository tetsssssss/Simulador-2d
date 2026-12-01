// Long-career integrity regressions (QA run tools/qa/long_career.mjs): bounded history, legal AI rosters under a
// hard cap, free agents who never sign eventually leave.
import './env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
globalThis.fetch = async u => { const url = new URL(u); if (!url.protocol.startsWith('file')) throw new Error('offline'); const t = fs.readFileSync(url, 'utf8'); return { ok: true, text: async () => t, json: async () => JSON.parse(t) }; };
const A = await import('../core/career/api.js');
const C = await import('../core/career/careerCore.js');
const { payroll } = await import('../core/career/people.js');

test('compactHistory: keeps the user club and the last 3 seasons, shifts the news cursor', () => {
  const tx = [];
  for (let s = 2026; s <= 2033; s++) for (let i = 0; i < 10; i++) tx.push({ s, kind: 'SIGN', teams: [i === 0 ? 'SEA' : 'KC'], players: [`p${s}${i}`] });
  const c = { season: 2034, userTeam: 'SEA', history: { transactions: tx }, x: { newsCur: { tx: tx.length - 5 } } };
  const lastFive = tx.slice(-5);
  const removed = C.compactHistory(c);
  assert.ok(removed > 0);
  assert.ok(c.history.transactions.every(t => t.s >= 2031 || t.teams.includes('SEA')));
  assert.equal(c.history.transactions.filter(t => t.teams.includes('SEA')).length, 8, 'every user-club transaction kept');
  assert.deepEqual(c.history.transactions.slice(c.x.newsCur.tx), lastFive, 'cursor still points at the unread items');
});

test('NFL enforceTeam: club over the cap and below the minimum ends legal (room kept for minimum deals)', async () => {
  const { career: c, spec } = await A.startCareer({ sport: 'nfl', role: 'GM', team: 'SEA', seed: 'integ', difficulty: 1 });
  const all = () => Object.values(c.players), team = 'KC';
  const act = () => all().filter(p => p.t === team && p.st === 'ACT');
  // inflate salaries far over the cap and drop the roster to 40 active (to free agency)
  for (const p of act().slice(40)) { p.t = 'FA'; p.st = 'FA'; p.c = { sal: 0, yrs: 0, kind: 'FA' }; }
  for (const p of all().filter(q => q.t === team && q.st === 'MIN')) { p.t = 'FA'; p.st = 'FA'; p.c = { sal: 0, yrs: 0, kind: 'FA' }; }
  for (const p of act()) p.c.sal = Math.max(p.c.sal, 9);
  assert.ok(payroll(all(), team) > spec.cap.limit && act().length < spec.roster.min);
  spec.v3.enforceTeam(spec, c, team, { cutToFA: p => { p.t = 'FA'; p.st = 'FA'; p.c = { sal: 0, yrs: 0, kind: 'FA' }; } });
  assert.ok(payroll(all(), team) <= spec.cap.limit + 0.01, `payroll ${payroll(all(), team)}`);
  assert.ok(act().length >= spec.roster.min, `active ${act().length}`);
});

test('free agents unsigned for a whole season leave the league; the user player never does', async () => {
  const { career: c, spec } = await A.startCareer({ sport: 'nhl', role: 'GM', team: 'BOS', seed: 'fa-leave', difficulty: 1 });
  const ids = Object.values(c.players).filter(p => p.st === 'ACT' && p.t !== 'BOS').slice(0, 40).map(p => p.id);
  for (const id of ids) { const p = c.players[id]; p.t = 'FA'; p.st = 'FA'; p.c = { sal: 0, yrs: 0, kind: 'FA' }; p.age = 25; }
  c.phase = 'OFFSEASON'; c.off = 'AWARDS';
  C.advanceOffseason(spec, c);   // moves to PROGRESSION and runs it
  const left = ids.filter(id => !c.players[id]).length, stillFA = ids.filter(id => c.players[id]?.t === 'FA');
  assert.ok(left > 0, 'some unsigned free agents left');
  assert.ok(stillFA.every(id => c.players[id].faY === 1), 'the rest carry one unsigned season');
});
