// 3D athletes on the PlayCanvas engine. One glTF per kit (skinned, 11 bones, 147 clips named exactly like the 2D game's clips: mv_run, ag_wrap_tackle, hk_slap…),
// instanced per player; team colours are applied by ZONE material (asu_jersey / asu_helmet / asu_pants / asu_accent), not by texture; clips switch with a cross-fade.
// Pure helpers (zoneColors, buildClipIndex, modelUrl, worldFromSim) are unit-tested without WebGL.
import { parseColor, pantsColorFor } from '../render/spriteSheet.js';
import { DECAL_SPECS, drawBack, drawFront, drawFace } from './decals.js';
import { lodFor } from '../char3d/lod.js';

// kit -> glTF. "hd" = skinned Meshy models (football, hockey skaters), "lo" = the low-poly athletes (also the fallback / far LOD).
export const MODELS = Object.freeze({
  football: { hd: 'assets/models3d/football_hd.glb', lo: 'assets/models3d/football.glb' },
  hockey: { hd: 'assets/models3d/hockey_hd.glb', lo: 'assets/models3d/hockey.glb' },
  goalie: { hd: 'assets/models3d/goalie_hd.glb', lo: 'assets/models3d/goalie.glb' },
  ref: { hd: 'assets/models3d/ref_hd.glb', lo: 'assets/models3d/ref.glb' },
  baseball: { hd: 'assets/models3d/baseball_hd.glb', lo: 'assets/models3d/baseball.glb' },
  // Meshy sculpts (assets/models/meshy) rigged to the game skeleton by tools/blender/athlete_import.py — evaluated in the Character Lab
  football_meshy: { hd: 'exports/anim/athlete_football_hd.glb', lo: 'assets/models3d/football.glb' },
  hockey_meshy: { hd: 'exports/anim/athlete_hockey_hd.glb', lo: 'assets/models3d/hockey.glb' },
});
export const ZONES = ['asu_jersey', 'asu_pants', 'asu_skin', 'asu_boots', 'asu_helmet', 'asu_trim', 'asu_accent', 'asu_dark'];   // zones are matched by material NAME (guarded by tests/models3d.test.mjs)
export const modelUrl = (kit, hd = true, base = '/') => { const m = MODELS[kit]; if (!m) throw new Error(`unknown 3D kit "${kit}"`); return base + ((hd && m.hd) || m.lo); };

// Team colours per zone, 0..1 RGB. Same rules as the 2D sprite sheets: helmet = jersey colour, pants = pantsColorFor(kit), accent = secondary colour; referees are never tinted.
export function zoneColors(kit, color = '#1d4ed8', color2 = '#ffffff') {
  if (kit === 'ref') return {};
  const n = c => parseColor(c).map(v => v / 255), kk = kit === 'goalie' ? 'hockey' : kit.replace('_meshy', '');
  return { asu_jersey: n(color), asu_helmet: n(color), asu_pants: n(pantsColorFor(kk, color, color2)), asu_accent: n(color2) };
}
// Animation tracks by clip id. PlayCanvas names glTF animations "<file>/animation/<n>"; the game's id is the track's own name (resource.name).
export function buildClipIndex(animations) {
  const m = new Map();
  for (const a of animations || []) { const id = a?.resource?.name || a?.name; if (id && !m.has(id)) m.set(id, a.resource || a); }
  return m;
}
// Simulation coordinates -> world (metres, Y up). NFL: x downfield, y across, in YARDS; NHL / MLB: feet. World +X = sim +x; world -Z = sim +y so a model facing +X turns toward sim +y with a positive rotation about Y.
const UNIT = { nfl: 0.9144, nhl: 0.3048, mlb: 0.3048 };
export const worldFromSim = (sport, x, y, h = 0) => { const u = UNIT[sport] ?? 1; return [x * u, h, -y * u]; };
export const yawFromFacing = f => (f * 180) / Math.PI;

