"""Blender 4.3+. Import et contrôle des instantanés montés de l'atelier."""
from pathlib import Path
import math
import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[2] / "build/crew"
for role in ("driver", "gunner", "loader", "commander"):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    bpy.ops.import_scene.gltf(filepath=str(OUT / (role + ".glb")))
    meshes = [obj for obj in bpy.context.scene.objects if obj.type == "MESH"]
    assert len(meshes) > 20
    # Matériaux et images restent modifiables sans accès au dossier source.
    bpy.ops.file.pack_all()
    assert all(im.packed_file for im in bpy.data.images if im.source == "FILE")
    for obj in meshes:
        assert all(math.isfinite(x) for v in obj.data.vertices for x in v.co)
    keys = {k.name for m in bpy.data.meshes if m.shape_keys
            for k in m.shape_keys.key_blocks}
    assert {"Stand", "Pedals", "Blink", "Speech"} <= keys, keys
    # Placer l'origine verticale sur le point bas, sans altérer la pose.
    graph = bpy.context.evaluated_depsgraph_get()
    bottom = min((o.matrix_world @ Vector(v)).z for m in meshes
                 for o in [m.evaluated_get(graph)] for v in o.bound_box)
    for root in [o for o in bpy.context.scene.objects if not o.parent]:
        root.location.z -= bottom
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            view = area.spaces.active.region_3d
            view.view_location = (0, 0, .66)
            view.view_distance = 2.25
            area.spaces.active.shading.color_type = "TEXTURE"
            area.spaces.active.overlay.show_overlays = False
    bpy.ops.object.select_all(action="DESELECT")
    path = str(OUT / (role + ".blend"))
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
    bpy.ops.wm.open_mainfile(filepath=path)
    assert len([obj for obj in bpy.context.scene.objects if obj.type == "MESH"]) == len(meshes)
    assert not any(im.source == "FILE" and not im.packed_file for im in bpy.data.images)
    print("READBACK", role, len(meshes), "meshes", len(bpy.data.images), "images", sorted(keys))
