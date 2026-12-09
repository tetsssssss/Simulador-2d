"""Import only the authored MLB bowl bay to /Game/Scenery/MLB, leaving athletes untouched."""
from pathlib import Path
import unreal

ROOT = Path(__file__).resolve().parents[2]
DEST = "/Game/Scenery/MLB"
SRC = ROOT / "unreal" / "assets" / "MLBStandBay.glb"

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
unreal.log(f"SA_MLB_STAND_IMPORTED {mesh.get_path_name()} bounds_cm={extent} min={bounds.min} max={bounds.max}")
if not (1490 < extent.x < 1510 and 810 < extent.y < 830 and 410 < extent.z < 425 and -830 < bounds.min.y < -810 and abs(bounds.max.y) < 1):
    raise RuntimeError(f"unexpected stand bounds in centimeters: {extent}")
if not unreal.EditorAssetLibrary.save_directory(DEST + "/MLBStandBay", only_if_is_dirty=False, recursive=True):
    raise RuntimeError("failed to save stand and material assets")
