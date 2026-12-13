"""Blender background mode. Load one of the two CC0 .blend files per invocation."""
import bpy,numpy as np
from pathlib import Path
def pixels(label):
    im=next(i for i in bpy.data.images if '_'+label+'_' in i.name)
    assert tuple(im.size)==(1024,1024)
    a=np.empty(1024*1024*4,np.float32)
    im.pixels.foreach_get(a)
    return a.reshape((-1,4))[:,:3]
color=pixels('diff')
height=pixels('disp')[:,0]
rough=pixels('rough')[:,0]
def normalize(x):
    return np.clip(.5+(x-x.mean())/(max(.001,x.std())*5),0,1)
packed=np.ones((1024*1024,4),np.float32)
packed[:,0]=normalize(color.mean(axis=1))
packed[:,1]=normalize(height)
packed[:,2]=normalize(rough)
im=bpy.data.images.new('Highway',1024,1024,alpha=False,is_data=True)
im.pixels.foreach_set(packed.ravel())
im.filepath_raw=str(Path.cwd()/'assets/surfaces'/('asphalt.png' if any('asphalt' in i.name for i in bpy.data.images) else 'grass.png'))
im.file_format='PNG'
im.save()