// Per-athlete body proportions (core/char3d/factory.js → identity.body) as bone scale multipliers. Every animation key
// in the rig has scale 1 (checked: 9 702 keys, max deviation 4e-7), so the scale is written as an ABSOLUTE value after
// the animation is evaluated (app 'prerender'); it never compounds. Children of a non-uniformly scaled bone get the
// inverse so the head / arms keep their own shape. Pure, unit-tested.
export function boneScales(body) {
  if (!body) return null;
  const { height = 1, shoulder = 1, girth = 1, arm = 1, leg = 1, legGirth = 1 } = body;
  const w = (shoulder + girth) / 2;                       // torso: width (x) from shoulders, depth (z) from girth
  return {
    root: [height, height, height],
    spine: [shoulder, 1, girth],
    head: [1 / shoulder, 1, 1 / girth],
    upper_F: [w / shoulder, arm, w / girth], upper_B: [w / shoulder, arm, w / girth],   // arm thickness follows the build, length from `arm`
    // the forearm carries the hands AND rigid equipment (stick, bat, glove): undo the upper-arm scale so it keeps its real size
    fore_F: [shoulder / w, 1 / arm, girth / w], fore_B: [shoulder / w, 1 / arm, girth / w],
    thigh_F: [legGirth, leg, legGirth], thigh_B: [legGirth, leg, legGirth],
  };
}

// Per-frame LOD update for a pool of athletes (distance to the camera, world metres). Disabled athletes are skipped.
export function updateLods(stage, athletes, { presentation = false } = {}) {
  const c = stage.camera.getPosition();
  for (const a of athletes) {
    if (!a?.entity?.enabled || !a.setLod) continue;
    const p = a.entity.getPosition(), d = Math.hypot(p.x - c.x, p.y - c.y, p.z - c.z);
    const want = lodFor(d, { presentation, prev: a.lod });
    if (want !== a.lod) a.setLod(want);
  }
}

