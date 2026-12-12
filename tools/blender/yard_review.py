import bpy,os
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.abspath('assets/freight-terminal/terminal-yard.glb'))
bpy.ops.object.select_all(action="DESELECT")
bpy.ops.import_scene.gltf(filepath=os.path.abspath("assets/freight-terminal/dock.glb"))
for part in bpy.context.selected_objects:
    part.rotation_mode="XYZ"
    part.rotation_euler.z=3.141592653589793
    part.location=(-90.7,-42.30,.12)
    part.scale=(.83,1,1.875)
s=bpy.context.scene
s.world=bpy.data.worlds.new('Sky')
s.world.color=(.56,.68,.86)
s.render.engine='CYCLES'
s.cycles.samples=10
s.cycles.use_denoising=False
s.render.resolution_x=900
s.render.resolution_y=480
s.render.resolution_percentage=100
bpy.ops.object.light_add(type='SUN')
l=bpy.context.object
l.rotation_euler=(-.93,-.39,-.15)
l.data.energy=3.4
l.data.color=(1,.79,.59)
bpy.ops.object.camera_add(location=(-86,-32,3.5))
s.camera=bpy.context.object
s.camera.rotation_euler=(Vector((-90.7,-45,2.35))-s.camera.location).to_track_quat('-Z','Y').to_euler()
s.camera.data.lens=25
s.render.filepath=os.path.abspath('yard-review.png')
bpy.ops.render.render(write_still=True)
