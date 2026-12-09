// Eventos de jogada do motor NFL (nfl/src/sim/playSim.js) -> tipos MatchBridge. Eventos que o motor emite mas o contrato não lista são descartados (nunca renomeados).
import { EVENT_KINDS } from './schema.js';
const r2 = n => Math.round(n * 100) / 100;
export function adaptEvent(ev) {
  if (!EVENT_KINDS.nfl.includes(ev.type)) return null;
  const payload = {}; for (const [k, v] of Object.entries(ev)) { if (k === 'type' || k === 't' || v == null) continue; if (typeof v === 'number') payload[k] = r2(v); else if (typeof v === 'string' || typeof v === 'boolean') payload[k] = v; else if (typeof v === 'object' && typeof v.id === 'string') payload[k] = v.id; }
  return { kind: ev.type, payload };
}
