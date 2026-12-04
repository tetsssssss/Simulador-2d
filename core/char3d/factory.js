// Sport American Character Factory — deterministic visual identity for every athlete (NFL / NHL / MLB).
// Pure data, no rendering: the 3D renderers (core/render3d/athletes.js → setLook) and the 3D Character Lab consume it.
//
// Inputs come from the existing databases. When a field is missing (NHL/MLB snapshots carry no height/weight; NHL no
// handedness), it is ESTIMATED from the position and the player's seed and flagged in `estimated` — never presented as real.
// The identity depends only on (sport, id) + data + age, so the same player always looks the same across saves, and
// draft / prospect players (new ids) get their own looks. Age drives gradual career changes (hair, beard, build).
// Visual identity NEVER feeds the sports simulation.

// ---------- seeded helpers ----------
export function hash32(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rngOf(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pickW = (r, list) => { const tot = list.reduce((s, [, w]) => s + w, 0); let x = r() * tot; for (const [v, w] of list) { if ((x -= w) <= 0) return v; } return list[list.length - 1][0]; };
const gauss = r => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// ---------- biotypes ----------
// h = typical height (cm), w = typical weight (kg); shape modifiers (multipliers around 1): sh = shoulder width, gi = torso girth,
// ar = arm length, lg = leg length, lgi = leg thickness. Counts: NFL 25, NHL 15, MLB 20.
const B = (key, label, pos, h, w, sh = 1, gi = 1, ar = 1, lg = 1, lgi = 1) => ({ key, label, pos, h, w, sh, gi, ar, lg, lgi });
export const BIOTYPES = {
  nfl: [
    B('qb_pocket', 'QB de pocket alto', ['QB'], 196, 104, 1.02, 1.0, 1.03, 1.0, 1.0), B('qb_mobile', 'QB móvel', ['QB'], 188, 98, 1.0, 0.97, 1.0, 1.01, 1.0), B('qb_compact', 'QB compacto', ['QB'], 183, 97, 1.02, 1.02, 0.98, 0.98, 1.02),
    B('rb_power', 'RB de força', ['RB', 'FB'], 180, 102, 1.04, 1.06, 0.97, 0.96, 1.12), B('rb_scat', 'Scatback', ['RB'], 173, 86, 0.96, 0.95, 0.97, 0.98, 1.05), B('rb_all', 'RB completo', ['RB'], 180, 97, 1.0, 1.0, 1.0, 1.0, 1.08), B('fb', 'Fullback', ['FB', 'RB'], 183, 111, 1.06, 1.1, 0.98, 0.95, 1.12),
    B('wr_x', 'WR alto (X)', ['WR'], 193, 98, 1.0, 0.94, 1.05, 1.05, 0.95), B('wr_slot', 'WR de slot', ['WR'], 178, 84, 0.96, 0.93, 0.99, 1.0, 0.97), B('wr_deep', 'WR velocista', ['WR'], 183, 86, 0.97, 0.92, 1.03, 1.05, 0.95),
    B('te_block', 'TE bloqueador', ['TE'], 196, 118, 1.08, 1.1, 1.02, 1.0, 1.08), B('te_recv', 'TE recebedor', ['TE'], 196, 112, 1.05, 1.03, 1.04, 1.02, 1.04),
    B('ol_tackle', 'Tackle longo', ['T', 'OT', 'OL'], 198, 143, 1.12, 1.25, 1.06, 1.0, 1.18), B('ol_guard', 'Guard largo', ['G', 'OG', 'OL'], 193, 144, 1.14, 1.3, 1.0, 0.96, 1.22), B('ol_center', 'Center compacto', ['C', 'OL'], 191, 138, 1.1, 1.25, 0.99, 0.96, 1.2), B('ol_mauler', 'Mauler pesado', ['OL', 'G', 'T'], 196, 154, 1.15, 1.36, 1.0, 0.96, 1.26),
    B('dl_edge', 'Edge longo', ['DE', 'OLB', 'EDGE', 'DL'], 196, 120, 1.08, 1.08, 1.07, 1.02, 1.06), B('dl_nose', 'Nose tackle', ['NT', 'DT', 'DL'], 188, 150, 1.14, 1.38, 0.98, 0.94, 1.26), B('dl_3tech', '3-technique', ['DT', 'DL'], 191, 136, 1.12, 1.24, 1.02, 0.97, 1.18),
    B('lb_thumper', 'LB pesado', ['MLB', 'ILB', 'LB'], 188, 111, 1.07, 1.08, 1.0, 0.99, 1.1), B('lb_rangy', 'LB rápido', ['OLB', 'LB'], 191, 104, 1.03, 1.0, 1.03, 1.02, 1.04),
    B('cb_long', 'CB longo', ['CB', 'DB'], 188, 88, 0.97, 0.92, 1.05, 1.04, 0.96), B('db_nickel', 'Nickel ágil', ['CB', 'DB', 'S'], 178, 86, 0.96, 0.93, 1.0, 1.0, 0.98), B('s_box', 'Safety de box', ['S', 'SS', 'FS', 'DB'], 185, 97, 1.02, 1.0, 1.01, 1.0, 1.04),
    B('spec', 'Especialista (K/P/LS)', ['K', 'P', 'LS'], 185, 95, 0.98, 0.98, 1.0, 1.01, 1.0),
  ],
  nhl: [
    B('c_play', 'Center playmaker', ['C'], 183, 86, 0.98, 0.96, 1.0, 1.0, 1.02), B('c_two', 'Center two-way', ['C'], 185, 92, 1.0, 1.0, 1.0, 1.0, 1.05), B('c_power', 'Center de força', ['C'], 191, 100, 1.05, 1.06, 1.02, 1.0, 1.08),
    B('w_sniper', 'Ponta sniper', ['L', 'R', 'LW', 'RW'], 183, 86, 0.98, 0.95, 1.0, 1.0, 1.02), B('w_power', 'Power forward', ['L', 'R', 'LW', 'RW'], 191, 100, 1.06, 1.06, 1.02, 0.99, 1.08), B('w_speed', 'Ponta veloz', ['L', 'R', 'LW', 'RW'], 178, 82, 0.96, 0.93, 0.99, 1.01, 1.0),
    B('w_grinder', 'Grinder', ['L', 'R', 'LW', 'RW', 'C'], 185, 95, 1.03, 1.04, 1.0, 0.99, 1.06), B('w_enforcer', 'Enforcer', ['L', 'R', 'LW', 'RW'], 193, 105, 1.08, 1.1, 1.02, 0.98, 1.1),
    B('d_off', 'Defensor ofensivo', ['D'], 183, 88, 0.99, 0.96, 1.01, 1.0, 1.02), B('d_shut', 'Defensor shutdown', ['D'], 191, 98, 1.05, 1.04, 1.03, 1.0, 1.06), B('d_big', 'Defensor grande', ['D'], 196, 104, 1.07, 1.08, 1.05, 1.01, 1.08), B('d_mover', 'Puck mover', ['D'], 185, 90, 1.0, 0.98, 1.01, 1.0, 1.03),
    B('g_tall', 'Goleiro butterfly alto', ['G'], 196, 98, 1.04, 1.0, 1.05, 1.02, 1.02), B('g_hybrid', 'Goleiro híbrido', ['G'], 188, 91, 1.0, 0.98, 1.02, 1.0, 1.0), B('g_athletic', 'Goleiro atlético', ['G'], 183, 86, 0.98, 0.95, 1.0, 1.0, 1.0),
  ],
  mlb: [
    B('sp_power', 'SP alto e potente', ['SP', 'P'], 196, 100, 1.03, 1.0, 1.05, 1.03, 1.02), B('sp_crafty', 'SP técnico', ['SP', 'P'], 185, 88, 0.98, 0.97, 1.0, 1.0, 1.0), B('sp_work', 'SP workhorse', ['SP', 'P'], 191, 104, 1.04, 1.06, 1.02, 1.0, 1.06),
    B('rp_flame', 'Reliever de velocidade', ['RP', 'P'], 191, 98, 1.02, 1.0, 1.04, 1.02, 1.03), B('rp_side', 'Reliever sidearm', ['RP', 'P'], 185, 88, 0.98, 0.96, 1.03, 1.0, 0.99), B('cl_big', 'Closer forte', ['RP', 'CL', 'P'], 193, 108, 1.05, 1.08, 1.03, 1.0, 1.06),
    B('c_stocky', 'Catcher robusto', ['C'], 183, 100, 1.05, 1.1, 0.98, 0.95, 1.12), B('c_athl', 'Catcher atlético', ['C'], 185, 93, 1.02, 1.02, 1.0, 0.98, 1.06),
    B('1b_slug', 'Slugger de 1B', ['1B'], 193, 109, 1.06, 1.1, 1.02, 1.0, 1.08),
    B('ss_slick', 'SS leve e ágil', ['SS'], 183, 84, 0.97, 0.93, 1.0, 1.01, 0.98), B('2b_compact', '2B compacto', ['2B'], 178, 84, 0.98, 0.96, 0.98, 0.98, 1.02),
    B('3b_corner', '3B de canto', ['3B'], 188, 97, 1.03, 1.03, 1.01, 0.99, 1.05),
    B('cf_speed', 'CF velocista', ['CF', 'OF'], 185, 86, 0.98, 0.93, 1.01, 1.04, 0.98), B('rf_power', 'RF com braço e força', ['RF', 'OF'], 191, 100, 1.04, 1.04, 1.02, 1.01, 1.05), B('lf_athl', 'LF atlético', ['LF', 'OF'], 188, 95, 1.01, 1.0, 1.0, 1.01, 1.03), B('of_corner', 'Ponta defensivo', ['LF', 'RF', 'OF'], 183, 90, 1.0, 0.98, 1.0, 1.0, 1.0),
    B('dh_masher', 'DH forte', ['DH', '1B'], 191, 113, 1.07, 1.14, 1.0, 0.97, 1.1),
    B('ut_util', 'Utility', ['2B', 'SS', '3B', 'OF', 'LF', 'RF', 'UT', 'IF'], 183, 88, 0.99, 0.97, 1.0, 1.0, 1.0), B('bat_contact', 'Rebatedor de contato', ['2B', 'SS', 'LF', 'CF', 'OF'], 178, 82, 0.97, 0.94, 0.99, 1.0, 0.98), B('bat_vet', 'Veterano robusto', ['1B', '3B', 'DH', 'C', 'LF', 'RF'], 188, 104, 1.04, 1.1, 1.0, 0.98, 1.06),
  ],
};

// ---------- palettes ----------
export const SKIN = ['#f3d2b8', '#e8bd9c', '#d9a27f', '#c68b62', '#a86f4a', '#8a5636', '#6b4029', '#4e2e1e'];
const HAIR = ['#141110', '#2b1e16', '#4a3323', '#6e4b2f', '#9a7046', '#c9a36b', '#7a3b1f', '#2f2f33'];
export const MOTION_PROFILES = ['Explosive', 'Aggressive', 'Technical', 'Powerful', 'Elegant', 'Defensive', 'Calm', 'Expressive', 'Veteran', 'Energetic', 'Methodical', 'Athletic', 'Confident', 'Reserved'];
export const FACE_CONFIGS = 60;   // face = combination of 5 jaw × 4 nose × 3 brow shapes = 60 per sport (data for the renderer; see docs/char3d)

// Typical size by position when the database has none (sd in cm / kg). Sources: league-wide averages (approximate).
const POS_SIZE = {
  nfl: { QB: [191, 101], RB: [179, 97], FB: [183, 111], WR: [185, 91], TE: [196, 115], OL: [195, 143], T: [197, 142], G: [193, 143], C: [191, 138], DL: [192, 133], DE: [194, 122], DT: [190, 140], NT: [188, 150], LB: [188, 109], OLB: [190, 112], ILB: [187, 109], MLB: [187, 109], CB: [182, 88], S: [184, 95], FS: [184, 93], SS: [184, 97], DB: [183, 91], K: [183, 89], P: [188, 98], LS: [189, 109] },
  nhl: { C: [185, 91], L: [185, 92], R: [185, 92], LW: [185, 92], RW: [185, 92], D: [189, 95], G: [190, 92] },
  mlb: { P: [190, 98], SP: [190, 98], RP: [189, 99], C: [184, 98], '1B': [190, 104], '2B': [180, 87], '3B': [186, 96], SS: [184, 87], LF: [186, 94], CF: [185, 89], RF: [187, 97], OF: [186, 93], DH: [189, 104], TWP: [190, 98] },
};

// NFL database: height in inches, weight in lb (nflverse). Normalises to cm / kg.
const toCm = h => { const n = Number(h); if (!n) return null; return n < 100 ? n * 2.54 : n; };
const toKg = w => { const n = Number(w); if (!n) return null; return n > 160 ? n * 0.4536 : n; };

/**
 * athleteIdentity({ sport, id, pos, height, weight, age, hand, ratings })
 * height: cm or inches; weight: kg or lb (auto-detected). ratings: optional 0..1 map (speed, strength, composure, aggression...).
 * Returns { seed, sport, pos, biotype, heightCm, weightKg, bmi, body, skin, hair, beard, face, hand, gear, motion, estimated[] }.
 */
export function athleteIdentity({ sport = 'nfl', id = '', pos = '', height = null, weight = null, age = 26, hand = null, ratings = null } = {}) {
  const P = String(pos || '').toUpperCase(), seed = hash32(`${sport}|${id}`), r = rngOf(seed), estimated = [];
  const typ = POS_SIZE[sport]?.[P] || Object.values(POS_SIZE[sport] || POS_SIZE.nfl)[0];
  let hCm = toCm(height), wKg = toKg(weight);
  if (!hCm) { hCm = Math.round(typ[0] + gauss(r) * 5); estimated.push('height'); }
  if (!wKg) { wKg = Math.round(typ[1] * (hCm / typ[0]) ** 2 + gauss(r) * 5); estimated.push('weight'); }
  const bmi = wKg / (hCm / 100) ** 2;
  // biotype: nearest by (height, weight) among those allowed for the position (all if none matches)
  const all = BIOTYPES[sport] || BIOTYPES.nfl, allowed = all.filter(b => b.pos.includes(P));
  const pool = allowed.length ? allowed : all;
  let bt = pool[0], best = Infinity;
  for (const b of pool) { const d = ((hCm - b.h) / 6) ** 2 + ((wKg - b.w) / 8) ** 2 + r() * 0.15; if (d < best) { best = d; bt = b; } }
  // body: height from the real height; width from BMI; biotype shape on top; small seeded individuality. Bounded.
  const mass = Math.sqrt(bmi / 26), ind = () => 1 + gauss(r) * 0.015;
  const body = {
    height: +clamp(hCm / 185, 0.88, 1.12).toFixed(3),
    shoulder: +clamp(bt.sh * (0.6 + 0.4 * mass) * ind(), 0.86, 1.22).toFixed(3),
    girth: +clamp(bt.gi * (0.45 + 0.55 * mass) * ind() * (age > 31 ? 1 + (age - 31) * 0.006 : 1), 0.86, 1.35).toFixed(3),
    arm: +clamp(bt.ar * ind(), 0.92, 1.1).toFixed(3),
    leg: +clamp(bt.lg * ind(), 0.92, 1.08).toFixed(3),
    legGirth: +clamp(bt.lgi * (0.6 + 0.4 * mass) * ind(), 0.88, 1.3).toFixed(3),
  };
  // appearance
  const skin = SKIN[Math.floor(r() * SKIN.length)];
  const hairColor = HAIR[Math.floor(r() * HAIR.length)];
  const grey = age >= 33 ? clamp((age - 32) * 0.12, 0, 0.8) : 0;                     // greys gradually with age
  const hairStyle = pickW(r, [['curto', 4], ['raspado', 2], ['médio', 2], ['longo', 1], ['tranças', 1], ['careca', age > 30 ? 1.5 : 0.3]]);
  const beardBase = pickW(r, [['nenhuma', 4], ['rala', 2], ['cheia', 2], ['cavanhaque', 1], ['bigode', 0.5]]);
  const beard = age < 22 && beardBase === 'cheia' ? 'rala' : beardBase;                   // grows in with age
  const face = { config: Math.floor(r() * FACE_CONFIGS), jaw: Math.floor(r() * 5), nose: Math.floor(r() * 4), brow: Math.floor(r() * 3), freckles: r() < 0.12, wrinkles: clamp((age - 28) / 12, 0, 1) };
  // handedness: real when the database has it (MLB bats/throws; NHL shoots/catches), else seeded realistic shares
  let H = hand;
  if (!H) { estimated.push('hand'); H = sport === 'mlb' ? { bats: pickW(r, [['R', 55], ['L', 33], ['S', 12]]), throws: pickW(r, [['R', 72], ['L', 28]]) } : sport === 'nhl' ? { shoots: pickW(r, [['L', 62], ['R', 38]]) } : { throws: pickW(r, [['R', 90], ['L', 10]]) }; }
  // equipment variants per sport (individual, persistent)
  const gear = sport === 'nfl'
    ? { visor: pickW(r, [['nenhuma', 70], ['clara', 22], ['escura', 8]]), facemask: pickW(r, [['2-bar', P === 'K' || P === 'P' ? 4 : 0.5], ['3-bar', 3], ['cage', /OL|T|G|C|DL|DT|NT|DE/.test(P) ? 4 : 1], ['open', /WR|CB|DB|S/.test(P) ? 3 : 1]]),
      sleeves: pickW(r, [['nenhuma', 3], ['braço todo', 2], ['manguito', 2]]), gloves: pickW(r, [['team', 3], ['preta', 2], ['branca', 2], ['nenhuma', /OL|K|P|QB/.test(P) ? 3 : 0.5]]), towel: r() < 0.3, socks: pickW(r, [['altas', 3], ['baixas', 1]]), wristband: r() < 0.25 }
    : sport === 'nhl'
      ? { visor: P === 'G' ? 'máscara' : pickW(r, [['visor', 90], ['nenhuma', 6], ['cage', 4]]), tape: pickW(r, [['preta', 3], ['branca', 2], ['team', 1]]), stickFlex: Math.round(clamp(60 + (wKg - 80) * 0.9 + gauss(r) * 8, 55, 110)), stickLen: +(hCm * 0.79).toFixed(0), gloves: pickW(r, [['team', 4], ['preta', 1]]) }
      : { battingGloves: pickW(r, [['team', 3], ['preta', 2], ['branca', 2], ['nenhuma', 1]]), socks: pickW(r, [['altas', 2], ['calça longa', 3]]), sunglasses: r() < 0.25, elbowGuard: r() < 0.35, chain: r() < 0.2 };
  // motion profile: from ratings when provided (0..1), else seeded; a few clear rules first
  let motion;
  if (ratings) {
    const s = k => Number(ratings[k] ?? 0.5);
    const score = { Explosive: s('acceleration') + s('explosiveness'), Powerful: s('strength') * 2, Elegant: s('agility') + s('composure') * 0.6, Technical: s('awareness') + s('routeRunning') * 0.5 + s('handling') * 0.5, Aggressive: s('hitPower') + s('aggression'), Calm: s('composure') * 1.8, Veteran: age >= 31 ? 1.7 : 0, Energetic: s('stamina') + s('speed') * 0.6, Athletic: s('speed') + s('agility') * 0.6 };
    motion = Object.entries(score).sort((a, b) => b[1] - a[1])[0][0];
  } else motion = age >= 32 && r() < 0.5 ? 'Veteran' : MOTION_PROFILES[Math.floor(r() * MOTION_PROFILES.length)];
  return { seed, sport, id: String(id), pos: P, biotype: { key: bt.key, label: bt.label }, heightCm: Math.round(hCm), weightKg: Math.round(wKg), bmi: +bmi.toFixed(1), age,
    body, skin, hair: { style: hairStyle, color: hairColor, grey: +grey.toFixed(2) }, beard, face, hand: H, gear, motion, estimated };
}

// A short key that changes only when the visible look changes (renderers use it to skip work).
export const lookKey = id => `${id.seed}|${id.age}|${Object.values(id.body).join(',')}|${id.skin}`;
