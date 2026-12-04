// Level-of-detail policy for athletes (Sport American 3D). Pure functions, no engine calls.
// Budgets are the starting values from the brief (triangles per athlete). They are NOT yet tuned with GPU
// measurements: distance thresholds are a hypothesis until measured on real hardware (see docs/char3d/README.md).
export const LOD_BUDGET = Object.freeze({ 0: [25000, 45000], 1: [10000, 20000], 2: [3000, 8000], 3: [500, 2000] });
export const LOD_NAME = Object.freeze({ 0: 'apresentação / menu / replay próximo', 1: 'atleta próximo da câmera', 2: 'transmissão normal', 3: 'distante / secundário' });

// Which of the existing assets serves each LOD (asset keys match core/render3d/athletes.js MODELS).
// LOD 0 has NO asset yet: nothing in the project reaches 25 000 triangles, so LOD 0 falls back to LOD 1's asset.
export const LOD_ASSET = Object.freeze({ 0: 'football_meshy', 1: 'football_meshy', 2: 'football_hd', 3: 'football' });

// Distance from the camera (metres) → LOD. Presentation mode forces LOD 0 (menus, close replays).
export function lodFor(distanceM, { presentation = false } = {}) {
  if (presentation) return 0;
  const d = Number(distanceM);
  if (!Number.isFinite(d) || d < 0) throw new RangeError('distance must be a non-negative number');
  if (d < 6) return 1;
  if (d < 30) return 2;
  return 3;
}

// Does a measured triangle count respect the budget of the LOD it is assigned to?
export function fitsBudget(lod, tris) { const [lo, hi] = LOD_BUDGET[lod]; return tris >= lo && tris <= hi; }

// Which LODs a measured asset can serve (a file may fit more than one band).
export function lodsFor(tris) { return [0, 1, 2, 3].filter(l => fitsBudget(l, tris)); }
