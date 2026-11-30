import test from 'node:test';
import assert from 'node:assert/strict';
import { ATTRIBUTES, makeRatings, keyForAttribute } from '../src/ratings.js';
import { POSITIONAL, PHYSICAL, MENTAL, OVR_WEIGHTS, to99, weightedOvr, attrList, archetype } from '../src/ui/attrView.js';

const real = new Set(ATTRIBUTES.map(keyForAttribute));
test('to99 limita 0..99 e é monótono', () => {
  assert.equal(to99(0), 0); assert.equal(to99(200), 99); assert.equal(to99(999), 99); assert.equal(to99(-5), 0);
  let prev = -1; for (let v = 0; v <= 200; v++) { const x = to99(v); assert.ok(x >= prev); prev = x; }
});
test('todo atributo exibido e todo peso usa rating REAL (nada inventado)', () => {
  for (const [g, list] of Object.entries(POSITIONAL)) for (const s of list) for (const k of s.keys) assert.ok(real.has(k), `${g}/${s.label}/${k}`);
  for (const s of [...PHYSICAL, ...MENTAL]) for (const k of s.keys) assert.ok(real.has(k), s.label);
  for (const [g, w] of Object.entries(OVR_WEIGHTS)) for (const n of Object.keys(w)) assert.ok(real.has(keyForAttribute(n)), `${g}/${n}`);
});
test('todo grupo tem atributos, pesos e arquétipo', () => {
  for (const g of ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB', 'K', 'P', 'LS']) {
    assert.ok(POSITIONAL[g].length >= 3 && OVR_WEIGHTS[g]);
    const r = makeRatings({ full_name: 'X ' + g, position: g, age: 26, years_exp: 4 });
    const o = weightedOvr(r, g); assert.ok(o >= 0 && o <= 99);
    assert.ok(archetype(r, g));
    for (const x of attrList(r, POSITIONAL[g])) assert.ok(x.v >= 0 && x.v <= 99);
  }
});
test('sensibilidade: subir um atributo ponderado sobe o OVR; um irrelevante não muda', () => {
  const r = makeRatings({ full_name: 'Teste QB', position: 'QB', age: 27, years_exp: 5 });
  const base = weightedOvr(r, 'QB');
  const up = weightedOvr({ ...r, shortAccuracy: Math.min(200, r.shortAccuracy + 40) }, 'QB');
  const irrelevant = weightedOvr({ ...r, kickPower: 200, punting: 200 }, 'QB');
  assert.ok(up > base); assert.equal(irrelevant, base);
});
test('distribuição de OVR 0..99 por posição é plausível (liga sintética)', () => {
  for (const g of ['QB', 'WR', 'OL', 'DB']) {
    const v = Array.from({ length: 300 }, (_, i) => weightedOvr(makeRatings({ full_name: `P${g}${i}`, position: g, age: 22 + (i % 14), years_exp: i % 12 }), g));
    const m = v.reduce((a, b) => a + b, 0) / v.length;
    assert.ok(m > 35 && m < 90, `${g} média ${m}`); assert.ok(Math.max(...v) <= 99);
  }
});
