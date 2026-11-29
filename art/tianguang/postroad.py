"""Layer an abandoned post-road foundation with surveyed stones, deadfall and pioneer plants."""
import math
import random
import bpy
from mathutils import Vector
import valley as v


def scanned_fragments(name):
    folder = v.reserve / "03_Models/polyhaven" / name
    source = next(folder.glob("*.gltf"))
    before = set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(source))
    added = set(bpy.context.scene.objects) - before
    parts = []
    for ob in sorted(added,key=lambda o:o.name):
        if ob.type != "MESH":
            continue
        mesh = ob.data.copy()
        mesh.transform(ob.matrix_world)
        coords = [vertex.co for vertex in mesh.vertices]
        low = Vector([min(p[k] for p in coords) for k in range(3)])
        high = Vector([max(p[k] for p in coords) for k in range(3)])
        origin = (low+high)/2
        origin.z = low.z
        span = max(high-low)
        if span <= .001:
            continue
        for vertex in mesh.vertices:
            vertex.co = (vertex.co-origin)/span
        parts.append(mesh)
    for ob in added:
        bpy.data.objects.remove(ob,do_unlink=True)
    v.used_files.update(p for p in folder.rglob("*") if p.suffix.lower() in {".jpg",".png",".bin",".gltf"} and p.name!="preview.png")
    return parts


def weathered_road(x0,y0,wood):
    rng=random.Random(7813)
    stones=scanned_fragments("rock_moss_set_01")
    logs=scanned_fragments("dead_tree_trunk_02")
    def lay(mesh,x,y,z,scale,angle):
        ob=bpy.data.objects.new("Post road fieldstone",mesh)
        v.scene.collection.objects.link(ob)
        ob.location=(x0+x,y0+y,z)
        ob.scale=scale
        ob.rotation_euler.z=angle
        ob.pass_index=1
    def ground(x,y):
        return v.height(x+x0,y+y0)
    for j in range(31):
        x=3.8+j*.38
        y=5.1+math.sin(j*.12)*.54+rng.uniform(-.18,.18)
        for layer in range(1+(j%13 not in (0,1,2))+(4<j%15<10)):
            z=ground(x,y)-.13+.21*layer
            lay(rng.choice(stones),x+rng.uniform(-.12,.12),y,z,(rng.uniform(.72,1.27),rng.uniform(.60,1.12),rng.uniform(.54,.85)),rng.random()*6.28)
    for j in range(160):
        x=rng.uniform(-5,16);y=rng.uniform(-5,16)
        scale=rng.uniform(.08,.64)
        lay(rng.choice(stones),x,y,ground(x,y)-scale*.11,(scale,scale,scale*.8),rng.random()*6.28)
    lay(logs[0],7.4,5.9,ground(7.4,5.9)+.29,(3.9,3.9,3.9),-.41)
    # The standing end and mortises mark a former entrance. The roof has fallen away.
    for x,height in [(3.6,2.62),(6.35,2.84)]:
        y=9.1; z=ground(x,y)
        v.plank("Post foot",(x+x0,y+y0,z+.16),(.65,.64,.41),wood,1)
        post=v.plank("Weathered elm post",(x+x0,y+y0,z+height*.50),(.28,.30,height),wood,1)
        post.rotation_euler.y=-.047
    top=ground(3.6,9.1)+2.62
    girder=v.plank("Extant post road lintel",(x0+4.91,y0+9.1,top),(3.85,.34,.39),wood,1)
    girder.rotation_euler.y=.034
    for j in [0,1]:
        v.stick("Diagonal brace",(x0+3.61+2.75*j,y0+9.1,top-.75),(x0+4.36+1.26*j,y0+9.1,top-.15),.103,wood,1)
