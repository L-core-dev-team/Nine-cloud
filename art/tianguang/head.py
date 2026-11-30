"""Adapt hm08 topology to the ferryman, with uneven skin, tied hair and a healed ear."""
import gzip
import json
import math
from pathlib import Path
import valley as v

def build(pos, oval, rng, skin, dark):
    raw = json.loads(gzip.decompress(Path(__file__).with_name("cenjiu-head.json.gz").read_bytes()))
    verts, faces = raw["vertices"], raw["faces"]
    def local(p):
        x, up, front = p
        # Wider jaw at the hinge, sagging cheeks and the healed notch of his left ear.
        jaw = math.exp(-((up-6.60)/.40)**2)
        x *= 1 + .11*jaw
        if x > .76 and 6.96 < up < 7.47:
            up -= .17*math.exp(-((front-.26)/.12)**2)*min(1,(x-.76)*9)
        up -= .038*jaw*abs(x)
        return (.111*x-.013, -.101*(front-.51)-.014, 1.672 + .106*(up-8.49))
    lip = v.surface("Muted lips",(.276,.124,.081),.75)
    hair = v.surface("Iron grey hair",(.068,.061,.052),.84)
    nodes, links = skin.node_tree.nodes, skin.node_tree.links
    shader = nodes.get("Principled BSDF")
    grain = nodes.new("ShaderNodeTexNoise")
    grain.inputs["Scale"].default_value = 98
    grain.inputs["Detail"].default_value = 2.5
    bump = nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value=.18
    bump.inputs["Distance"].default_value=.00065
    links.new(grain.outputs["Fac"],bump.inputs["Height"])
    links.new(bump.outputs["Normal"],shader.inputs["Normal"])
    ramp = nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color=(.199,.083,.041,1)
    ramp.color_ramp.elements[1].color=(.41,.215,.127,1)
    links.new(grain.outputs["Fac"],ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"],shader.inputs["Base Color"])
    indices = []
    for face in faces:
        x, up, front = (sum(verts[i][k] for i in face)/len(face) for k in range(3))
        on_lip = front>1.43 and (x/.34)**2+((up-6.64)/.10)**2 < 1
        hairline = 7.92-.63*max(0,min(1,(1.2-front)))
        indices.append(2 if up>hairline and (front<.8 or up>7.96) else int(on_lip))
    head = v.mesh("Cen Jiu", [pos(local(p)) for p in verts], faces, [skin,lip,hair], indices, smooth=True)
    sub=head.modifiers.new("Rounded eyelids and lips","SUBSURF")
    sub.levels=1
    bone = v.surface("Sclera in shade",(.45,.368,.26),.45)
    for sign in (-1,1):
        cx, cy, cz = local((sign*.308,7.284,1.246))
        oval("Eye", (cx,cy,cz),(.0147,.0144,.0144),bone)
        oval("Iris", (cx,cy-.0135,cz),(.0055,.0017,.0056),dark)
        brow=[(.13,7.43,1.49),(.27,7.48,1.46),(.40,7.49,1.40),(.54,7.43,1.31)]
        for j in range(9):
            pts=[pos(local((sign*x,up+j*.006,front+.025+rng.uniform(0,.016)))) for x,up,front in brow]
            v.cord("Grey brow",pts,.00064,hair if j%3 else dark)
