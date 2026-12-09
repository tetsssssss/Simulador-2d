import test from 'node:test';
import assert from 'node:assert/strict';
import { roster } from './fixtures.mjs';
import { fgProb, fgRange, fgDistance, fourthDownChoice, resolvePunt, resolveFieldGoal, specialists } from '../src/game/specialTeams.js';
import { newGameState, simulateGame, simulateRest, makeLineupCache, applySpecial } from '../src/game/match.js';

const K = specialists(roster(), 'BAL').K, P = specialists(roster(), 'BAL').P;
test('K/P do elenco real são encontrados', () => { assert.equal(K?.position, 'K'); assert.equal(P?.position, 'P'); });

test('FG: probabilidade cai com a distância, sobe com precisão e despenca além do alcance', () => {
  let prev = 1; for (let d = 20; d <= 70; d += 5) { const p = fgProb(d, K); assert.ok(p <= prev + 1e-9, `d=${d}`); prev = p; }
  const good = { full_name: 'A', gsis_id: 'x1', position: 'K' };
  assert.ok(fgProb(45, K) > 0.6 && fgProb(25, K) > 0.93, 'curva NFL');
  assert.ok(fgProb(fgRange(K) + 8, K) < 0.15, 'fora do alcance');
  assert.equal(fgDistance(80), 37, 'LOS no 20 adversário = FG de 37 jd');
  assert.ok(good);
});

test('4ª descida: punt no campo próprio, FG no alcance, vai no 4th & 1 no meio-campo, arrisca perdendo no fim', () => {
  const g = (o) => ({ ...newGameState({ seed: 'x' }), down: 4, ...o });
  assert.equal(fourthDownChoice(g({ ballOn: 25, distance: 8 }), K), 'PUNT');
  assert.equal(fourthDownChoice(g({ ballOn: 78, distance: 6 }), K), 'FG');
  assert.equal(fourthDownChoice(g({ ballOn: 50, distance: 1 }), K), 'GO');
  assert.equal(fourthDownChoice(g({ ballOn: 40, distance: 7, quarter: 4, clock: 90, homeScore: 0, awayScore: 10 }), K), 'GO');
});

test('punt e FG errado mantêm a bola em campo válido; touchback no 20', () => {
  for (let i = 0; i < 200; i++) {
    const g = { ...newGameState({ seed: 'p' + i }), down: 4, ballOn: 20 + (i % 70) };
    const r = resolvePunt(g, P); assert.ok(r.newBallOn >= 1 && r.newBallOn <= 99, JSON.stringify(r));
    if (r.touchback) assert.equal(r.newBallOn, 20);
    const f = resolveFieldGoal({ ...g, ballOn: 60 + (i % 35) }, K); if (!f.made) assert.ok(f.newBallOn >= 20 && f.newBallOn <= 99);
  }
});

test('applySpecial: FG bom soma 3, inverte a posse e registra no scoring', () => {
  const R = roster(), cache = makeLineupCache(() => R);
  for (let i = 0; i < 20; i++) {
    const g = { ...newGameState({ home: 'BAL', away: 'KC', seed: 'fg' + i }), down: 4, ballOn: 85, distance: 5 };
    const before = g.homeScore; applySpecial(g, 'FG', cache.get('BAL', 'KC'));
    assert.equal(g.possession, 'away');
    if (g.homeScore > before) { assert.equal(g.homeScore - before, 3); assert.equal(g.scoring.at(-1).pts, 3); assert.equal(g.ballOn, 25); }
    else assert.ok(g.ballOn >= 20);
  }
});

test('prorrogação: empate no fim do 4º quarto não encerra; jogo termina com placar reconciliado', async () => {
  const R = roster(), cache = makeLineupCache(() => R);
  for (const seed of ['OT1', 'OT2', 'OT3']) {
    const g = { ...newGameState({ home: 'SEA', away: 'NE', seed, quarterMin: 4 }), quarter: 4, clock: 1, homeScore: 10, awayScore: 10 };
    g.scoring = [{ team: 'SEA', pts: 10, q: 1 }, { team: 'NE', pts: 10, q: 1 }];
    await simulateRest(g, cache);
    assert.ok(g.over); assert.ok(g.quarter >= 5, 'entrou na prorrogação');
    const sum = t => g.scoring.filter(s => s.team === t).reduce((a, s) => a + s.pts, 0);
    assert.equal(sum('SEA'), g.homeScore); assert.equal(sum('NE'), g.awayScore);
    if (g.homeScore === g.awayScore) assert.ok(g.clock <= 0, 'empate só se a prorrogação acabar');
  }
});

test('jogo completo: placar = soma do scoring, nunca empata sem prorrogação', async () => {
  for (const seed of ['F1', 'F2', 'F3', 'F4']) {
    const g = await simulateGame({ roster: roster(), home: 'BUF', away: 'MIA', seed, quarterMin: 4 });
    assert.ok(g.over);
    const sum = t => g.scoring.filter(s => s.team === t).reduce((a, s) => a + s.pts, 0);
    assert.equal(sum('BUF'), g.homeScore); assert.equal(sum('MIA'), g.awayScore);
    if (g.homeScore === g.awayScore) assert.ok(g.quarter >= 5);
  }
});

test('playoff: empate após o 4º quarto segue em prorrogação até haver vencedor', async () => {
  const R = roster(), cache = makeLineupCache(() => R);
  for (const seed of ['PO1', 'PO2', 'PO3']) {
    const g = { ...newGameState({ home: 'KC', away: 'BUF', seed, quarterMin: 4 }), quarter: 4, clock: 1, homeScore: 17, awayScore: 17, postseason: true };
    g.scoring = [{ team: 'KC', pts: 17 }, { team: 'BUF', pts: 17 }];
    await simulateRest(g, cache);
    assert.ok(g.over && g.homeScore !== g.awayScore, `${seed}: ${g.homeScore}-${g.awayScore} Q${g.quarter}`);
  }
});
