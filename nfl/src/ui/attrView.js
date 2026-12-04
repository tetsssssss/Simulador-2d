// Premium attribute layer (DISPLAY ONLY — the engine keeps reading the 50 internal ratings, scale 1–200, unchanged).
// Every displayed attribute is a view over EXISTING ratings (no new data, no duplicated bonus). Attributes the data does not
// contain (e.g. "pocket awareness", "read progression") are not shown. Derived ones average two or more real ratings and are flagged.
// Display scale 0–99 = round(internal / 200 * 99). Weighted position OVR (0–99) is a UI summary; auto-lineups still use ratings.overall().
import { keyForAttribute } from '../ratings.js';

export const to99 = v => Math.max(0, Math.min(99, Math.round((Number(v) || 0) / 200 * 99)));
const K = keyForAttribute;
// spec: label, ratings list (real attribute names), derived = average of >1 rating
const a = (label, ...names) => ({ label, keys: names.map(K), derived: names.length > 1 });

// Principais (positional) per group
export const POSITIONAL = {
  QB: [a('Força de passe', 'Throwing Power'), a('Precisão curta', 'Short Accuracy'), a('Precisão média', 'Medium Accuracy'), a('Precisão profunda', 'Deep Accuracy'),
    a('Passe em movimento', 'Throw on Run'), a('Leitura de jogo', 'Awareness', 'Decision Making', 'Play Recognition'), a('Mobilidade', 'Speed', 'Agility'), a('Compostura sob pressão', 'Composure')],
  RB: [a('Controle de bola', 'Carrying'), a('Visão', 'Vision'), a('Quebra de tackle', 'Break Tackle'), a('Trucking', 'Trucking'), a('Elusividade', 'Elusiveness'), a('Mudança de direção', 'Change of Direction'),
    a('Stiff arm', 'Stiff Arm'), a('Recepção', 'Catching'), a('Bloqueio de passe', 'Pass Block')],
  WR: [a('Saída da linha', 'Release'), a('Rota', 'Route Running'), a('Recepção', 'Catching'), a('Bola disputada', 'Contested Catch'), a('Velocidade', 'Speed'), a('Jardas após recepção', 'Elusiveness', 'Break Tackle'), a('Bloqueio de corrida', 'Run Block')],
  TE: [a('Recepção', 'Catching'), a('Rota', 'Route Running'), a('Bola disputada', 'Contested Catch'), a('Saída da linha', 'Release'), a('Bloqueio de corrida', 'Run Block'), a('Bloqueio de passe', 'Pass Block'), a('Força de bloqueio', 'Block Strength')],
  OL: [a('Bloqueio de passe', 'Pass Block'), a('Bloqueio de corrida', 'Run Block'), a('Força de bloqueio', 'Block Strength'), a('Jogo de pés', 'Block Footwork'), a('Consciência', 'Awareness'), a('Ancoragem', 'Strength', 'Balance')],
  DL: [a('Pass rush', 'Pass Rush'), a('Defesa de corrida', 'Run Defense'), a('Força', 'Strength'), a('Explosão', 'Explosiveness'), a('Tackle', 'Tackling'), a('Potência de impacto', 'Hit Power'), a('Leitura de jogada', 'Play Recognition')],
  LB: [a('Tackle', 'Tackling'), a('Defesa de corrida', 'Run Defense'), a('Leitura de jogada', 'Play Recognition'), a('Cobertura por zona', 'Zone Coverage'), a('Cobertura individual', 'Man Coverage'), a('Pass rush / blitz', 'Pass Rush'), a('Potência de impacto', 'Hit Power')],
  DB: [a('Cobertura individual', 'Man Coverage'), a('Cobertura por zona', 'Zone Coverage'), a('Press', 'Press Coverage'), a('Bola no ar', 'Catching', 'Anticipation'), a('Reação', 'Anticipation', 'Agility'), a('Tackle', 'Tackling'), a('Velocidade', 'Speed')],
  K: [a('Força do chute', 'Kick Power'), a('Precisão do chute', 'Kick Accuracy'), a('Compostura', 'Composure'), a('Consistência', 'Consistency')],
  P: [a('Controle do punt', 'Punting'), a('Força do chute', 'Kick Power'), a('Compostura', 'Composure'), a('Consistência', 'Consistency')],
  LS: [a('Precisão do snap', 'Long Snap'), a('Consciência', 'Awareness'), a('Consistência', 'Consistency'), a('Disciplina', 'Discipline')],
};
// Físicos / Mentais — same list for everybody, each a single real rating (no derivation)
export const PHYSICAL = [a('Velocidade', 'Speed'), a('Aceleração', 'Acceleration'), a('Agilidade', 'Agility'), a('Mudança de direção', 'Change of Direction'), a('Força', 'Strength'), a('Resistência', 'Stamina'), a('Salto', 'Jumping'), a('Equilíbrio', 'Balance'), a('Durabilidade', 'Durability')];
export const MENTAL = [a('Consciência tática', 'Awareness'), a('Decisão', 'Decision Making'), a('Disciplina', 'Discipline'), a('Compostura', 'Composure'), a('Liderança', 'Leadership'), a('Trabalho em equipe', 'Teamwork'), a('Consistência', 'Consistency'), a('Antecipação', 'Anticipation')];

