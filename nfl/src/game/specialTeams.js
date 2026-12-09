// Special teams + fourth-down decisions at the GAME level (no play physics): punt, field goal, extra point.
// Outcomes are seeded and driven by the kicker/punter's real ratings (kickPower, kickAccuracy, punting, composure),
// which before this module had no effect on any game. Field-position rules follow the NFL rulebook:
// FG distance = line of scrimmage + 10 (end zone) + 7 (hold); missed FG → defense takes over at the spot of the kick
// (or its 20 if the spot is inside the 20); punt into the end zone → touchback at the 20.
import { makeRatings } from '../ratings.js';
import { createRng, hashSeed } from '../core/rng.js';

const best = (pool, key) => pool.reduce((b, p) => { const v = makeRatings(p)[key] || 0; return v > b.v ? { p, v } : b; }, { p: null, v: -1 }).p;
// Kicker / punter of a team (best by the relevant rating; null when the roster has none).
export function specialists(roster, team) {
  const pool = roster.filter(p => p.team === team);
  return { K: best(pool.filter(p => p.position === 'K'), 'kickAccuracy'), P: best(pool.filter(p => p.position === 'P'), 'punting') };
}
const n01 = (p, key, dflt = 120) => ((p ? makeRatings(p)[key] : dflt) || dflt) / 200;

export const fgDistance = ballOn => 100 - ballOn + 17;
// Max realistic range from leg strength: ~52 yd (weak) .. ~64 yd (elite).
export const fgRange = K => Math.round(40 + 26 * n01(K, 'kickPower'));
// Make probability: NFL 2021–24 league curve by distance, shifted in logit space by accuracy (+ composure),
// and falling off quickly past the kicker's range.
const BASE = [[20, 0.99], [30, 0.97], [40, 0.89], [45, 0.83], [50, 0.75], [55, 0.66], [60, 0.5], [66, 0.25]];
export function fgProb(dist, K, pressure = 0) {
  let b = BASE[BASE.length - 1][1];
  for (let i = 0; i < BASE.length - 1; i++) if (dist <= BASE[i + 1][0]) { const [d0, p0] = BASE[i], [d1, p1] = BASE[i + 1]; b = dist <= d0 ? p0 : p0 + (p1 - p0) * (dist - d0) / (d1 - d0); break; }
  const acc = n01(K, 'kickAccuracy'), comp = n01(K, 'composure');
  let lg = Math.log(b / (1 - b)) + 3.2 * (acc - 0.78) + 1.2 * pressure * (comp - 0.6);
  const over = dist - fgRange(K); if (over > 0) lg -= 0.55 * over;
  return Math.min(0.995, Math.max(0.01, 1 / (1 + Math.exp(-lg))));
}
export const xpProb = K => fgProb(33, K);

// CPU 4th-down decision: 'GO' | 'PUNT' | 'FG'. Simplified version of modern NFL decision charts + game situation.
export function fourthDownChoice(g, K) {
  const d = g.distance, b = g.ballOn, dist = fgDistance(b), p = fgProb(dist, K);
  const late = g.quarter >= 4 && g.clock <= 300 || g.quarter >= 5;
  const off = g.possession === 'home' ? g.homeScore - g.awayScore : g.awayScore - g.homeScore;
  if (late && off < 0) { if (-off <= 3 && p >= 0.4) return 'FG'; return 'GO'; }          // must score: FG only if it ties/wins
  if (late && off > 0 && b < 60) return 'PUNT';                                          // protect the lead
  if (d <= 1 && b >= 45) return 'GO';
  if (d <= 2 && b >= 55 && b < 70) return 'GO';
  if (p >= 0.55 && dist <= fgRange(K)) return 'FG';
  if (b < 50) return 'PUNT';
  return d <= 3 ? 'GO' : 'PUNT';
}

// Resolve a kick. Returns { kind, made?, dist?, gross?, net?, touchback?, newBallOn (for the receiving team), text }.
export function resolveFieldGoal(g, K) {
  const rng = createRng(hashSeed(`${g.seed}-${g.playNo + 1}-fg`));
  const dist = fgDistance(g.ballOn), pressure = (g.quarter >= 4 && g.clock <= 120) || g.quarter >= 5 ? 1 : 0;
  const made = rng.chance(fgProb(dist, K, pressure));
  const spot = g.ballOn - 7;                                    // spot of the kick (own-goal yards)
  return { kind: 'FG', made, dist, newBallOn: made ? 25 : Math.max(20, 100 - spot), text: `FG ${dist} jd ${made ? 'BOM' : 'ERROU'}${K ? ` — ${K.full_name}` : ''}` };
}
export function resolvePunt(g, P) {
  const rng = createRng(hashSeed(`${g.seed}-${g.playNo + 1}-punt`));
  const pw = n01(P, 'punting'), kp = n01(P, 'kickPower');
  const room = 100 - g.ballOn;
  let gross = Math.round(Math.max(28, Math.min(70, 33 + 12 * pw + 8 * kp + rng.normal(0, 5.5))));
  if (room < 45) gross = Math.round(Math.min(gross, room - 6 + rng.normal(0, 4)));   // short field: pooch / coffin-corner aim
  if (gross >= room) return { kind: 'PUNT', gross: room, net: room - 20, touchback: true, newBallOn: 20, text: `Punt ${room} jd — touchback${P ? ` (${P.full_name})` : ''}` };
  const land = g.ballOn + gross;                                  // own-goal yards where it lands
  const fair = land >= 88 || rng.chance(0.3);                     // inside the 12: fair catch / downed
  const ret = fair ? 0 : Math.max(-2, Math.round(rng.normal(9, 6)));
  const net = gross - ret, newBallOn = Math.max(1, Math.min(99, 100 - (g.ballOn + net)));
  return { kind: 'PUNT', gross, net, touchback: false, newBallOn, text: `Punt ${gross} jd${fair ? ' (fair catch)' : `, retorno ${ret}`}${P ? ` — ${P.full_name}` : ''}` };
}
export function resolveExtraPoint(g, K) {
  const rng = createRng(hashSeed(`${g.seed}-${g.playNo}-xp`));
  return rng.chance(xpProb(K));
}
