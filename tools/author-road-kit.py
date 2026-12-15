"""Run from repository root using blender -b -t 2 -P tools/author-road-kit.py -- /output/road.blend"""
import bpy, math, json, sys
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
palette={'ink':(0x16273b,.36,.25),'steel':(0xbad1ce,.32,.64),'ivory':(0xffefd0,.49,.1),'honey':(0xffaa27,.27,.27),'scarlet':(0xd43125,.41,.34)}
parts={}
def cube(name,color,x,y,z,w,h,d,angle=0,r=.025):
    # The cab has a raised sleeper backplate that ends at local z=-0.27.
    if name in ('falcon.cowl','falcon.feather','falcon.tip','falcon.crest','falcon.sun'):
        z-=.34
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,-z,y))
    o=bpy.context.object
    o.name=name
    o.dimensions=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.rotation_euler.y=-math.radians(angle)
    bevel=o.modifiers.new('Enamel edge','BEVEL')
    bevel.width=min(r,w*.22,h*.22,d*.22)
    bevel.segments=1
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    mat=bpy.data.materials.get(color)
    if not mat:
        mat=bpy.data.materials.new(color)
        c,mat.roughness,mat.metallic=palette[color]
        mat.diffuse_color=[((c>>i&255)/255)**2.2 for i in (16,8,0)]+[1]
    o.data.materials.append(mat)
    parts.setdefault(name.split('.')[0],{}).setdefault(color,[]).append(o)
cube('falcon.cowl','ink',0,3.56,.067,2.4,1.42,.24,r=.09)
for side in [-1,1]:
    for i in range(3):
        cube('falcon.feather','ivory',side*(.71-.06*i),3.9-.23*i,-.086,.85-.13*i,.128,.078,side*12)
    cube('falcon.tip','steel',side*1.12,3.56,-.066,.065,1.22,.07)
    cube('falcon.rail','ink',side*1.14,4.9,1.3,.11,.28,1.94)
    cube('falcon.strip','ivory',side*1.65,4.85,1.3,.08,.13,2)
    for j in range(3):
        cube('falcon.skirt','honey',side*(.44+.355*j),1.15,-4.63,.16,.25,.055,side*35)
cube('falcon.crest','scarlet',0,3.55,-.13,.83,.83,.1,45)
cube('falcon.sun','honey',0,3.55,-.21,.61,.61,.09,45)
cube('falcon.bar','steel',0,5,.56,2.69,.16,.35)
for i in range(-2,3):
    cube('falcon.lamp','honey',i*.51,5.115,.55,.34,.19,.38)
cube('beacon.boot','ink',0,.4,0,.93,.82,1)
cube('beacon.tower','steel',0,3,0,.61,5.6,.62)
cube('beacon.face','ink',0,3,-.32,.55,5,.06)
for i in range(7): cube('beacon.stripe','honey',0,1.2+.51*i,-.38,.56,.25,.07,-26)
cube('beacon.crown','ink',0,5.6,0,1,.47,1)
cube('beacon.light','honey',0,6,0,.81,.48,.8,r=.09)
# Each freight silhouette fits the same deck. Pivot is the centre of the pallet.
palette.update(glass=(0x18bcda,.21,.28),cedar=(0xa5482c,.96,0),sand=(0xf59252,.92,0),rust=(0x772933,.87,0),blue=(0x276696,.4,.31))
def cone(tag,color,x,y,z,r,top,height,n=12,axis=False):
    bpy.ops.mesh.primitive_cone_add(vertices=n,radius1=r,radius2=top,depth=height,location=(x,-z,y),rotation=(math.pi/2 if axis else 0,0,0))
    obj=bpy.context.object
    obj.name=tag
    if not bpy.data.materials.get(color):
        mat=bpy.data.materials.new(color)
        c,mat.roughness,mat.metallic=palette[color]
        mat.diffuse_color=[((c>>i&255)/255)**2.2 for i in (16,8,0)]+[1]
    obj.data.materials.append(bpy.data.materials[color])
    parts.setdefault(tag.split('.')[0],{}).setdefault(color,[]).append(obj)
for freight in ('standard','fragile','heavy','hazardous','unstable'):
    cube(freight+'.pallet','cedar',0,.105,0,3.18,.21,3.12)
    for x in [-1,0,1]:cube(freight+'.skid','ivory',x,.107,-1.56,.53,.13,.05)
