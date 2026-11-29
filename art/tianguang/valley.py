"""Shared terrain, wooden ferry, reed banks and ruined sighting platform, in metres."""
import math
import os
import random
from pathlib import Path

import bpy
from mathutils import Vector, noise

rng = random.Random(17032)
reserve = Path(os.environ["JX_ART_RESERVE"])
used_files = set()
scene = bpy.context.scene


def surface(name, rgb, rough=.7, scan=None, scale=1.0):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes, links = material.node_tree.nodes, material.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Roughness"].default_value = rough
    if scan:
        folder = reserve / "01_PBR_Textures/polyhaven" / scan
        tex = nodes.new("ShaderNodeTexCoord")
        mapping = nodes.new("ShaderNodeVectorMath")
        mapping.operation = "SCALE"
        mapping.inputs["Scale"].default_value = scale
        links.new(tex.outputs["Object"], mapping.inputs[0])
        for tag, socket in [("diff", "Base Color"), ("rough", "Roughness"), ("nor_gl", "Normal")]:
            files = sorted(f for f in folder.rglob("*") if tag in f.name and f.suffix.lower() in {".jpg", ".png", ".exr"})
            if not files:
                if tag == "diff":
                    raise RuntimeError(f"Missing scan colour: {scan}")
                continue
            used_files.add(files[0])
            node = nodes.new("ShaderNodeTexImage")
            node.image = bpy.data.images.load(str(files[0]), check_existing=True)
            node.projection = "BOX"
            node.projection_blend = .22
            links.new(mapping.outputs[0], node.inputs["Vector"])
            color = node.outputs["Color"]
            if tag != "diff":
                node.image.colorspace_settings.name = "Non-Color"
            if tag == "nor_gl":
                normal = nodes.new("ShaderNodeNormalMap")
                normal.inputs["Strength"].default_value = .42
                links.new(color, normal.inputs["Color"])
                color = normal.outputs[0]
            links.new(color, shader.inputs[socket])
    return material


def mesh(name, verts, faces, mats, indices=None, smooth=False, kind=1):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    for mat in mats:
        data.materials.append(mat)
    if indices:
        data.polygons.foreach_set("material_index", indices)
    if smooth:
        data.polygons.foreach_set("use_smooth", [True]*len(faces))
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    obj.pass_index = kind
    return obj


def bank(x):
    return 12*math.sin(x/120) + 34*math.sin(x/305)


def height(x,y):
    d = bank(x)-y
    if d < 0:
        return -min(5, .15+abs(d)*.22)
    n = noise.fractal(Vector((x*.015,y*.015,11)), 1.05, 2, 4)
    hill = 72*math.exp(-((x+1061)**2+(y+1061)**2)/215000) + 20*math.exp(-((x+1061)**2+(y+561)**2)/125000)
    return min(d*.17, 3+n*.94) + hill + max(0,min(d/100,1))*n*2.5


def grid(name,xs,ys,zfun,material):
    verts=[(x,y,zfun(x,y)) for y in ys for x in xs]
    n=len(xs)
    faces=[(j*n+i,j*n+i+1,(j+1)*n+i+1,(j+1)*n+i) for j in range(len(ys)-1) for i in range(n-1)]
    return mesh(name,verts,faces,[material],smooth=True)


def seq(start,stop,step):
    return [start+i*step for i in range(round((stop-start)/step)+1)]


def stick(name,a,b,r,mat,kind=1,r2=None):
    a,b=Vector(a),Vector(b)
    bpy.ops.mesh.primitive_cone_add(vertices=9,radius1=r,radius2=r if r2 is None else r2,depth=(b-a).length,location=(a+b)/2)
    obj=bpy.context.object
    obj.name=name
    obj.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler()
    obj.data.materials.append(mat)
    obj.pass_index=kind
    return obj


def plank(name,center,dimensions,mat,kind):
    bpy.ops.mesh.primitive_cube_add(size=1,location=center)
    o=bpy.context.object
    for v in o.data.vertices:
        for i,d in enumerate(dimensions):
            v.co[i]*=d
    o.name=name;o.data.materials.append(mat);o.pass_index=kind
    bevel=o.modifiers.new("Worn edges","BEVEL");bevel.width=.018;bevel.segments=2
    return o


