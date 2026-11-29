"""Cen Jiu standing astern with a bamboo pole. Local metres, facing the landing (-Y)."""
import math
import random
import bpy
from mathutils import Vector
import valley as v

def build():
    rng=random.Random(2803)
    center=Vector((2.38,3.29,.38))
    def pos(p):return center+Vector(p)
    reed=v.surface("Sun-bleached sedge",(.34,.229,.108))
    shade=v.surface("Oiled cape underweave",(.16,.109,.059))
    blue=v.surface("Wet indigo hemp",(.050,.068,.078),.88)
    skin=v.surface("River-weathered skin",(.34,.175,.095),.67)
    dark=v.surface("Brows and boots",(.043,.034,.029))
    bamboo=v.surface("Polished bamboo",(.22,.147,.065),.38)
    def oval(name,xyz,size,mat):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=20,location=pos(xyz))
        ob=bpy.context.object;ob.name=name
        ob.scale=size;ob.data.materials.append(mat)
        for face in ob.data.polygons:face.use_smooth=True
        return ob
    def limb(name,a,b,r1,r2,mat):return v.stick(name,pos(a),pos(b),r1,mat,7,r2)
    for k in [-1,1]:
        limb("Trouser folds",(k*.12,0,.13),(k*.095,.035,.82),.068,.104,blue)
        oval("Cloth shoe",(k*.12,-.047,.08),(.084,.158,.068),dark)
    oval("Coat torso",(0,.03,1.03),(.246,.169,.39),blue)
    oval("Weathered face",(-.014,-.022,1.51),(.103,.096,.14),skin)
    oval("Nose",(-.009,-.111,1.51),(.024,.037,.039),skin)
    oval("Weathered jaw",(-.018,-.04,1.441),(.075,.059,.075),skin)
    for k in [-1,1]:
        oval("Eye in shade",(k*.042,-.106,1.534),(.019,.004,.005),dark)
        oval("Grey temple hair",(k*.087,.011,1.55),(.022,.064,.058),dark)
        oval("Temple",(k*.103,-.014,1.51),(.021,.025,.031 if k>0 else .022),skin)
        oval("Eyebrow",(k*.043,-.106,1.548),(.03,.006,.006),dark)
    # Three overlapping capes. Irregular awns follow each shoulder to its hem.
    for tier,(top,bottom,rad) in enumerate([(1.24,.7,.31),(1.33,.94,.29),(1.39,1.14,.27)]):
        verts=[];faces=[]
        for j in range(144):
            a=j*math.tau/144
            for z,r in [(top,.115),(bottom,rad)]:
                verts.append(pos((r*math.cos(a),.042+r*.69*math.sin(a),z+.018*math.sin(a*5))))
            faces.append((2*j,2*j+1,2*((j+1)%144)+1,2*((j+1)%144)))
        v.mesh("Layered rain cape",verts,faces,[shade],smooth=True)
        verts=[];faces=[]
        for j in range(780):
            a=rng.random()*math.tau
            t=rng.uniform(0,.5);rr=.115+(rad-.115)*t
            z=top+(bottom-top)*t
            tip=bottom+rng.uniform(-.05,.035)
            r2=rad+rng.uniform(.002,.023)
            def at(r,z,angle):return pos((r*math.cos(angle),.042+r*.69*math.sin(angle),z))
            n=len(verts);verts.extend([at(rr+.003,z,a-.011),at(rr+.003,z,a+.011),at(r2,tip,a+.007)])
            faces.append((n,n+1,n+2))
        v.mesh("Sedge fibres",verts,faces,[reed],smooth=False)
    for k,(hand,elbow) in enumerate([((-.24,-.16,1.17),(-.31,-.09,1.07)),((.20,-.13,.98),(.34,-.04,.99))]):
        shoulder=((-.18,.02,1.28) if k==0 else (.19,.02,1.28))
        limb("Sleeve",shoulder,elbow,.087,.074,blue);limb("Forearm",elbow,hand,.066,.038,blue)
        oval("Hand on pole",hand,(.044,.049,.055),skin)
    # A shallow, woven bamboo brim. Offset the crown and dip the rim toward the water.
    rings=[(.026,1.753),(.112,1.711),(.214,1.665),(.303,1.635)]
    vv=[];ff=[]
    for j in range(120):
        a=j*math.tau/120
        for r,z in rings:vv.append(pos((r*math.cos(a),r*math.sin(a),z+.085*r*math.sin(a))))
        for i in range(3):
            ff.append((4*j+i,4*j+i+1,4*((j+1)%120)+i+1,4*((j+1)%120)+i))
    v.mesh("Bamboo hat",vv,ff,[reed],smooth=True)
    for i in range(14):
        r=.04+.019*i;z=1.761-.427*r
        v.cord("Woven hat band",[pos((r*math.cos(a),r*math.sin(a),z+.085*r*math.sin(a))) for a in v.seq(0,math.tau,.10)],.0018,shade)
    limb("Sculling pole",(.85,-.26,-.34),(-.84,-.12,2.13),.021,.016,bamboo)
