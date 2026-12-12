"""Blender art study. Run from the repository with the truck.blend path after --."""
import bpy, os, sys, math
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
base='assets/freight-terminal/'
bpy.ops.import_scene.gltf(filepath=os.path.abspath(base+'terminal-yard.glb'))
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.import_scene.gltf(filepath=os.path.abspath(base+'dock.glb'))
for part in bpy.context.selected_objects:
    part.rotation_mode='XYZ'
    part.rotation_euler.z=math.pi
    part.location=(-90.7,-42.30,.12)
    part.scale=(.83,1,1.875)
path=os.path.abspath(sys.argv[sys.argv.index('--')+1])
with bpy.data.libraries.load(path) as (src,dest):
    dest.objects=src.objects
s=bpy.context.scene
truck=bpy.data.objects.new('Truck reference',None)
s.collection.objects.link(truck)
for item in dest.objects:
    if item.type not in ('MESH','EMPTY'): continue
    s.collection.objects.link(item)
    item.parent=truck
bpy.context.view_layer.update()
low=min((ob.matrix_world@Vector(c)).z for ob in truck.children if ob.type=='MESH' for c in ob.bound_box)
truck.rotation_euler.z=math.pi
truck.location=(-90.7,-35.5,.12-low)
s.world=bpy.data.worlds.new('Open sky')
s.world.color=(.42,.54,.72)
s.render.engine='CYCLES'
s.cycles.samples=24
s.cycles.use_denoising=False
s.render.resolution_x=1280
s.render.resolution_y=720
s.render.resolution_percentage=100
bpy.ops.object.light_add(type='SUN',rotation=(-1,-.46,-.1))
sun=bpy.context.object
sun.data.energy=4.1
sun.data.color=(1,.76,.53)
sun.data.angle=.09
bpy.ops.object.camera_add(location=(-96,-23,3.1))
s.camera=bpy.context.object
s.camera.rotation_euler=(Vector((-90.7,-35.5,2.25))-s.camera.location).to_track_quat('-Z','Y').to_euler()
s.camera.data.lens=38
s.render.filepath=os.path.join(os.path.dirname(path),'terminal-study.png')
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(os.path.dirname(path),'terminal-study.blend'))
bpy.ops.render.render(write_still=True)