// Weighted OVR weights (sum is normalised). Rating names, not labels; every key is a real rating.
export const OVR_WEIGHTS = {
  QB: { 'Throwing Power': 2, 'Short Accuracy': 3, 'Medium Accuracy': 3, 'Deep Accuracy': 2, 'Throw on Run': 1, 'Awareness': 2, 'Decision Making': 3, 'Composure': 1 },
  RB: { 'Speed': 2, 'Acceleration': 2, 'Vision': 2, 'Elusiveness': 2, 'Break Tackle': 2, 'Trucking': 1, 'Carrying': 2, 'Catching': 1 },
  WR: { 'Speed': 3, 'Route Running': 3, 'Release': 2, 'Catching': 3, 'Contested Catch': 1, 'Acceleration': 2, 'Agility': 1 },
  TE: { 'Catching': 2, 'Route Running': 1, 'Run Block': 3, 'Pass Block': 2, 'Strength': 1, 'Block Strength': 2, 'Contested Catch': 1 },
  OL: { 'Pass Block': 3, 'Run Block': 3, 'Block Strength': 2, 'Block Footwork': 2, 'Strength': 1, 'Awareness': 1 },
  DL: { 'Pass Rush': 3, 'Run Defense': 3, 'Strength': 2, 'Explosiveness': 1, 'Tackling': 2, 'Play Recognition': 1 },
  LB: { 'Tackling': 3, 'Run Defense': 2, 'Play Recognition': 3, 'Zone Coverage': 2, 'Man Coverage': 1, 'Speed': 1, 'Pass Rush': 1 },
  DB: { 'Man Coverage': 3, 'Zone Coverage': 3, 'Press Coverage': 1, 'Speed': 2, 'Anticipation': 2, 'Agility': 1, 'Tackling': 1 },
  K: { 'Kick Power': 3, 'Kick Accuracy': 4, 'Composure': 1, 'Consistency': 1 },
  P: { 'Punting': 4, 'Kick Power': 2, 'Composure': 1, 'Consistency': 1 },
  LS: { 'Long Snap': 4, 'Awareness': 1, 'Consistency': 1, 'Discipline': 1 },
};

export const value99 = (r, spec) => to99(spec.keys.reduce((s, k) => s + (r[k] ?? 0), 0) / spec.keys.length);
export const attrList = (r, specs) => specs.map(s => ({ label: s.label, v: value99(r, s), derived: s.derived }));

// Weighted OVR on the 0–99 scale for a position group. r = ratings by key (1–200).
export function weightedOvr(r, group) {
  const w = OVR_WEIGHTS[group] || OVR_WEIGHTS.DB; let num = 0, den = 0;
  for (const name in w) { num += (r[K(name)] ?? 0) * w[name]; den += w[name]; }
  return to99(num / den);
}

// Archetype: a label derived from ratings (never stored, never affects play). Returns the best-fit name.
const ARCH = {
  QB: [['Pocket Passer', r => r.shortAccuracy + r.mediumAccuracy + r.decisionMaking], ['Estrategista', r => r.awareness + r.decisionMaking + r.playRecognition], ['Móvel', r => r.speed + r.agility + r.throwOnRun], ['Braço de canhão', r => r.throwingPower + r.deepAccuracy + r.throwingPower]],
  RB: [['Poder', r => r.trucking + r.breakTackle + r.strength], ['Elusivo', r => r.elusiveness + r.agility + r.changeOfDirection], ['Velocista', r => r.speed + r.acceleration + r.speed], ['Recebedor', r => r.catching + r.routeRunning + r.vision]],
  WR: [['Ameaça longa', r => r.speed + r.acceleration + r.speed], ['Técnico de rotas', r => r.routeRunning + r.release + r.changeOfDirection], ['Mãos seguras', r => r.catching + r.contestedCatch + r.catching], ['Físico', r => r.contestedCatch + r.strength + r.jumping]],
  TE: [['Bloqueador', r => r.runBlock + r.passBlock + r.blockStrength], ['Recebedor', r => r.catching + r.routeRunning + r.release], ['Equilibrado', r => (r.catching + r.runBlock + r.routeRunning) * 0.9]],
  OL: [['Proteção de passe', r => r.passBlock + r.blockFootwork + r.balance], ['Abridor de corrida', r => r.runBlock + r.blockStrength + r.strength]],
  DL: [['Pass rusher', r => r.passRush + r.explosiveness + r.speed], ['Tampão de corrida', r => r.runDefense + r.strength + r.hitPower]],
  LB: [['Cobertura', r => r.zoneCoverage + r.manCoverage + r.speed], ['Tampão', r => r.runDefense + r.tackling + r.hitPower], ['Blitzer', r => r.passRush + r.explosiveness + r.speed]],
  DB: [['Lockdown', r => r.manCoverage + r.pressCoverage + r.speed], ['Ball hawk', r => r.zoneCoverage + r.anticipation + r.catching], ['Box safety', r => r.tackling + r.hitPower + r.runDefense]],
  K: [['Chutador', r => r.kickPower + r.kickAccuracy]], P: [['Puntador', r => r.punting + r.kickPower]], LS: [['Long snapper', r => r.longSnap]],
};
export function archetype(r, group) {
  const list = ARCH[group] || ARCH.DB; let best = list[0][0], bv = -1;
  for (const [n, f] of list) { const v = f(r); if (v > bv) { bv = v; best = n; } }
  return best;
}

// Tier label from the 0–99 OVR (display only).
export const tier99 = o => o >= 90 ? 'Elite' : o >= 80 ? 'Estrela' : o >= 70 ? 'Titular forte' : o >= 60 ? 'Titular' : o >= 50 ? 'Reserva' : 'Desenvolvimento';
export const tone99 = v => v >= 80 ? 'a-elite' : v >= 68 ? 'a-good' : v >= 50 ? 'a-avg' : 'a-low';