for side in (-1,1):
    for j in range(2):
        cube('standard.case','honey',side*.74,.71+j,0,1.45,.98,2.88,r=.07)
        cube('standard.cord','ink',side*1.04,1.23,0,.14,2.08,2.94)
        cube('standard.band','scarlet',0,.9+j,0,3,.105,2.95)
    cube('standard.arrow','ivory',side*.22,1.75,-1.51,.64,.18,.1,-38*side)
    cube('fragile.glass','glass',side*.85,1.52,0,.66,2.58,2.8,18*side)
    for i in range(3):cube('fragile.frame','ivory',side*(.65+i*.23),1.51,-1.42,.073,2.59,.1,18*side)
    cube('fragile.rack','ink',side*.46,1.52,0,.12,2.8,2.97,18*side)
    for j in (-1,1):
        for rad,y,h,col in [(.7,1.26,2.08,'scarlet'),(.725,.46,.17,'ink'),(.73,1.2,.34,'honey'),(.727,2,.17,'ink'),(.64,2.31,.08,'steel')]:
            cone('hazardous.drum',col,side*.75,y,j*.75,rad,rad,h)
    cube('heavy.chock','honey',side*1.05,.48,0,.65,.5,2.9)
    for i in range(3):
        cube('unstable.trunk',['blue','honey','scarlet'][i],side*.72+.08*(i%2),.62+i*.84,0,1.39,.8,2.98-.24*i,r=.08)
        cube('unstable.latch','ivory',side*.72,.68+i*.84,-1.52+.12*i,.42,.18,.1)
    cube('unstable.cord','ink',side*1.1,1.47,0,.14,2.57,3.04)
for i,r in enumerate([1.25,1.13,1.1,.96,.93,.79,.75,.52,.39]):
    cone('heavy.coil',['steel','ink'][i%2] if i!=8 else 'ink',0,1.48,0,r,r,2.74+.026*i,20,True)
cube('hazardous.warning','ink',0,1.23,-1.52,.96,.96,.11,45)
cube('hazardous.triangle','honey',0,1.23,-1.59,.77,.77,.05,45)
cube('hazardous.mark','ink',0,1.31,-1.64,.14,.42,.07)
cube('hazardous.dot','ink',0,.96,-1.64,.14,.12,.07)
cube('license.plaque','ink',0,1.64,-4.66,1.84,.57,.1)
for i in range(-1,2):cube('license.star','honey',i*.56,1.64,-4.75,.31,.31,.09,45)
for x,h,r in [(0,54,19),(-18,35,9),(14,22,11)]:
    for base,top,a,b,col in [(-.5,.22,1.63,1,'cedar'),(.22,.29,1,.83,'sand'),(.29,.8,.83,.72,'cedar'),(.8,.84,.72,.72,'sand'),(.84,.94,.72,.71,'rust'),(.94,1,.77,.67,'sand')]:
        cone('mesa.butte',col,x,(top+base)*h/2,0,a*r,b*r,(top-base)*h,7)
cube('mill.house','scarlet',0,3,0,20,19,23)
cube('mill.shadow','rust',0,-4,0,21,12,24)
cube('mill.stack','cedar',6,15,6,3,26,3)
for side in (-1,1):
    cube('mill.gable','ivory',side*5.03,13.87,0,12,.94,25,-22*side)
    cube('mill.door','ink',0,3,side*11.6,7,8,.34)
    for cross in (-1,1):cube('mill.trim','ivory',0,3,side*11.88,.6,10,.2,38*cross)
    for k in (-1,1):
        cube('mill.window','ivory',k*6.5,8,side*11.6,3,4,.28)
        cube('mill.pane','blue',k*6.5,8,side*11.79,2.5,3.45,.16)
    for x in (-9,-3,3,9):cube('mill.side','ivory',10.1*side,7,x,.3,4,3)
for x in (-11,0,11):
    cone('silo.hopper','steel',x,5,0,5,5,32)
    cone('silo.cap','scarlet',x,23,0,5.6,.41,4)
    for y in (6,15,19.5):cone('silo.ring','ink',x,y,0,5.1,5.1,.68)
cube('silo.elevator','ivory',0,11,7,6,40,7)
cube('silo.conveyor','honey',0,25,2,27,1.5,3)
cube('silo.hatch','blue',0,28,7,6.3,3.5,7.3)


# Replaceable side plates with recessed ribs and a deployed reflector strip.
for side in (-1,1):
    for i in range(3):
        z=-3.42+i*1.21
        cube('plates.shell','ink',side*1.79,1.94,z,.25,1.24,1.19,r=.09)
        cube('plates.face','steel',side*1.922,1.96,z,.105,1,1.04,r=.11)
        cube('plates.rib','ink',side*1.99,1.96,z,.05,.14,.73)
        cube('braced.stripe','honey',side*2.026,1.96,z,.05,.09,.68)
    cube('plates.wrap','steel',side*1.42,1.92,-4.17,.87,1.08,.21,r=.1)
    for j in range(3):
        cube('plates.slot','ink',side*1.44,1.63+j*.28,-4.3,.61,.15,.059,side*16)
        cube('braced.led','honey',side*1.44,1.63+j*.28,-4.35,.51,.09,.055,side*16)
    cube('plates.bumper','ink',side*1.59,1.22,-4.37,.76,.25,.5,r=.07)