def cord(name,points,radius,mat,kind=3):
    data=bpy.data.curves.new(name,"CURVE");data.dimensions="3D"
    data.bevel_depth=radius;data.bevel_resolution=2
    line=data.splines.new("POLY");line.points.add(len(points)-1)
    for p,co in zip(line.points,points):p.co=(*co,1)
    o=bpy.data.objects.new(name,data);scene.collection.objects.link(o);o.data.materials.append(mat);o.pass_index=kind
    return o


def build():
    mud=surface("Alluvial gravel",(.17,.16,.09),scan="dry_river_pebbles",scale=.24)
    wood=surface("Weathered ferry boards",(.23,.15,.09),scan="old_planks_02",scale=.45)
    stone=surface("Split river stone",(.31,.33,.27),scan="rock_face",scale=.42)
    bark=surface("Willow bark",(.17,.15,.09),scan="bark_willow",scale=.5)
    cordmat=surface("Flax cord",(.34,.22,.095))
    dark=surface("Burnished hull",(.087,.042,.019),.43)
    upland=surface("Slope",(.105,.141,.072),scan="aerial_grass_rock",scale=.12)
    grid("Waterline",seq(-228,228,3),seq(-210,62,2),height,mud)
    terrain=grid("South bank",seq(-2400,2200,22),seq(-2600,250,20),lambda x,y:height(x,y)-.6,upland)
    water=surface("Green water",(.026,.127,.131),.16)
    p=water.node_tree.nodes.get("Principled BSDF")
    p.inputs["Metallic"].default_value=.32
    nodes,links=water.node_tree.nodes,water.node_tree.links
    tc=nodes.new("ShaderNodeTexCoord");scale=nodes.new("ShaderNodeVectorMath");scale.operation="MULTIPLY";scale.inputs[1].default_value=(.53,2.7,.6);links.new(tc.outputs["Object"],scale.inputs[0])
    waves=nodes.new("ShaderNodeTexNoise");waves.inputs["Scale"].default_value=1.3;waves.inputs["Detail"].default_value=3;links.new(scale.outputs[0],waves.inputs[0])
    bump=nodes.new("ShaderNodeBump");bump.inputs["Strength"].default_value=.29;bump.inputs["Distance"].default_value=.071;links.new(waves.outputs["Fac"],bump.inputs["Height"]);links.new(bump.outputs[0],p.inputs["Normal"])
    obj=mesh("River", [(-3500,-150,0),(3200,-150,0),(3200,1000,0),(-3500,1000,0)],[(0,1,2,3)],[water],kind=2)
    # Continuous folds recede into the humid northern watershed.
    for k,(offset,amplitude,col) in enumerate([(205,62,(.075,.156,.129)),(430,132,(.132,.227,.204)),(840,238,(.245,.337,.34)),(1590,390,(.354,.418,.437))]):
        mat=surface("Watershed "+str(k),col)
        n=mat.node_tree.nodes;links=mat.node_tree.links;pr=n.get("Principled BSDF")
        tex=n.new("ShaderNodeTexNoise");tex.inputs["Scale"].default_value=.10;tex.inputs["Detail"].default_value=4.2
        links.new(n.new("ShaderNodeTexCoord").outputs["Object"],tex.inputs["Vector"])
        ramp=n.new("ShaderNodeValToRGB");lo,hi=ramp.color_ramp.elements
        lo.position=.26;lo.color=(*[v*.21 for v in col],1);hi.position=.73;hi.color=(*[v*1.7 for v in col],1)
        links.new(tex.outputs["Fac"],ramp.inputs[0]);links.new(ramp.outputs["Color"],pr.inputs["Base Color"])
        bump=n.new("ShaderNodeBump");bump.inputs["Distance"].default_value=1.1;bump.inputs["Strength"].default_value=.40
        links.new(tex.outputs["Fac"],bump.inputs["Height"]);links.new(bump.outputs["Normal"],pr.inputs["Normal"])
        def ridge(x,y):
            t=(y-offset)/300
            relief=noise.fractal(Vector((x*.0045,y*.006,k*.7)),.9,1.96,5)
            spine=55*math.sin(x/(104+k*33)+k)+24*math.sin(x/51)
            return -5+amplitude*math.sin(math.pi*max(0,min(1,t)))**.85*(.75+.55*relief)+spine*math.sin(math.pi*t)
        grid("North ridge "+str(k),seq(-3200,3200,10),seq(offset,offset+300,8),ridge,mat)
    # A narrow clinker-built punt, with sheer and individual strakes.
    bx,by=-.6,3.3
    def beam(t): return max(.055,(1-t*t)**.75)*1.02
    def hull(t,row,side):
        return (bx+t*4.35,by+side*beam(t)*(.42+.59*row),.025+.49*row+.38*abs(t)**3)
    for side in [-1,1]:
        for j in range(5):
            vs=[]
            for t in seq(-1,1,.05):
                vs += [hull(t,j/5,side),hull(t,(j+1)/5,side)]
            mesh("Hull strake",vs,[(i,i+1,i+3,i+2) for i in range(0,len(vs)-2,2)],[wood if j%3 else dark],smooth=True,kind=3)
        cord("Gunwale",[hull(t,1,side) for t in seq(-1,1,.04)],.047,wood)
    for i in range(29):
        t=(i-14)/14*.94
        plank("Floor timber",(bx+t*4.35,by,.15+.30*abs(t)**3),(.278,beam(t)*1.19,.086),wood,3)
    for t in [-.56,.12,.57]:
        plank("Thwart",(bx+t*4.35,by,.47+.31*abs(t)**3),(.24,beam(t)*1.91,.086),wood,3)
    stick("Bamboo pole",(-4.3,3.29,.64),(3.25,3.65,1.02),.048,wood,3,.032)
    for j in range(4):
        cord("Coiled hemp",[(1.75+(.28+j*.031)*math.cos(a),3.27+(.15+j*.027)*math.sin(a),.34+.025*j) for a in seq(0,math.tau,.12)],.022,cordmat)
    for j in range(3):
        stick("Mooring stake",(-4+j*3.2,.6,-.2),(-4.08+j*3.2,.58,1.07+.08*j),.096,wood,3)
    cord("Painter",[(-4.8,3.3,.69),(-4.45,2,.48),(-4.08,.58,.98)],.023,cordmat)
    # Slipped blocks at the worksite, separated from the navigable water.
    for j in range(28):
        x,y=5.5+rng.gauss(0,2.4),-1.4+rng.gauss(0,1.55)
        size=1.26 if j==0 else rng.uniform(.14,.85)
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2,radius=1,location=(x,y,max(-.28,height(x,y))+.22*size))
        o=bpy.context.object;o.name="Scree block";o.pass_index=5
        for v in o.data.vertices:
            n=noise.noise(v.co*2.1+Vector((j,2,0)))
            v.co*=1+n*.24;v.co.x*=size*1.23;v.co.y*=size*.82;v.co.z*=size
        o.data.materials.append(stone);o.rotation_euler.z=rng.random()*4
    px,py=-1061,-1061
    deck=height(px,py)+1.9
    for i in range(24):
        plank("Observation deck",(px+(i-11.5)*.26,py,deck+rng.uniform(-.014,.014)),(.245,4.3+rng.uniform(-.13,.13),.17),wood,4)
    for dx in [-2.84,2.84]:
        for dy in [-1.86,1.86]:
            stick("Old uprights",(px+dx,py+dy,deck-2.2),(px+dx+.05,py+dy,deck+1.17),.156,bark,4,.115)
    # Two absent boards and a broken rail frame the distant ferry.
    floor = sorted((ob for ob in scene.objects if ob.name.startswith("Observation deck")), key=lambda ob: ob.location.x)
    for ob in [floor[3], floor[20]]:
        bpy.data.objects.remove(ob, do_unlink=True)
    for side in [-1,1]:
        stick("Weathered rail",(px-2.84,py+side*1.86,deck+.88),(px+(.68 if side==1 else 2.84),py+side*1.86,deck+.81),.072,wood,4)
    clay=surface("Sun-dried ochre walls",(.49,.292,.139))
    roof=surface("Weathered thatch",(.195,.131,.057),scan="reed_roof_04",scale=.34)
    for i,(hx,hy) in enumerate([(20,-6),(30,-11),(41,-8),(50,-18),(60,-13)]):
        base=height(hx,hy)-.2
        plank("Ferry settlement",(hx,hy,base+1.42),(5.8,3.7,2.85),clay,1)
        for side in [-1,1]:
            r=plank("Low thatched eaves",(hx,hy+side*1.24,base+3.04),(6.65,2.83,.21),roof,1)
            r.rotation_euler.x=-side*.39
        plank("Timber door",(hx-.72,hy+1.87,base+.98),(.92,.08,1.96),wood,1)
    from uplands import finish
    finish(deck,wood,bark,stone)
    plant_reeds()
    trees(bark)
    return deck
