# Audit every athlete/prop GLB: triangles, skin/bones, animations, materials, UVs, textures, bbox height.
# Usage: python3 tools/blender/audit_models.py > docs/char3d/audit.json
import bpy, json, glob, os, sys
out = []
files = sorted(glob.glob('assets/models/meshy/*.glb') + glob.glob('assets/models3d/*.glb') + glob.glob('exports/anim/*.glb') + glob.glob('exports/props/*.glb'))
for f in files:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f)
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    arms = [o for o in bpy.context.scene.objects if o.type == 'ARMATURE']
    tris = 0; uv = 0; zmin = 1e9; zmax = -1e9
    for o in meshes:
        me = o.data; me.calc_loop_triangles(); tris += len(me.loop_triangles); uv += len(me.uv_layers) > 0
        for v in o.bound_box:
            w = o.matrix_world @ __import__('mathutils').Vector(v); zmin = min(zmin, w.z); zmax = max(zmax, w.z)
    mats = sorted({m.name for o in meshes for m in o.data.materials if m})
    imgs = [i.name for i in bpy.data.images]
    out.append({ 'file': f, 'kb': os.path.getsize(f) // 1024, 'meshes': len(meshes), 'tris': tris, 'uvMeshes': uv,
      'bones': sum(len(a.data.bones) for a in arms), 'actions': len(bpy.data.actions), 'materials': mats[:12], 'textures': len(imgs),
      'shapeKeys': sum(len(o.data.shape_keys.key_blocks) if o.data.shape_keys else 0 for o in meshes), 'height': round(zmax - zmin, 3) if meshes else 0 })
print(json.dumps(out, indent=1))
