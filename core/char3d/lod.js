// Level-of-detail policy for athletes (Sport American 3D). Pure functions, no engine calls.
// Budgets are the starting values from the brief (triangles per athlete). They are NOT yet tuned with GPU
// measurements: distance thresholds are a hypothesis until measured on real hardware (see docs/char3d/README.md).
export const LOD_BUDGET = Object.freeze({ 0: [25000, 45000], 1: [10000, 20000], 2: [3000, 8000], 3: [500, 2000] });
export const LOD_NAME = Object.freeze({ 0: 'apresentação / menu / replay próximo', 1: 'atleta próximo da câmera', 2: 'transmissão normal', 3: 'distante / secundário' });

// Which of the existing assets serves each LOD (asset keys match core/render3d/athletes.js MODELS).
// LOD 0 has NO asset yet: nothing in the project reaches 25 000 triangles, so LOD 0 falls back to LOD 1's asset.
export const LOD_ASSET = Object.freeze({ 0: 'football_meshy', 1: 'football_meshy', 2: 'football_hd', 3: 'football' });

// Distance from the camera (metres) → LOD. Presentation mode forces LOD 0 (menus, close replays).
// `prev` (the athlete's current LOD) adds hysteresis of H metres around the thresholds, so an athlete standing on a
// boundary does not flip every frame (each flip rebuilds the entity).
export const LOD_THRESH = Object.freeze({ near: 12, far: 70 }), LOD_HYST = 1;   // set from the camera geometry (nfl/src/ui/render3dLogic.js cameraRig), not from GPU timing
function rawLod(d) { return d < LOD_THRESH.near ? 1 : d < LOD_THRESH.far ? 2 : 3; }
export function lodFor(distanceM, { presentation = false, prev = null } = {}) {
  if (presentation) return 0;
  const d = Number(distanceM);
  if (!Number.isFinite(d) || d < 0) throw new RangeError('distance must be a non-negative number');
  const raw = rawLod(d);
  if (prev === 1 && d < LOD_THRESH.near + LOD_HYST) return 1;
  if (prev === 2 && d >= LOD_THRESH.near - LOD_HYST && d < LOD_THRESH.far + LOD_HYST) return 2;
  if (prev === 3 && d >= LOD_THRESH.far - LOD_HYST) return 3;
  return raw;
}

// Does a measured triangle count respect the budget of the LOD it is assigned to?
export function fitsBudget(lod, tris) { const [lo, hi] = LOD_BUDGET[lod]; return tris >= lo && tris <= hi; }

// Which LODs a measured asset can serve (a file may fit more than one band).
export function lodsFor(tris) { return [0, 1, 2, 3].filter(l => fitsBudget(l, tris)); }
