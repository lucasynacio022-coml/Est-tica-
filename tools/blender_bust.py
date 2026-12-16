"""Blender (4.x) script: OBJ from build_head.py -> smoothed bust GLB.

blender -b -P tools/blender_bust.py -- dev/head_raw.obj assets/models/bust.glb
"""
import sys

import bmesh
import bpy

src, dst = sys.argv[sys.argv.index("--") + 1:][:2]
CUT_Z = 4.75  # MakeHuman units (dm): keep neck and the start of the shoulders

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.wm.obj_import(filepath=src, use_split_groups=True)

keep = []
for ob in list(bpy.context.scene.objects):
    name = ob.name
    if name.startswith("helper-hair") or "teeth" in name or "eyelashes-1" in name:
        bpy.data.objects.remove(ob)
        continue
    if name.startswith("body"):
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        mw = ob.matrix_world
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if (mw @ v.co).z < CUT_Z], context="VERTS")
        bm.to_mesh(ob.data)
        bm.free()
        ob.name = "skin"
        mod = ob.modifiers.new("subd", "SUBSURF")
        mod.levels = mod.render_levels = 2
        mod.boundary_smooth = "PRESERVE_CORNERS"
    elif "eyelashes" in name:
        ob.name = "lashes_" + name.split("-")[1] + name[-1]
    elif "eye" in name:
        ob.name = "eye_" + name.split("-")[1]
        mod = ob.modifiers.new("subd", "SUBSURF")
        mod.levels = mod.render_levels = 2
    keep.append(ob)

for ob in keep:
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    for m in list(ob.modifiers):
        bpy.ops.object.modifier_apply(modifier=m.name)
    ob.select_set(False)
    for p in ob.data.polygons:
        p.use_smooth = True

# Bake ambient occlusion into vertex colours (Cycles, CPU) for soft contact shadows.
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.samples = int(__import__("os").environ.get("AO_SAMPLES", "128"))
scene.cycles.device = "CPU"
if scene.world is None:
    scene.world = bpy.data.worlds.new("w")
scene.world.light_settings.distance = 0.35  # dm
for ob in keep:
    if not ob.name.startswith(("skin", "eye")):
        continue
    ob.data.color_attributes.new("ao", "BYTE_COLOR", "POINT")
    ob.data.color_attributes.active_color = ob.data.color_attributes["ao"]
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.bake(type="AO", target="VERTEX_COLORS")
    print("baked", ob.name)

lashes = [o for o in keep if o.name.startswith("lashes")]
bpy.ops.object.select_all(action="DESELECT")
for o in lashes:
    o.select_set(True)
bpy.context.view_layer.objects.active = lashes[0]
bpy.ops.object.join()
lashes[0].name = "lashes"
keep = list(bpy.context.scene.objects)
bpy.ops.object.select_all(action="DESELECT")

for ob in keep:
    ob.scale = ob.scale * 0.1
    ob.select_set(True)
bpy.context.view_layer.objects.active = keep[0]
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

bpy.ops.export_scene.gltf(
    filepath=dst, export_format="GLB", use_selection=True, export_apply=True,
    export_normals=True, export_texcoords=False, export_materials="NONE",
    export_tangents=False, export_colors=True,
)
for ob in keep:
    print("OBJ", ob.name, len(ob.data.vertices))
