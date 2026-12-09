"""Import only the authored NFL stand bay to /Game/Scenery/NFL, leaving athletes untouched."""
from pathlib import Path
import unreal

ROOT = Path(__file__).resolve().parents[2]
DEST = "/Game/Scenery/NFL"
SRC = ROOT / "unreal" / "assets" / "NFLStandBay.glb"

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
unreal.log(f"SA_STAND_IMPORTED {mesh.get_path_name()} bounds_cm={extent} min={bounds.min} max={bounds.max}")
if not (2290 < extent.x < 2340 and 750 < extent.y < 810 and 295 < extent.z < 370):
    raise RuntimeError(f"unexpected stand bounds in centimeters: {extent}")
if not unreal.EditorAssetLibrary.save_directory(DEST, only_if_is_dirty=False, recursive=True):
    raise RuntimeError("failed to save stand and material assets")
