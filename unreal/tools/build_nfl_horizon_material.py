"""Rebuild the original NFL background material only, in Unreal Editor 5.8."""
import unreal

folder = "/Game/Scenery/NFL/Exterior"
name = "M_SA_NFL_Horizon"
path = f"{folder}/{name}"
unreal.EditorAssetLibrary.make_directory(folder)
mat = unreal.EditorAssetLibrary.load_asset(path) if unreal.EditorAssetLibrary.does_asset_exist(path) else None
if not mat:
    mat = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, folder, unreal.Material, unreal.MaterialFactoryNew())
if not mat:
    raise RuntimeError("Could not create " + path)

mat.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_UNLIT)
mat.set_editor_property("two_sided", True)
# This painted background is not the global real-time sky-light source.
mat.set_editor_property("is_sky", False)
graph = unreal.MaterialEditingLibrary
graph.delete_all_material_expressions(mat)
view = graph.create_material_expression(mat, unreal.MaterialExpressionCameraVectorWS, -600, 0)
gradient = graph.create_material_expression(mat, unreal.MaterialExpressionCustom, -315, 0)
direction = unreal.CustomInput()
direction.set_editor_property("input_name", "ViewToCamera")
gradient.set_editor_property("inputs", [direction])
gradient.set_editor_property("output_type", unreal.CustomMaterialOutputType.CMOT_FLOAT3)
gradient.set_editor_property("description", "Original broadcast sky gradient")
gradient.set_editor_property("code", """
float3 v = -normalize(ViewToCamera);
float elevation = saturate(v.z * 2.9 + 0.21);
float3 horizon = float3(0.33, 0.48, 0.58);
float3 upper = float3(0.075, 0.23, 0.44);
float mist = smoothstep(0.32, 0.83,
    sin(v.x * 11.0 + v.z * 27.0) * 0.52 + sin(v.y * 9.0 + v.z * 48.0) * 0.32);
float cloud = mist * smoothstep(-0.03, 0.22, v.z) * (1.0 - smoothstep(0.20, 0.72, v.z)) * 0.22;
return lerp(lerp(horizon, upper, elevation), float3(0.58, 0.65, 0.70), cloud);
""")
if not graph.connect_material_expressions(view, "", gradient, "ViewToCamera"):
    raise RuntimeError("Could not connect sky view direction")
if not graph.connect_material_property(gradient, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR):
    raise RuntimeError("Could not connect sky color")
graph.recompile_material(mat)
if not unreal.EditorAssetLibrary.save_loaded_asset(mat, False):
    raise RuntimeError("Could not save " + path)
unreal.log("SA_NFL_HORIZON_MATERIAL_SAVED " + path)
