# Importa os atletas de exports/anim/*.glb para /Game/Athletes/<esporte> (malha, esqueleto e animações).
# Rodar pelo editor em modo commandlet (veja IMPORT_UNREAL.bat). Reimporta por cima.
import os
import unreal

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
MODELS = {"Football": "athlete_football_hd", "Hockey": "athlete_hockey_hd", "Baseball": "athlete_baseball"}

skeletons = {}
for folder, name in MODELS.items():
    task = unreal.AssetImportTask()
    task.filename = os.path.join(ROOT, "exports", "anim", name + ".glb")
    task.destination_path = "/Game/Athletes/" + folder
    task.automated = True
    task.replace_existing = True
    task.save = True
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    registry = unreal.AssetRegistryHelpers.get_asset_registry()
    registry.scan_paths_synchronous([task.destination_path], True)
    counts = {}
    for data in registry.get_assets_by_path(task.destination_path, True):
        kind = str(data.asset_class_path.asset_name)
        counts[kind] = counts.get(kind, 0) + 1
        if kind in ("SkeletalMesh", "Skeleton"):
            unreal.log("SAIMPORT %s %s" % (kind, data.package_name))
        if kind == "Skeleton":
            skeletons[folder] = data.get_asset()
    unreal.log("SAIMPORT %s %s" % (folder, counts))

# o atleta de beisebol usa os clipes de arremesso/rebatida do de futebol (mesmos ossos)
if "Baseball" in skeletons and "Football" in skeletons:
    skeletons["Baseball"].add_compatible_skeleton(skeletons["Football"])
unreal.EditorAssetLibrary.save_directory("/Game/Athletes", only_if_is_dirty=False, recursive=True)
unreal.log("SAIMPORT done")