palette.update(lacquer=(0xe43d18,.32,.29),signal=(0xff331e,.26,.13))
# Switchback edition. All fixed hardware shares the falcon paint batches.
# Recessed chevron tailboard, double D-ring hitch and underride bar.
cube('falcon.recess','ink',0,2.48,-4.39,2.69,.93,.12,r=.06)
cube('falcon.enamel','lacquer',0,2.48,-4.464,2.52,.78,.08)
cube('falcon.trim','steel',0,2.98,-4.43,3.55,.095,.1)
cube('falcon.lock','ink',0,2.45,-4.56,.48,.48,.1,45)
cube('falcon.lockCore','honey',0,2.45,-4.63,.35,.35,.09,45)
cube('falcon.underbar','ink',0,.83,-4.43,3.59,.31,.29)
cube('falcon.hitch','steel',0,.78,-4.56,.6,.51,.22)
cube('falcon.socket','ink',0,.78,-4.7,.35,.3,.11)
for side in (-1,1):
    for j in range(2):
        cube('falcon.tailwing','ivory',side*(.79+.1*j),2.59-.21*j,-4.54,.86-.26*j,.126,.055,side*15)
    cube('falcon.flap','ink',side*1.45,.65,-4.22,.98,.94,.145,r=.05)
    cube('falcon.flapTrim','steel',side*1.45,.28,-4.32,.94,.084,.083)
    cube('falcon.flapLogo','lacquer',side*1.45,.51,-4.32,.3,.3,.064,45)
    cube('falcon.hook','honey',side*.75,.74,-4.61,.39,.4,.23,r=.085)
    cube('falcon.hookSlot','ink',side*.75,.74,-4.74,.19,.16,.056)
    cube('falcon.lightWell','ink',side*1.54,2.23,-4.43,.59,1.43,.27,r=.1)
    for i in range(3):
        for radius,depth,z,c in [(.213,.11,-4.59,'steel'),(.178,.094,-4.665,'honey' if i==2 else 'signal')]:
            cone('falcon.lens',c,side*1.54,1.79+i*.446,z,radius,radius,depth,12,True)
    # Swept exhaust fairings and spun collars, roof air horns, side fairing.
    for radius,y,height,c in [(.218,3.47,1.91,'ink'),(.224,3.55,1.58,'steel'),(.211,5.35,.78,'steel'),(.219,5.69,.096,'ink'),(.16,5.74,.03,'ink')]:
        cone('falcon.stack',c,side*1.41,y,-.08,radius,radius,height)
    for i in range(5):
        cone('falcon.vent','ink',side*1.41,3.19+i*.225,-.08,.23,.23,.092)
    cone('falcon.horn','steel',side*1.29,5.05,1.91,.093,.203,1.47,12,True)
    cone('falcon.hornInner','ink',side*1.29,5.05,2.655,.16,.16,.026,12,True)
    cube('falcon.tankStep','steel',side*1.84,1.15,.8,.46,.185,1.38,r=.054)
    cube('falcon.door','lacquer',side*1.73,2.12,1.32,.12,1.22,1.45,r=.04)
    for i in range(3):
        cube('falcon.gill','ink',side*1.81,1.79+i*.16,1.36,.074,.082,.97)
    cube('falcon.fairing','lacquer',side*1.76,2.47,-1.98,.236,.71,4.31,r=.08)
    for j in range(4):
        cube('falcon.pinstripe','ivory',side*1.896,2.51,-3.63+1.042*j,.05,.155,.88)
        cube('falcon.tieDown','ink',side*1.91,2.45,-4.1+1.042*j,.08,.75,.117)
    cube('falcon.sill','steel',side*1.78,2.96,-1.98,.255,.129,4.34)
    cube('falcon.visor','lacquer',side*.86,4.69,2.96,1.72,.154,.75)
    cone('falcon.beam','ivory',side*1.47,2.28,4.41,.238,.238,.14,16,True)
    for j in range(3):
        cube('falcon.intake','ink',side*1.586,2.67+j*.147,3.49,.083,.084,.79)
bpy.context.view_layer.update()
data={}
for kind,colors in parts.items():
    data[kind]=[]
    for color,objects in colors.items():
        buf=[]
        for o in objects:
            o.data.calc_loop_triangles()
            for t in o.data.loop_triangles:
                for i in t.vertices:
                    x,y,z=o.matrix_world @ o.data.vertices[i].co
                    buf.extend(round(v,4) for v in (x,z,-y))
        data[kind].append([*palette[color],buf])
with open('src/game/road-kit-data.mjs','w') as f:
    f.write('// Blender geometry from tools/author-road-kit.py\nexport default '+json.dumps(data,separators=(',',':'))+';\n')
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
