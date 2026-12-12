"""Run in Blender on the Kit-generated dock.blend, using --python-exit-code 1."""
from pathlib import Path
import bpy
from mathutils import Vector

out = Path(bpy.data.filepath).parent
colors = {'Inset':(.095,.13,.15), 'Hinge':(.31,.34,.33), 'Reflector':(.95,.116,.018),
          'Concrete':(.37,.36,.32), 'Steel':(.046,.071,.088),
          'Rubber':(.014,.017,.019), 'Fastener':(.42,.47,.51), 'Paint':(.94,.49,.026)}
for name, rgb in colors.items():
    mat = bpy.data.materials.new('Dock.'+name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = (*rgb,1)
    shader.inputs['Metallic'].default_value = .78 if name in ('Steel','Fastener') else 0
    shader.inputs['Roughness'].default_value = .43 if name in ('Steel','Fastener') else .79
objects = list(bpy.context.scene.objects)
assert len(objects)==40
assert abs(bpy.data.objects['Concrete'].location.z-.55)<.001
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
for ob in objects:
    kind = ob.name.split('_')[0]
    if kind == 'Plate': kind = 'Steel'
    ob.data.materials.clear()
    ob.data.materials.append(bpy.data.materials['Dock.'+kind])
    bevel = ob.modifiers.new('Edge radius','BEVEL')
    bevel.width = {'Concrete':.022,'Rubber':.009,'Paint':.001}.get(kind,.004)
    bevel.segments = 2 if kind in ('Rubber','Concrete') else 1
    bevel.harden_normals = True
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=8
scene.cycles.use_denoising=False
scene.render.resolution_x=960
scene.render.resolution_y=540
scene.render.resolution_percentage=100
scene.world = bpy.data.worlds.new('Soft sky')
scene.world.color=(.36,.42,.51)
bpy.ops.object.camera_add(location=(3,-7,3.7))
scene.camera=bpy.context.object
scene.camera.rotation_euler=(Vector((0,0,.45))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.light_add(type='AREA',location=(-2,-3,5))
lamp=bpy.context.object
lamp.data.energy=800
lamp.data.shape='DISK'
lamp.data.size=4
lamp.rotation_euler=(Vector((0,0,.5))-lamp.location).to_track_quat('-Z','Y').to_euler()
scene.render.filepath=str(out/'dock.png')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'source.blend'))
bpy.ops.object.select_all(action="DESELECT")
for ob in objects: ob.select_set(True)
bpy.context.view_layer.objects.active = objects[0]
bpy.ops.object.transform_apply(location=True,rotation=False,scale=False)
bpy.ops.export_scene.gltf(filepath=str(out/'dock.glb'),export_apply=True,export_format='GLB')
bpy.ops.render.render(write_still=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(out/'dock.glb'))
assert len(bpy.context.scene.objects)==40
for ob in bpy.context.scene.objects:
    assert ob.type=='MESH' and len(ob.data.materials)==1
assert abs(bpy.data.objects['Concrete'].dimensions.x-5)<.001
print('Reimport passed')
