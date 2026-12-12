"""Run with python dock.py KIT KIT/out/dock [bumper depth in meters]."""
from pathlib import Path
import json, subprocess, sys

kit, out = [Path(p).resolve() for p in sys.argv[1:3]]
depth = float(sys.argv[3]) if len(sys.argv)>3 else .19
assert .1 <= depth <= .25
out.mkdir(exist_ok=True,parents=True)
commands = [{"action":"scene.reset"}]

def box(name, size, location):
    commands.append(dict(action="object.create",name=name,params=dict(shape="box",dimensions=size,location=location)))

box("Concrete", [5,1.6,1.1], [0,0,.55])
box("Steel", [5,.12,.12], [0,-.78,1.06])
for sign in [-1,1]:
    x = sign*1.65
    box(f"Plate_{sign}", [.56,.045,.77],[x,-.8225,.62])
    for j in range(5):
        box(f"Rubber_{sign}_{j}", [.078,depth,.59],[x+(j-2)*.083,-.845-depth/2,.62])
    for z in [.29,.95]:
        box(f"Fastener_{sign}_{z}", [.065,.03,.065],[x,-.86,z])
# Recessed steel leveller face with a segmented upper hinge and end reflectors.
box("Steel_leveller", [2.42,.055,.86], [0,-.826,.50])
box("Inset", [2.26,.028,.67], [0,-.862,.48])
for i in range(5):
    box(f"Hinge_{i}", [.42,.08,.075],[(i-2)*.46,-.873,.91])
for sign in [-1,1]:
    box(f"Steel_socket_{sign}", [.29,.045,.45],[sign*2.22,-.821,.68])
    box(f"Reflector_{sign}", [.205,.025,.31],[sign*2.22,-.856,.68])
for i in range(11):
    box(f"Paint_{i}", [.22,.008,.09],[(i-5)*.46,-.844,1.06])
commands.append(dict(action="file.save",params=dict(filename="dock.blend")))
job = out/"job.json"
job.write_text(json.dumps(dict(version="1.0", id="dock",output_dir=str(out),commands=commands),indent=2))
subprocess.run([sys.executable,str(kit/"blender_kit.py"),"run",str(job)],check=True)
