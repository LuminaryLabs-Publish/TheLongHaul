"""Run after node tools/blender/truck_reference.mjs > truck.json."""
import bpy, json, math, os
from mathutils import Matrix, Vector
with open('truck.json') as stream:
    data=json.load(stream)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
axis=Matrix.Rotation(math.pi/2,4,'X')
meshes=[]
colors={}
for source in data['meshes']:
    mesh=bpy.data.meshes.new('Truck')
    xyz=source['positions']
    idx=source['indices'] or list(range(len(xyz)//3))
    mesh.from_pydata(list(zip(*[iter(xyz)]*3)),[],list(zip(*[iter(idx)]*3)))
    key=tuple(source['color'])
    if key not in colors:
        mat=bpy.data.materials.new('Enamel')
        mat.diffuse_color=(*key,1)
        mat.roughness=.52
        colors[key]=mat
    mesh.materials.append(colors[key])
    meshes.append(mesh)
for item in data['parts']:
    ob=bpy.data.objects.new(item['name'],meshes[item['mesh']])
    scene.collection.objects.link(ob)
    ob.matrix_world=axis@Matrix(list(zip(*[iter(item['matrix'])]*4))).transposed()
for wheel in data['wheels']:
    marker=bpy.data.objects.new(wheel['name'],None)
    scene.collection.objects.link(marker)
    marker.location=axis@Vector(wheel['center'])
    marker.empty_display_size=.15
assert len(data['wheels'])==6
scene.world=bpy.data.worlds.new('Day')
scene.world.color=(.56,.68,.86)
scene.render.engine='CYCLES'
scene.cycles.samples=12
scene.cycles.use_denoising=False
scene.render.resolution_x=960
scene.render.resolution_y=540
scene.render.resolution_percentage=100
bpy.ops.object.light_add(type='SUN',rotation=(.87,-.42,.1))
bpy.context.object.data.energy=3.1
bpy.context.object.data.color=(1,.82,.65)
bpy.ops.object.camera_add(location=(-10,-13,6))
scene.camera=bpy.context.object
scene.camera.rotation_euler=(Vector((0,0,2))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.lens=43
scene.render.filepath=os.path.abspath('truck.png')
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('truck.blend'))
bpy.ops.render.render(write_still=True)
