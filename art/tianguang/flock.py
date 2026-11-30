"""Perched grey corvids. Each foot contact is projected onto the active rock mesh."""
import math
import random
import bpy
from mathutils import Vector
import valley as v


def make_flock(rocks):
    rng = random.Random(521)
    dark = v.surface("Crow bill and feet",(.014,.018,.019),.58)
    mantle = v.surface("Grey crow shoulders",(.17,.173,.17),.88)
    wing = v.surface("Folded primary feathers",(.046,.051,.057),.71)
    throat = v.surface("Crow hood",(.032,.035,.037),.78)
    vertices,faces,materials=[],[],[]
    for i,(rock,_,_) in enumerate(rocks):
        top=max(p[2] for p in rock.bound_box)+.5
        hit,point,_,_=rock.ray_cast(Vector((0,0,top)),Vector((0,0,-1)))
        if not hit: continue
        foot = rock.matrix_world @ point
        angle=rng.uniform(-math.pi,math.pi)
        ca,sa=math.cos(angle),math.sin(angle)
        size=rng.uniform(.89,1.09)
        def transform(x,y,z):
            return foot+size*Vector((ca*x-sa*y,sa*x+ca*y,z))
        def ring_mesh(rings,mat):
            start=len(vertices);n=12
            for x,z,ry,rz in rings:
                for k in range(n):
                    a=k*math.tau/n
                    vertices.append(transform(x,ry*math.cos(a),z+rz*math.sin(a)))
            for j in range(len(rings)-1):
                for k in range(n):
                    a=start+j*n+k;b=start+j*n+(k+1)%n
                    faces.append((a,b,b+n,a+n));materials.append(mat)
        ring_mesh([(-.21,.17,.005,.006),(-.11,.19,.062,.053),(.01,.231,.082,.083),(.085,.257,.055,.064),(.10,.27,.01,.01)],1)
        ring_mesh([(.045,.292,.022,.034),(.085,.306,.056,.056),(.128,.309,.05,.047),(.15,.306,.008,.016)],3)
        ring_mesh([(.127,.306,.027,.024),(.163,.306,.02,.013),(.216,.298,.001,.002)],0)
        for side in (-1,1):
            # Overlapping, pointed primaries run beyond the flank.
            for feather in range(4):
                y=(.047+.006*feather)*side
                n=len(vertices);vertices.extend([transform(.031,y,.256+feather*.002),transform(-.05,y+side*.026,.239),transform(-.214-feather*.01,y*.64,.161+feather*.005),transform(-.084,y*.84,.194)])
                faces.append((n,n+1,n+2,n+3));materials.append(2)
            for toe in (-1,1):
                n=len(vertices);y=.029*side
                vertices.extend([transform(-.014,y-.006,.13),transform(-.014,y+.006,.13),transform(-.003,y+.007,.012),transform(.034,y+toe*.012,.004),transform(-.005,y-.004,.01)])
                faces.extend([(n,n+1,n+2,n+4),(n+2,n+3,n+4)]);materials.extend([0,0])
        ring_mesh([(-.30,.131,.006,.004),(-.25,.148,.042,.008),(-.1,.197,.043,.012)],2)
    return v.mesh("Perched grey flock",vertices,faces,[dark,mantle,wing,throat],materials,smooth=True,kind=7)
