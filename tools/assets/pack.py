# Turns a raw scanned model into one small file for the web: fewer triangles, 1k WebP textures,
# compressed geometry. Only color and normal maps are kept, since the comic shading ignores the rest.
# With 0 pixels only the shape is kept, for drawing the same rock far away with the near one's textures.
# Usage: blender -b --factory-startup --python tools/assets/pack.py -- in.gltf out.glb [triangles] [pixels]
import bmesh
import bpy
import sys

args = sys.argv[sys.argv.index('--') + 1:]
source, out = args[0], args[1]
triangles = int(args[2]) if len(args) > 2 else 6000
pixels = int(args[3]) if len(args) > 3 else 1024

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
before = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes)
for o in meshes:
    # Scans arrive cut along their texture seams. Weld them first, or the cuts open into cracks.
    b = bmesh.new()
    b.from_mesh(o.data)
    bmesh.ops.remove_doubles(b, verts=b.verts, dist=0.0005)
    b.to_mesh(o.data)
    b.free()
    if o.data.has_custom_normals:
        bpy.context.view_layer.objects.active = o
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    o.data.shade_smooth()
    m = o.modifiers.new('fewer', 'DECIMATE')
    m.ratio = min(1, triangles / before)
    m.use_collapse_triangulate = True

for material in bpy.data.materials:
    if not material.use_nodes:
        continue
    for node in material.node_tree.nodes:
        if node.type == 'BSDF_PRINCIPLED':
            for name in ('Metallic', 'Roughness'):
                for link in list(node.inputs[name].links):
                    material.node_tree.links.remove(link)
            node.inputs['Metallic'].default_value = 0
            node.inputs['Roughness'].default_value = 1
for image in bpy.data.images:
    if 0 < pixels < image.size[0]:
        image.scale(pixels, pixels)

bpy.ops.export_scene.gltf(
    filepath=out, export_apply=True, export_image_format='WEBP' if pixels else 'NONE', export_image_quality=80,
    export_draco_mesh_compression_enable=True, export_animations=False, export_cameras=False, export_lights=False,
)
print(f'PACKED {before} triangles down to about {min(before, triangles)}')
