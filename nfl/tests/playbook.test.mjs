import test from 'node:test';
import assert from 'node:assert/strict';
import { routePoints, conceptSvg, defenseSvg, PB_LISTS } from '../src/ui/playbookSvg.js';
import { initRoute } from '../src/sim/routes.js';
import { ROUTES, PLAYBOOK, DEF_CALLS } from '../src/sim/formation.js';

test('diagrama de rota = geometria real do motor (initRoute)', () => {
  for (const name of Object.keys(ROUTES)) for (const ay of [10, 40]) {
    const e = { pos: { x: 49, y: ay }, prof: { maxSpeed: 9 } }; initRoute(e, name);
    const mine = routePoints(name, 49, ay).slice(1);
    assert.equal(mine.length, e.route.pts.length, name);
    mine.forEach((p, i) => { assert.ok(Math.abs(p.x - e.route.pts[i].x) < 1e-9 && Math.abs(p.y - e.route.pts[i].y) < 1e-9, `${name}[${i}]`); });
  }
});
test('todo conceito/cobertura do motor gera SVG; rotas referenciadas existem', () => {
  for (const k of PB_LISTS.pass) assert.match(conceptSvg('pass', k), /<svg/);
  for (const k of PB_LISTS.deep) assert.match(conceptSvg('deep', k), /<svg/);
  for (const k of PB_LISTS.run) assert.match(conceptSvg('run', k), /<svg/);
  for (const k of PB_LISTS.def) assert.match(defenseSvg(k), /<svg/);
  for (const kind of ['pass', 'deep']) for (const c of Object.values(PLAYBOOK[kind])) for (const [s, r] of Object.entries(c)) if (s !== 'reads') assert.ok(ROUTES[r], r);
  assert.equal(PB_LISTS.def.length, Object.keys(DEF_CALLS).length);
});
