"""Create the original low-opacity Unreal material used only by the NHL rink."""
import unreal

folder = "/Game/Scenery/NHL"
name = "M_NHL_RinkGlass"
path = f"{folder}/{name}"
edit = unreal.MaterialEditingLibrary
material = unreal.EditorAssetLibrary.load_asset(path) if unreal.EditorAssetLibrary.does_asset_exist(path) else None
if material is None:
    material = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, folder, unreal.Material, unreal.MaterialFactoryNew())
if not isinstance(material, unreal.Material):
    raise RuntimeError("Could not create the NHL glass material")
edit.delete_all_material_expressions(material)
material.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
material.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_UNLIT)
material.set_editor_property("two_sided", True)
tint = edit.create_material_expression(material, unreal.MaterialExpressionConstant3Vector, -350, 0)
tint.set_editor_property("constant", unreal.LinearColor(0.25, 0.48, 0.64, 1.0))
opacity = edit.create_material_expression(material, unreal.MaterialExpressionConstant, -350, 140)
opacity.set_editor_property("r", 0.10)
edit.connect_material_property(tint, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)
edit.connect_material_property(opacity, "", unreal.MaterialProperty.MP_OPACITY)
edit.recompile_material(material)
if not unreal.EditorAssetLibrary.save_loaded_asset(material, False):
    raise RuntimeError("Could not save the NHL glass material")
unreal.log(f"SA_NHL_GLASS_CREATED {material.get_path_name()} opacity=0.10")
