"""Bake the existing batting swing onto the native baseball rig in UE 5.8.
Run via UnrealEditor-Cmd.exe with -run=pythonscript and PythonScriptPlugin.
Does not modify either source asset or any asset under /Game/Athletes.
"""
import math
import unreal

BASE = "/Game/Athletes/Baseball/athlete_baseball/SkeletalMeshes/athlete_baseballmv_athletic_ready"
SOURCE = "/Game/Athletes/Football/athlete_football_hd/SkeletalMeshes/athlete_football_hdbb_swing"
DEST = "/Game/Spectator/MLB/SA_MLB_Swing"
BONES = ("hips", "spine", "head", "upper_F", "fore_F", "upper_B", "fore_B",
         "thigh_F", "shin_F", "thigh_B", "shin_B")
lib = unreal.AnimationLibrary
assets = unreal.EditorAssetLibrary

def mul(a, b):
    x, y, z, w = a
    u, v, s, t = b
    return (w*u+x*t+y*s-z*v, w*v-x*s+y*t+z*u,
            w*s+x*v-y*u+z*t, w*t-x*u-y*v-z*s)

def quat(q):
    return (q.x, q.y, q.z, q.w)

def inverse(q):
    x, y, z, w = q
    return (-x, -y, -z, w)

def norm(q):
    length = math.sqrt(sum(n*n for n in q))
    return tuple(n/length for n in q)

def pose(clip, bone, frame):
    return lib.get_bone_pose_for_frame(clip, bone, frame, False)

base = unreal.load_asset(BASE)
source = unreal.load_asset(SOURCE)
if not isinstance(base, unreal.AnimSequence) or not isinstance(source, unreal.AnimSequence):
    raise RuntimeError("Import the original athletes before baking the swing")
src_model = source.data_model_interface
base_model = base.data_model_interface
for model in (src_model, base_model):
    nodes = {str(x) for x in model.get_bone_track_names()}
    if not {name.lower() for name in BONES}.issubset({name.lower() for name in nodes}):
        raise RuntimeError(f"Rig tracks differ: {sorted(nodes)}")

# Prepare all keys before creating or changing anything in the destination.
keys = {}
frames = src_model.get_number_of_frames()
if frames < 8 or frames > 300:
    raise RuntimeError(f"Unexpected swing length: {frames}")
for bone in BONES:
    neutral = pose(source, bone, 0)
    native = pose(base, bone, 0)
    pos, rot, scale = [], [], []
    for frame in range(frames + 1):
        original = pose(source, bone, frame)
        # Transfer local rotation changes; preserve native limb lengths and scale.
        delta = mul(inverse(quat(neutral.rotation)), quat(original.rotation))
        end = max(0.0, (frame / frames - 0.78) / 0.22)
        end = end * end * (3 - 2 * end)
        swing = norm(mul(quat(native.rotation), delta))
        ready = quat(native.rotation)
        if sum(a*b for a, b in zip(swing, ready)) < 0:
            ready = tuple(-v for v in ready)
        rot.append(unreal.Quat(*norm(tuple(a * (1-end) + b * end for a,b in zip(swing, ready)))))
        # Only transfer root/pelvis travel. Limb translations stay on the target rig.
        offset = original.translation - neutral.translation if bone == "hips" else unreal.Vector()
        pos.append(native.translation + offset * (1-end))
        scale.append(native.scale3d)
    keys[bone] = (pos, rot, scale)

clip = unreal.load_asset(DEST) if assets.does_asset_exist(DEST) else assets.duplicate_asset(BASE, DEST)
if not isinstance(clip, unreal.AnimSequence) or clip.get_skeleton() != base.get_skeleton():
    raise RuntimeError("Destination must use the native Baseball skeleton")
control = clip.controller
control.open_bracket("Bake MLB batting swing", False)
try:
    control.set_frame_rate(src_model.get_frame_rate(), False)
    control.set_number_of_frames(unreal.FrameNumber(frames), False)
    for bone, tracks in keys.items():
        if not control.set_bone_track_keys(bone, *tracks, False):
            raise RuntimeError(f"Cannot set keys for {bone}")
finally:
    control.close_bracket(False)
if not assets.save_loaded_asset(clip, only_if_is_dirty=False):
    raise RuntimeError("Cannot save baked swing")
unreal.log(f"SA32_BAKE {clip.get_path_name()} {clip.get_skeleton().get_path_name()} frames={frames} bones={len(keys)}")
