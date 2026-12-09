"""Import only the authored NHL bowl bay to /Game/Scenery/NHL, leaving athletes untouched."""
from pathlib import Path
import unreal

ROOT = Path(__file__).resolve().parents[2]
DEST = "/Game/Scenery/NHL"
SRC = ROOT / "unreal" / "assets" / "NHLBowlBay.glb"

task = unreal.AssetImportTask()
task.filename = str(SRC)
task.destination_path = DEST
task.automated = True
task.replace_existing = True
task.save = True
unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
meshes = [obj for obj in task.get_objects() if isinstance(obj, unreal.StaticMesh)]
if len(meshes) != 1:
    raise RuntimeError(f"expected one stand bay mesh, got {len(meshes)}")
mesh = meshes[0]
bounds = mesh.get_bounding_box()
extent = bounds.max - bounds.min
unreal.log(f"SA_NHL_BOWL_IMPORTED {mesh.get_path_name()} bounds_cm={extent} min={bounds.min} max={bounds.max}")
if not (1490 < extent.x < 1510 and 640 < extent.y < 660 and 320 < extent.z < 345 and -660 < bounds.min.y < -640 and abs(bounds.max.y) < 1):
    raise RuntimeError(f"unexpected stand bounds in centimeters: {extent}")
if not unreal.EditorAssetLibrary.save_directory(DEST + "/NHLBowlBay", only_if_is_dirty=False, recursive=True):
    raise RuntimeError("failed to save stand and material assets")
