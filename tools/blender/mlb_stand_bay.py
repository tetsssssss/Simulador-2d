"""Build the original MLB ballpark stand bay. Run with Blender 5.2 --background --python-exit-code 1 --python this_file."""
from pathlib import Path
import bpy

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "unreal" / "assets" / "MLBStandBay.glb"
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
    material("BallparkConcrete", (0.18, 0.23, 0.28), 0.88),
    material("BallparkSeatGreen", (0.025, 0.12, 0.065), 0.73),
    material("BallparkSeatSand", (0.34, 0.25, 0.12), 0.71),
    material("BallparkRail", (0.49, 0.53, 0.56), 0.62),
    material("BallparkAisleEdge", (0.70, 0.51, 0.19), 0.78),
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

# Front edge is +Y zero; the bay rises away (Blender +Y), 15.10 m repeat pitch.
box((0, 0.25, 0.12), (15., 0.50, 0.24), 0)
for row in range(8):
    start, top = 0.50 + row * 0.84, 0.40 + row * 0.38
    for side in (-1, 1):
        box((side * 4.12, start + 0.42, top / 2), (6.76, 0.84, top), 0)
        for seat in range(11):
            x = side * (1.08 + seat * 0.59)
            color = 2 if row in (2, 6) or (row + seat * 3) % 13 == 0 else 1
            box((x, start + 0.49, top + 0.32), (0.45, 0.39, 0.09), color)
            box((x, start + 0.65, top + 0.52), (0.45, 0.078, 0.40), color)
    for step in range(2):
        h = top - 0.18 + step * 0.18
        box((0, start + (step + 0.5) * 0.42, h / 2), (1.48, 0.42, h), 0)
        box((0, start + step * 0.42 + 0.033, h + 0.008), (1.36, 0.05, 0.016), 4)
    for side in (-1, 1):
        box((side * 7.43, start + 0.42, top + 0.43), (0.055, 0.055, 0.86), 3)
        box((side * 7.43, start + 0.42, top + 0.84), (0.055, 0.78, 0.055), 3)
# Rear concourse and open portal behind the central stairs.
box((0, 7.70, 1.53), (15., 0.96, 3.06), 0)
for side in (-1, 1):
    box((side * 4.16, 8.11, 3.46), (6.68, 0.12, 0.84), 0)
    box((side * 0.89, 8.10, 3.55), (0.16, 0.15, 1.02), 3)
box((0, 8.10, 4.08), (1.94, 0.15, 0.16), 3)

mesh = bpy.data.meshes.new("MLBStandBayMesh")
mesh.from_pydata(vertices, [], faces)
mesh.update()
for mat in mats:
    mesh.materials.append(mat)
for polygon, slot in zip(mesh.polygons, slots):
    polygon.material_index = slot
obj = bpy.data.objects.new("MLBStandBay", mesh)
scene.collection.objects.link(obj)
obj.select_set(True)
bpy.context.view_layer.objects.active = obj
bpy.context.view_layer.update()
assert len(mesh.polygons) == len(slots)
print("SA_MLB_BAY", bpy.app.version_string, tuple(round(d, 3) for d in obj.dimensions), len(vertices), len(faces), flush=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", use_selection=True)
print("SA_MLB_BAY_EXPORTED", OUT.stat().st_size, flush=True)
