"""Build the original NFL stand bay. Run with Blender 5.2 --background --python-exit-code 1 --python this_file."""
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "unreal" / "assets" / "NFLStandBay.glb"
OUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1.0

def material(name, color, roughness):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    return mat

mats = [
    material("BayConcrete", (0.24, 0.28, 0.32), 0.86),
    material("BaySeatNavy", (0.035, 0.085, 0.17), 0.72),
    material("BaySeatBlue", (0.055, 0.16, 0.26), 0.72),
    material("BayRailMatt", (0.42, 0.47, 0.51), 0.56),
    material("BayStairEdge", (0.57, 0.56, 0.43), 0.8),
]
vertices, faces, slots = [], [], []
cube_faces = [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]

def box(center, size, slot):
    x, y, z = center
    dx, dy, dz = (v / 2 for v in size)
    start = len(vertices)
    vertices.extend((x + sx * dx, y + sy * dy, z + sz * dz)
                    for sx, sy, sz in [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),
                                       (-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)])
    faces.extend(tuple(start + i for i in face) for face in cube_faces)
    slots.extend([slot] * len(cube_faces))

# Origin at the center of the front edge. The bay fits 23.2 m along the sideline.
for row in range(5):
    start, top = row * 1.52, 0.32 + row * 0.54
    for side in (-1, 1):
        box((side * 6.20, start + 0.76, top / 2), (10.7, 1.51, top), 0)
        for seat in range(15):
            x = side * (1.20 + seat * 0.690)
            box((x, start + 0.89, top + 0.25), (0.60, 0.64, 0.10), 1 + row % 2)
            box((x, start + 1.17, top + 0.52), (0.60, 0.12, 0.49), 1 + row % 2)
    # Three shallow risers between each pair of seating rows; keep the central 1.5 m aisle clear.
    for step in range(3):
        h = top - 0.36 + step * 0.18 if row else 0.12 + step * 0.10
        box((0, start + (step + 0.5) * (1.52 / 3), h / 2), (1.68, 1.52 / 3, h), 0)
        box((0, start + step * (1.52 / 3) + 0.035, h + 0.007), (1.50, 0.045, 0.012), 4)
    for side in (-1, 1):
        box((side * 11.50, start + 0.80, top + 0.49), (0.065, 0.065, 0.98), 3)
        box((side * 11.50, start + 0.80, top + 0.97), (0.06, 1.24, 0.06), 3)
box((0, 7.68, 2.86), (23.1, 0.16, 0.78), 0)

mesh = bpy.data.meshes.new("NFLStandBayMesh")
mesh.from_pydata(vertices, [], faces)
mesh.update()
for mat in mats:
    mesh.materials.append(mat)
for polygon, slot in zip(mesh.polygons, slots):
    polygon.material_index = slot
obj = bpy.data.objects.new("NFLStandBay", mesh)
scene.collection.objects.link(obj)
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
bpy.context.view_layer.update()
assert len(mesh.polygons) == len(slots)
print("SA_BAY", bpy.app.version_string, tuple(round(d, 3) for d in obj.dimensions), len(vertices), len(faces), flush=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", use_selection=True)
print("SA_BAY_EXPORTED", OUT.stat().st_size, flush=True)