export function createAthleteFactory(stage, { base = '/' } = {}) {
  const { pc, app } = stage; const containers = new Map(), teamMats = new Map(), clones = [];
  const shaped = new Set();   // athletes with a body look: their bone scales are re-applied every frame after the animation
  const onPre = () => { for (const a of shaped) a._applyBody(); };
  app.on?.('prerender', onPre);
  const load = (kit, hd = true) => {
    const url = modelUrl(kit, hd, base); if (containers.has(url)) return containers.get(url);
    const p = new Promise((res, rej) => app.assets.loadFromUrl(url, 'container', (err, asset) => (err ? rej(new Error(`${url}: ${err}`)) : res({ asset, clips: buildClipIndex(asset.resource.animations), url }))));
    containers.set(url, p); return p;
  };
  // Fabric: tiling woven detail map (multiplied over the team colour) for the own-HD models. Their UVs are a box projection in metres (1 UV = 0.5 m), so the same tiling fits every part.
  let fabricTex = null; const FABRIC_ZONES = new Set(['asu_jersey', 'asu_pants', 'asu_trim']);
  const fabric = () => { if (fabricTex || typeof document === 'undefined') return fabricTex; const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'), im = c.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const th = Math.sin(x * Math.PI / 8) * Math.sin(y * Math.PI / 8), rib = Math.sin(x * Math.PI / 32) * 0.5, n = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1, v = 0.90 + 0.075 * th + 0.02 * rib + 0.025 * n, o = (y * 128 + x) * 4; im.data[o] = im.data[o + 1] = im.data[o + 2] = Math.max(0, Math.min(255, v * 255)); im.data[o + 3] = 255; }
    c.putImageData(im, 0, 0); fabricTex = new pc.Texture(app.graphicsDevice, { width: 128, height: 128, format: pc.PIXELFORMAT_SRGBA8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT, anisotropy: 4 }); fabricTex.setSource(cv); return fabricTex; };
  let whiteTex = null; const white = () => whiteTex || (whiteTex = (() => { const t = new pc.Texture(app.graphicsDevice, { width: 2, height: 2, format: pc.PIXELFORMAT_SRGBA8, mipmaps: false }); const d = t.lock(); d.fill(255); t.unlock(); return t; })());   // the engine only applies a detail map on top of a base diffuse map
  const tinted = (mat, zone, rgb, cloth = false) => {
    const key = `${zone}|${rgb.map(v => v.toFixed(3)).join(',')}|${cloth ? 'f' : ''}`; let m = teamMats.get(key);
    if (!m) { m = mat.clone(); if (cloth) m.diffuseVertexColor = true; const g = cloth ? 1.06 : 1; m.diffuse = new pc.Color(Math.min(1, rgb[0] * g), Math.min(1, rgb[1] * g), Math.min(1, rgb[2] * g));
      if (cloth && FABRIC_ZONES.has(zone) && fabric()) { m.diffuseMap = white(); m.diffuseDetailMap = fabric(); m.diffuseDetailMapTiling = new pc.Vec2(6, 6); m.diffuseDetailMode = pc.DETAILMODE_MUL; }
      m.update(); teamMats.set(key, m); clones.push(m); }
    return m;
  };
  async function spawn(kit, { hd = true, color, color2, parent = stage.root, name = kit } = {}) {
    let model = null, entity = null, cloth = false, hdNow = false, lod = null, busy = null, teamCol = [color, color2], lastIdent = null, lastLook = null;
    let states = new Set(), current = null, look = null;
    // Identity decals (back number + name, chest number, face plate), created on the first setIdentity() call; the rig has no UVs so they are quads on the bones.
    let dec = null, decKey = '', jerseyCss = color, spec = {};
    // Builds the render entity from the kit's HD or low-poly glTF. Also used by setLod (a rebuild): team colours, decals, look and clip are re-applied there.
    const build = async useHd => {
      let m; try { m = await load(kit, useHd); } catch (e) { if (!useHd || !MODELS[kit].hd) throw e; m = await load(kit, false); }   // HD failed -> low-poly
      const e = m.asset.resource.instantiateRenderEntity({ castShadows: true, receiveShadows: true }); e.name = name; parent.addChild(e);
      e.addComponent('anim', { activate: true });
      const cl = /_hd\.glb/.test(m.url || ''), zc = zoneColors(kit, teamCol[0], teamCol[1]);
      e.findComponents('render').forEach(r => r.meshInstances.forEach(mi => { const z = mi.material?.name; if (zc[z]) mi.material = tinted(mi.material, z, zc[z], cl); if (cl && !mi.material.diffuseVertexColor) { mi.material.diffuseVertexColor = true; mi.material.update(); } }));   // baked ambient occlusion (COLOR_0) multiplies every material
      const base = kit.replace('_meshy', '');
      model = m; entity = e; cloth = cl; hdNow = cl;
      spec = DECAL_SPECS[cl && DECAL_SPECS[base + '_hd'] ? base + '_hd' : base] || {};   // own-HD goalie has a slimmer chest protector than the low-poly one
      states = new Set(); current = null; look = null; dec = null; decKey = '';
    };
    await build(hd);
    function makeDecal(def, cv, order) {
      const bone = entity.findByName(def.bone); if (!bone) return null;
      const tex = new pc.Texture(stage.app.graphicsDevice, { width: 8, height: 8, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR });
      const mat = new pc.StandardMaterial(); mat.diffuse = new pc.Color(1, 1, 1); mat.diffuseMap = tex; mat.opacityMap = tex; mat.opacityMapChannel = 'a'; mat.blendType = pc.BLEND_NORMAL; mat.depthWrite = false; mat.gloss = 0.1; mat.useMetalness = true; mat.metalness = 0; mat.update();
      const e = new pc.Entity('decal'); e.addComponent('render', { type: 'plane', material: mat, castShadows: false, receiveShadows: false }); bone.addChild(e);
      e.setLocalPosition(...def.pos); e.setLocalScale(def.size[0], 1, def.size[1]);
      const q = new pc.Quat().setFromEulerAngles(0, def.yaw, 0), qx = new pc.Quat().setFromEulerAngles(90, 0, 0); e.setLocalRotation(q.mul(qx));
      return { e, tex, mat, cv, def };
    }
    const upload = d => { d.tex.resize(d.cv.width, d.cv.height); d.tex.setSource(d.cv); d.tex.upload(); };
    // LOD switch (core/char3d/lod.js): LOD 0-2 use the HD glTF, LOD 3 the low-poly one. A switch rebuilds the entity and restores
    // placement, enabled state, team colours, identity, body look and the current clip. Returns true when it rebuilt.
    async function setLod(level) {
      const useHd = hd && level <= 2 && !!MODELS[kit].hd;
      if (busy) return busy;
      if (useHd === hdNow) { lod = level; return false; }
      const old = entity, oldDec = dec, pose = { pos: old.getLocalPosition().clone(), rot: old.getLocalEulerAngles().clone(), enabled: old.enabled, clip: current };
      busy = (async () => {
        await build(useHd);
        if (oldDec) for (const d of Object.values(oldDec)) if (d) { d.tex.destroy(); d.mat.destroy(); }
        old.destroy();
        entity.setLocalPosition(pose.pos); entity.setLocalEulerAngles(pose.rot); entity.enabled = pose.enabled;
        if (lastLook) api.setLook(lastLook);
        if (lastIdent) api.setIdentity(lastIdent);
        if (pose.clip) api.play(pose.clip, { loop: true, blend: 0 });
        lod = level; return true;
      })().finally(() => { busy = null; });
      return busy;
    }
    const api = {

      get entity() { return entity; }, kit, get clips() { return model.clips; }, get clip() { return current; }, get lod() { return lod; }, setLod,
      has: id => model.clips.has(id),
      // play(id, { loop, blend (s), speed }): cross-fades from the current clip; replays a finished one-shot; unknown ids are ignored (returns false).
      play(id, { loop = true, blend = 0.15, speed = 1 } = {}) {
        const track = model.clips.get(id); if (!track) return false;
        if (!states.has(id)) { entity.anim.assignAnimation(id, track, undefined, speed, loop); states.add(id); if (current === null) { current = id; return true; } }
        if (current === id) { if (!loop) entity.anim.baseLayer.play(id); return true; }
        entity.anim.baseLayer.transition(id, blend); current = id; return true;
      },
      setPosition(sport, x, y, h = 0) { entity.setPosition(...worldFromSim(sport, x, y, h)); },
      setFacing(f) { entity.setEulerAngles(0, yawFromFacing(f), 0); },
      // number / name on the jersey, chest number, face plate. Cheap no-op when nothing changed or when the kit has no decal spec.
      setIdentity({ number = '', name = '', jersey = jerseyCss } = {}) {
        lastIdent = { number, name, jersey };
        if (!spec.back && !spec.front && !spec.face) return false;
        const key = `${number}|${name}|${jersey}`; if (key === decKey && dec) return true; decKey = key;
        if (!dec) { dec = { back: spec.back && makeDecal(spec.back, document.createElement('canvas')), front: spec.front && makeDecal(spec.front, document.createElement('canvas')), face: spec.face && makeDecal(spec.face, document.createElement('canvas')) }; if (dec.face) { drawFace(dec.face.cv, kit); upload(dec.face); } }
        if (dec.back) { drawBack(dec.back.cv, { number, name, jersey }); upload(dec.back); } if (dec.front) { drawFront(dec.front.cv, { number, jersey }); upload(dec.front); }
        return true;
      },
      get decals() { return !!dec; },
      // show / hide the mesh parts that use a given material (e.g. the bat 'asu_bat': only the batter holds it). Returns how many parts were found.
      setPartVisible(materialName, visible) { let n = 0; entity.findComponents('render').forEach(r => r.meshInstances.forEach(mi => { if (mi.material?.name === materialName) { mi.visible = !!visible; n++; } })); return n; },
      // Visual identity from core/char3d/factory.js: body proportions (bone scales) + skin tone. Never affects the simulation.
      setLook(identity) {
        lastLook = identity;
        const sc = boneScales(identity?.body); look = sc ? { sc, bones: Object.fromEntries(Object.keys(sc).filter(k => k !== 'root').map(k => [k, entity.findByName(k)])) } : null;
        if (look) { entity.setLocalScale(...sc.root); shaped.add(api); } else { entity.setLocalScale(1, 1, 1); shaped.delete(api); }
        if (identity?.skin) { const rgb = parseColor(identity.skin).map(v => v / 255); entity.findComponents('render').forEach(r => r.meshInstances.forEach(mi => { if (mi.material?.name === 'asu_skin') mi.material = tinted(mi.material, 'asu_skin', rgb, cloth); })); }
        return !!look;
      },
      _applyBody() { if (!look || !entity.enabled) return; for (const [k, b] of Object.entries(look.bones)) if (b) b.setLocalScale(...look.sc[k]); },
      setTeam(color, color2) { jerseyCss = color; teamCol = [color, color2]; if (dec) { decKey = ''; } const z = zoneColors(kit, color, color2); entity.findComponents('render').forEach(r => r.meshInstances.forEach(mi => { const n = mi.material?.name; /* clones keep the zone name */ if (z[n]) mi.material = tinted(mi.material, n, z[n], cloth); })); },
      dispose() { shaped.delete(api); if (dec) for (const d of Object.values(dec)) if (d) { d.tex.destroy(); d.mat.destroy(); } entity.destroy(); },
    };
    return api;
  }
  return { load, spawn, dispose() { app.off?.('prerender', onPre); shaped.clear(); clones.splice(0).forEach(m => m.destroy()); teamMats.clear(); for (const p of containers.values()) p.then(c => c.asset.unload?.()).catch(() => {}); containers.clear(); } };
}
