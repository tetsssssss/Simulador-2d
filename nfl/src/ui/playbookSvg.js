// Playbook diagrams drawn from the engine's own data (ROUTES, PLAYBOOK, DEF_CALLS, zoneDef, alignment). No invented plays.
// Coordinates: engine x = downfield, y = across. SVG: downfield is UP, y maps to horizontal. LOS at engine x = 0.
import { ROUTES, PLAYBOOK, DEF_CALLS, zoneDef, alignment } from '../sim/formation.js';
import { FIELD_W, MID_Y } from '../sim/geometry.js';

// Same geometry as routes.js initRoute (inSign: toward the middle of the field). Returns points incl. the start.
export function routePoints(name, ax, ay) {
  const def = ROUTES[name]; if (!def) return [];
  const inSign = ay < MID_Y ? 1 : -1;
  const pts = def.pts.map(([dx, din]) => ({ x: Math.min(118.5, ax + dx), y: Math.max(1.2, Math.min(FIELD_W - 1.2, ay + din * inSign)) }));
  return [{ x: ax, y: ay }, ...pts];
}

const X0 = -14, X1 = 32, W = 330, H = 300;               // viewed window: 14 yd behind the LOS to 32 yd downfield
const sx = y => (y / FIELD_W) * W;                         // across
const sy = x => H - ((x - X0) / (X1 - X0)) * H;            // downfield is up
const P = (x, y) => `${sx(y).toFixed(1)},${sy(x).toFixed(1)}`;
const line = (pts, extra = '') => `<polyline points="${pts.map(p => P(p.x, p.y)).join(' ')}" fill="none" ${extra}/>`;
const dot = (x, y, cls, t = '') => `<circle cx="${sx(y).toFixed(1)}" cy="${sy(x).toFixed(1)}" r="5" class="${cls}"/>${t ? `<text x="${sx(y).toFixed(1)}" y="${(sy(x) + 3).toFixed(1)}" class="pb-t">${t}</text>` : ''}`;

function frame(inner) {
  const yd = [0, 10, 20, 30].map(v => `<line x1="0" x2="${W}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}" class="${v === 0 ? 'pb-los' : 'pb-yd'}"/>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" class="pb-svg" role="img"><rect width="${W}" height="${H}" class="pb-bg"/>${yd}${inner}</svg>`;
}
const arrow = (pts, cls) => { const a = pts[pts.length - 2], b = pts[pts.length - 1]; const ang = Math.atan2(sy(b.x) - sy(a.x), sx(b.y) - sx(a.y)); const x = sx(b.y), y = sy(b.x);
  const h = (d) => `${(x - 7 * Math.cos(ang + d)).toFixed(1)},${(y - 7 * Math.sin(ang + d)).toFixed(1)}`; return `<polygon points="${x.toFixed(1)},${y.toFixed(1)} ${h(0.45)} ${h(-0.45)}" class="${cls}"/>`; };

const OFF_LABEL = { QB: 'QB', RB: 'RB', X: 'X', Z: 'Z', SLOT: 'S', TE: 'TE' };
function offense(al, routes) {
  let s = '';
  for (const k of ['LT', 'LG', 'C', 'RG', 'RT']) s += dot(al.o[k][0] - 50, al.o[k][1], 'pb-ol');
  for (const slot of ['X', 'Z', 'SLOT', 'TE', 'RB']) {
    const r = routes?.[slot]; const [x, y] = al.o[slot]; const lx = x - 50;
    if (r && ROUTES[r] && !ROUTES[r].block) { const pts = routePoints(r, lx, y); s += line(pts, `class="pb-route${ROUTES[r].check ? ' pb-dash' : ''}"`) + arrow(pts, 'pb-arrow'); }
  }
  for (const k of Object.keys(OFF_LABEL)) s += dot(al.o[k][0] - 50, al.o[k][1], k === 'QB' ? 'pb-qb' : 'pb-wr', OFF_LABEL[k]);
  return s;
}

// kind: 'pass' | 'deep' | 'run'
export function conceptSvg(kind, key) {
  const c = PLAYBOOK[kind]?.[key]; if (!c) return '';
  const al = alignment(50, MID_Y, 'COVER_3');
  if (kind !== 'run') return frame(offense(al, c));
  const s = c.side, rb = al.o.RB, hole = { x: 3, y: MID_Y + s * c.aim };
  const path = [{ x: rb[0] - 50, y: rb[1] }, { x: -2, y: MID_Y + s * c.aim * 0.4 }, hole, { x: 9, y: hole.y + s * 1.2 }];
  let pulls = '';
  for (const [pos, role] of Object.entries(c.pull || {})) {
    const slots = pos === 'G' ? [s > 0 ? 'LG' : 'RG'] : [s > 0 ? 'LT' : 'RT'];   // backside lineman pulls
    for (const sl of slots) { const [px, py] = al.o[sl]; const tgt = [{ x: px - 50, y: py }, { x: -1.5, y: (py + hole.y) / 2 }, { x: 2.5, y: hole.y + s * (role === 'KICK' ? 0.8 : 0) }];
      pulls += line(tgt, 'class="pb-route pb-dash2"') + arrow(tgt, 'pb-arrow2'); }
  }
  return frame(offense(al, null) + pulls + line(path, 'class="pb-route"') + arrow(path, 'pb-arrow'));
}

export function defenseSvg(key) {
  const c = DEF_CALLS[key]; if (!c) return '';
  const al = alignment(50, MID_Y, key); let s = '';
  for (const z of new Set(Object.values(c.zones))) {
    const d = zoneDef(z, 0); const x1 = d.x + (d.deep ? 10 : 4.5); const x0 = Math.max(d.x - (d.deep ? 7 : 4), 0.5);
    s += `<rect x="${sx(d.y0).toFixed(1)}" y="${sy(x1).toFixed(1)}" width="${(sx(d.y1) - sx(d.y0)).toFixed(1)}" height="${(sy(x0) - sy(x1)).toFixed(1)}" class="${d.deep ? 'pb-zone pb-deep' : 'pb-zone'}"/>`;
  }
  for (const k of ['LT', 'LG', 'C', 'RG', 'RT', 'X', 'Z', 'SLOT', 'TE', 'RB', 'QB']) s += dot(al.o[k][0] - 50, al.o[k][1], 'pb-offdim');
  for (const [d, o] of Object.entries(c.man)) { const a = al.d[d], b = al.o[o]; s += `<line x1="${sx(a[1]).toFixed(1)}" y1="${sy(a[0] - 50).toFixed(1)}" x2="${sx(b[1]).toFixed(1)}" y2="${sy(b[0] - 50).toFixed(1)}" class="pb-man"/>`; }
  for (const d of c.rush) { const a = al.d[d]; const pts = [{ x: a[0] - 50, y: a[1] }, { x: -4, y: MID_Y + (a[1] - MID_Y) * 0.5 }]; s += line(pts, 'class="pb-route pb-rush"') + arrow(pts, 'pb-arrow3'); }
  for (const k of Object.keys(al.d)) s += dot(al.d[k][0] - 50, al.d[k][1], c.rush.includes(k) ? 'pb-rusher' : 'pb-def', k[0] === 'C' ? 'CB' : k.slice(0, 1));
  return frame(s);
}
export const PB_LISTS = { pass: Object.keys(PLAYBOOK.pass), deep: Object.keys(PLAYBOOK.deep), run: Object.keys(PLAYBOOK.run), def: Object.keys(DEF_CALLS) };
