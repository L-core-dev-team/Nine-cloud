"""Batched tapered ribbons, branched reed ears and willow leaves."""
import math
import random
import bpy
from mathutils import Vector
import valley as v

rng = random.Random(9154)


class Sprays:
    def __init__(self):
        self.verts=[];self.faces=[];self.indices=[]

    def blade(self, points, widths, cross, index):
        base=len(self.verts)
        for point,width in zip(points,widths):
            c=Vector(point)
            self.verts.extend([c+cross*width,c-cross*width])
        for i in range(len(points)-1):
            n=base+i*2
            self.faces.append((n,n+1,n+3,n+2));self.indices.append(index)

    def finish(self,name,mats):
        return v.mesh(name,self.verts,self.faces,mats,self.indices,smooth=True)


def reeds():
    mats=[v.surface(name,col) for name,col in [
        ("Reed olive",(.16,.217,.085)),("Dry straw",(.45,.322,.125)),
        ("Reed alternate",(.25,.274,.094)),("Silver awns",(.76,.65,.434)),("Cream tips",(.86,.76,.55))]]
    spray=Sprays()
    for _ in range(180):
        x=rng.uniform(-105,120)
        y=v.bank(x)+rng.uniform(-12,4)
        if -6<x<9 and -2<y<7:continue
        for _ in range(rng.randint(5,14)):
            xx=x+rng.gauss(0,.67);yy=y+rng.gauss(0,.55)
            z=max(-.45,v.height(xx,yy))
            h=rng.uniform(.95,2.42);dx=rng.uniform(.12,.62);dy=rng.uniform(-.28,.18)
            stem=lambda t:Vector((xx+dx*t*t,yy+dy*t*t,z+h*t))
            angle=rng.random()*math.tau;cross=Vector((math.cos(angle),math.sin(angle),0))
            spray.blade([stem(t) for t in (0,.35,.7,1)],(.018,.014,.009,.006),cross,1)
            for j in range(4):
                t=.23+j*.142;ang=angle+j*2.4;w=Vector((math.cos(ang),math.sin(ang),0))
                origin=stem(t);tip=origin+w*rng.uniform(.24,.68)+Vector((0,0,rng.uniform(-.21,.2)))
                spray.blade([origin,origin.lerp(tip,.39)+Vector((0,0,.16)),tip],[.005,.017,.0005],Vector((-w.y,w.x,0)),j%3)
            # Silky panicles fork away from a bent rachis. Thin tapered awns catch the rim light.
            for j in range(20):
                t=j/20;root=stem(.84+.16*t);ang=angle+j*2.399
                radial=Vector((math.cos(ang),math.sin(ang),0))
                spread=.105*(1-t)**.5+.014
                end=root+radial*spread+Vector((.06,0,.05+.044*t))
                spray.blade([root,end],[.0014,.0006],cross,3)
                for k in range(5):
                    u=.15+k*.155
                    origin=root.lerp(end,u)
                    side=radial*(.022+.032*(1-u))+cross*rng.uniform(-.016,.016)
                    tip=origin+side+Vector((.018,0,rng.uniform(.035,.082)))
                    spray.blade([origin,origin.lerp(tip,.42),tip],[.0008,.0023,.00015],cross,3+(j+k)%2)
    spray.finish("Reed bank — panicles and split blades",mats)


def willows(bark):
    mats=[v.surface("Willow leaf "+str(i),c) for i,c in enumerate([(.044,.097,.042),(.09,.169,.066),(.19,.256,.094),(.33,.315,.144)])]
    grass=[]
    for j in range(4):
        spray=Sprays()
        for f in range(62):
            ang=rng.random()*math.tau;z=rng.uniform(2.5,5.2);r=rng.uniform(1.0,2.9)
            b=Vector((math.cos(ang)*r,math.sin(ang)*r,z));end=b+Vector((rng.uniform(-.55,.55),rng.uniform(-.55,.55),-rng.uniform(1.1,2.4)))
            spray.blade([Vector((0,0,1.2)),b,end],(.055,.032,.003),Vector((math.cos(ang),math.sin(ang),0)),0)
            for k in range(8):
                off=Vector((rng.gauss(0,.38),rng.gauss(0,.38),rng.gauss(0,.16)))
                for t in range(10):
                    c=b.lerp(end,t/10)+off
                    outward=Vector((math.cos(ang+t)*.13,math.sin(ang+t)*.14,-.17))
                    spray.blade([c,c+outward*.44,c+outward],(.006,.048,.001),Vector((math.cos(t),math.sin(t),0)),rng.randrange(4))
        proto=spray.finish("Willow canopy prototype",mats);proto.hide_render=True;grass.append(proto.data)
        bpy.data.objects.remove(proto,do_unlink=True)
    for i in range(206):
        if i<45:
            x=rng.uniform(-185,230);y=v.bank(x)-rng.uniform(8,25)
            if abs(x)<23:continue
        elif i<165:
            x=rng.uniform(-2200,1800);y=rng.uniform(-1600,-22)
        else:
            x=-1061+rng.uniform(-58,55);y=-561+rng.uniform(-51,50)
            if abs(x+1061)<10 and abs(y+561)<12:continue
        z=v.height(x,y)-.2;s=rng.uniform(.7,1.9)
        o=bpy.data.objects.new("Willow boughs",grass[i%4]);bpy.context.scene.collection.objects.link(o);o.location=(x,y,z);o.scale=(s,s,s);o.rotation_euler.z=rng.random()*6.28;o.pass_index=1
        v.stick("Sloping willow",(x,y,z-.9),(x+.13*s,y-.19*s,z+3.7*s),.18*s,bark,1,.052*s)
