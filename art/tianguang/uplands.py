"""Small-scale geometry near the platform and old post road, sharing valley coordinates."""
import math
import random
from pathlib import Path
import bpy
import valley as v

def finish(deck, wood, bark, stone):
    rng=random.Random(401)
    px,py=-1061,-1061
    fx,fy=-1061,-561
    ground=v.surface("Mossy river terrace",(.17,.18,.08),scan="aerial_grass_rock",scale=.22)
    litter=v.surface("Old road leaf litter",(.13,.11,.07),scan="forrest_ground_01",scale=.49)
    for xx,yy in [(px,py),(fx,fy)]:
        v.grid("Near slope",v.seq(xx-75,xx+75,1.5),v.seq(yy-69,yy+69,1.5),v.height,ground)
    # Exposed sleepers and the crossbeam of a partly collapsed roof.
    for dx in [-2.84,2.84]:
        for dy in [-1.86,1.86]:
            v.stick("Eave upright",(px+dx,py+dy,deck+.76),(px+dx+.06,py+dy,deck+2.7),.105,bark,4,.082)
        v.plank("Wall plate",(px+dx,py,deck+2.65),(.23,4.45,.23),wood,4)
    v.plank("Lintel",(px,py-1.86,deck+2.62),(6.32,.21,.27),wood,4)
    for j in range(15):
        if j in [3,4,8,9,10]:continue
        x=px-2.9+j*.42
        v.stick("Split rafters",(x,py-2.36,deck+2.57),(x+.02,py+.67,deck+3.19),.074,wood,4,.053)
    # Worn sloping track, with buried slate and broken coping from the old post station.
    for j in range(28):
        y=fy-13+j*1.12
        x=fx+math.sin(j*.15)*3.1
        z=v.height(x,y)
        h=v.plank("Road stone",(x,y,z+.045),(2.3+rng.random()*.5,.92,.18),stone,1)
        h.rotation_euler.z=rng.uniform(-.15,.12);h.rotation_euler.y=rng.uniform(-.04,.04)
    for j in range(13):
        x=fx+6+j*.82; y=fy+6+math.sin(j*.31)*.4
        for k in range(1+(j%5>1)):
            h=v.plank("Old dry masonry",(x,y,v.height(x,y)+.14+k*.31),(.91,.85,.39),stone,1)
            h.rotation_euler.z=.1*rng.uniform(-1,1)
    # Instance photographic plants from CC0 glTF. Keep original UVs and alpha textures.
    for name,count,height in [('grass_medium_02',335,.55),('fern_02',40,.72)]:
        folder=v.reserve/'03_Models/polyhaven'/name
        gltf=next(folder.rglob('*.gltf'))
        for source in folder.rglob('*'):
            if source.suffix.lower() in ['.gltf','.bin','.jpg','.png'] and source.name!='preview.png': v.used_files.add(source)
        prior=set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(gltf))
        imported=set(bpy.context.scene.objects)-prior
        group=bpy.data.collections.new(name+' original')
        for ob in imported:
            group.objects.link(ob)
            for col in list(ob.users_collection):
                if col!=group:col.objects.unlink(ob)
        from mathutils import Vector
        corners=[ob.matrix_world @ Vector(p) for ob in imported if ob.type=='MESH' for p in ob.bound_box]
        lo=min(p.z for p in corners)
        size=max(p.z for p in corners)-lo
        for j in range(count):
            xx,yy=[(fx,fy),(px,py),(0,0)][j%3]
            x=xx+rng.uniform(-30,34);y=yy+rng.uniform(-28,34)
            if xx==0 and y>v.bank(x)-1:continue
            if xx==fx and yy==fy and abs(x-fx-math.sin((y-fy+13)*.134)*3.1)<1.5:continue
            if abs(x-px)<3.3 and abs(y-py)<2.5:continue
            scale=height*rng.uniform(.5,2.1)/max(.01,size)
            ob=bpy.data.objects.new(name,None);v.scene.collection.objects.link(ob)
            ob.instance_type='COLLECTION';ob.instance_collection=group
            ob.location=(x,y,v.height(x,y)-lo*scale-.03);ob.rotation_euler.z=rng.random()*math.tau
            ob.scale=(scale,)*3
