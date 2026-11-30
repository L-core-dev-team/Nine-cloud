"""Run in Blender 5.3. Cycles writes independent beauty and linear geometry passes."""
import argparse
import json
import math
import os
import sys
from pathlib import Path

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

here=Path(__file__).resolve().parent
sys.path.insert(0,str(here))
from valley import height, used_files, reserve
import valley
import flora

args=argparse.ArgumentParser()
args.add_argument("--scratch",type=Path,required=True)
args.add_argument("--places",default="loc_luhuadu,loc_wangqitai,loc_zheguiping")
args.add_argument("--cameras",default="approach,wide,interaction,detail")
args.add_argument("--mode",choices=["preview","plates","lights","twilight","character","flock","portrait","truth"],default="plates")
args.add_argument("--width",type=int,default=1440)
args.add_argument("--samples",type=int,default=20)
args.add_argument("--state",choices=["arrival","cleared"],default="arrival")
args=args.parse_args(sys.argv[sys.argv.index("--")+1:])
sun_table=json.loads((args.scratch/"sun.json").read_text(encoding="utf-8-sig"))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;valley.scene=sc
sc.render.engine="CYCLES"
prefs=bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type="OPTIX";prefs.get_devices()
gpu=[dev for dev in prefs.devices if dev.type=="OPTIX"]
assert gpu, "OptiX device required"
for dev in prefs.devices:dev.use=dev.type=="OPTIX"
sc.cycles.device="GPU";sc.cycles.samples=args.samples;sc.cycles.use_denoising=True
sc.cycles.max_bounces=5;sc.cycles.diffuse_bounces=2
sc.cycles.use_adaptive_sampling=True;sc.cycles.adaptive_threshold=.035
sc.render.resolution_x=args.width;sc.render.resolution_y=round(args.width*9/16);sc.render.resolution_percentage=100
sc.render.threads_mode="FIXED";sc.render.threads=8
sc.view_settings.view_transform="AgX"
valley.plant_reeds=flora.reeds;valley.trees=flora.willows
deck=valley.build()
if args.state=="cleared":
    for i,rock in enumerate(sorted((o for o in sc.objects if o.name.startswith("Scree block")),key=lambda o:o.name)):
        rock.location.x+=2.5+math.sin(i*2.3)*2
        rock.location.y-=3+math.cos(i*.77)
        rock.location.z=height(rock.location.x,rock.location.y)-.22

if args.mode in ("character","flock"):
    # Original scenery acts as an occluding holdout. Only authorized character pixels ship.
    # Include unlinked source collections too: their mesh instances also reach the camera.
    for ob in bpy.data.objects:
        ob.is_holdout=True
    if args.mode=="character":
        import ferryman
        ferryman.build()
    sc.render.film_transparent=True
if args.mode=="portrait":
    import ferryman
    ferryman.build()
    # A broad neutral bounce card lifts facial details under the woven brim for this reverse shot.
    bpy.ops.object.light_add(type="AREA", location=(3.7,1.1,2.6))
    bounce=bpy.context.object;bounce.data.energy=27;bounce.data.shape="DISK";bounce.data.size=1.9
    bounce.rotation_euler=(Vector((2.38,3.27,1.74))-bounce.location).to_track_quat("-Z","Y").to_euler()
world=bpy.data.worlds.new("River dawn");world.use_nodes=True;sc.world=world
nodes,links=world.node_tree.nodes,world.node_tree.links
background=nodes.get("Background");hdri=nodes.new("ShaderNodeTexEnvironment")
hdr=reserve/"02_HDRI/kloofendal_misty_morning/kloofendal_misty_morning_2k.hdr"
hdri.image=bpy.data.images.load(str(hdr));used_files.add(hdr)
used_files.add(reserve/"02_HDRI/cloud_layers/cloud_layers_2k.hdr")
tc=nodes.new("ShaderNodeTexCoord");mapping=nodes.new("ShaderNodeMapping");links.new(tc.outputs["Generated"],mapping.inputs["Vector"]);links.new(mapping.outputs[0],hdri.inputs[0])
tint=nodes.new("ShaderNodeMixRGB");tint.blend_type="MULTIPLY";tint.inputs[0].default_value=1
links.new(hdri.outputs[0],tint.inputs[1]);links.new(tint.outputs[0],background.inputs["Color"])
bpy.ops.object.light_add(type="SUN")
sun=bpy.context.object;sun.data.angle=math.radians(1.1)
bpy.ops.object.camera_add();cam=bpy.context.object;sc.camera=cam;cam.data.clip_end=12000;cam.data.clip_start=.035
# Approximate aerial extinction along the sightline using the same horizon tint as the sky.
# Kept in the Blender reference and independent of the runtime render approximation.
haze_nodes=[]
for mat in bpy.data.materials:
    if not mat.use_nodes:continue
    n,l=mat.node_tree.nodes,mat.node_tree.links
    shader=n.get("Principled BSDF")
    if not shader:continue
    dist=n.new("ShaderNodeCameraData");r=n.new("ShaderNodeMath");r.operation="MULTIPLY";r.inputs[1].default_value=-.00061;l.new(dist.outputs["View Distance"],r.inputs[0])
    exp=n.new("ShaderNodeMath");exp.operation="EXPONENT";l.new(r.outputs[0],exp.inputs[0])
    emission=n.new("ShaderNodeEmission");haze_nodes.append(emission)
    mix=n.new("ShaderNodeMixShader");l.new(exp.outputs[0],mix.inputs[0]);l.new(emission.outputs[0],mix.inputs[1]);l.new(shader.outputs[0],mix.inputs[2]);l.new(mix.outputs[0],n.get("Material Output").inputs["Surface"])

px=py=-1061
fx,fy=-1061,-561
f=height(fx,fy)
shots={
"loc_luhuadu":{
"wide":((-25,-21,12),(5,13,.3),32),"approach":((-9.1,-5.8,2.17),(1.5,5.4,.85),32),
"interaction":((-6.6,1.72,1.5),(.9,3.38,.72),43),"detail":((.1,2.24,1.39),(1.65,3.25,.33),44)},
"loc_wangqitai":{
"wide":((px-5.4,py-6.4,deck+2.2),(85,-65,1),33),
"approach":((-33,-41,6.2),(5.5,-1.4,1.1),103),
"interaction":((px-4,py,deck+1.06),(px+2,py+1.9,deck+.1),38),
"detail":((1.3,2.7,1.73),(5.5,-1.4,.82),41)},
"loc_zheguiping":{
"wide":((fx-2,fy-5,f+2.9),(18,5,1),37),
"approach":((fx-5,fy-4,f+2.05),(fx+7,fy+9,f+.7),34),
"interaction":((fx,fy+1,f+1.5),(fx+7,fy+6,height(fx+7,fy+6)+.6),42),
"detail":((fx+7.8,fy+2.2,height(fx+7.8,fy+2.2)+1.67),(fx+8.1,fy+6.1,height(fx+8.1,fy+6.1)+.56),43)}}
anchors={"obj_ferry":(-.6,3.3,.53),"obj_ferry_gear":(1.75,3.27,.40),"obstacle_rockslide":(5.5,-1.4,1.1)}
# Match each close-up scan to the extents and orientation of its distant rock.
# Geometry changes with level of detail, while the occupied space stays fixed.
from postroad import scanned_fragments
from mathutils import Matrix
scan_shapes=scanned_fragments("rock_07")+scanned_fragments("boulder_01")
rock_lods=[]
for i,ob in enumerate(sorted((o for o in sc.objects if o.name.startswith("Scree block")),key=lambda o:o.name)):
    proxy=ob.data
    fine=scan_shapes[i%len(scan_shapes)].copy()
    def bounds(data):
        return [Vector([f(v.co[k] for v in data.vertices) for k in range(3)]) for f in (min,max)]
    # Use the cached mesh bounds; vertex iteration is only needed once per source mesh.
    low,high=[Vector(v) for v in (ob.bound_box[0],ob.bound_box[6])]
    src=scan_shapes[i%len(scan_shapes)]
    if "jx_low" not in src:
        bottom,top=bounds(src)
        src["jx_low"]=list(bottom);src["jx_high"]=list(top)
    bottom,top=Vector(src["jx_low"]),Vector(src["jx_high"])
    scale=Matrix.Diagonal(Vector([*(max(.001,high[k]-low[k])/max(.001,top[k]-bottom[k]) for k in range(3)),1]))
    fine.transform(Matrix.Translation(low) @ scale @ Matrix.Translation(-bottom))
    rock_lods.append((ob,proxy,fine))
layer=sc.view_layers[0]
for place in args.places.split(","):
    out=args.scratch/(place+("-cleared" if args.state=="cleared" else ""));out.mkdir(parents=True,exist_ok=True)
    for camera in args.cameras.split(","):
        for rock,proxy,fine in rock_lods:
            rock.data=fine if place=="loc_wangqitai" and camera=="detail" else proxy
        if args.mode=="flock":
            import flock
            prior=bpy.data.objects.get("Perched grey flock")
            if prior: bpy.data.objects.remove(prior,do_unlink=True)
            bpy.context.view_layer.update()
            flock.make_flock(rock_lods)
        pos,aim,lens=shots[place][camera]
        if args.mode=="portrait":pos,aim,lens=(3.05,1.80,2.14),(2.37,3.25,1.88),46
        cam.location=pos
        cam.rotation_euler=(Vector(aim)-Vector(pos)).to_track_quat("-Z","Y").to_euler()
        cam.data.lens=lens;sc.render.image_settings.media_type="IMAGE";sc.render.image_settings.file_format="PNG";bpy.context.view_layer.update()
        projected={}
        for tag,pt in anchors.items():
            uv=world_to_camera_view(sc,cam,Vector(pt))
            if .025<uv.x<.975 and .025<uv.y<.975 and uv.z>0 and (place=="loc_luhuadu" or (tag=="obstacle_rockslide" and place=="loc_wangqitai" and camera in ("approach","detail","wide"))):
                projected[tag]=[round(uv.x,5),round(1-uv.y,5)]
        if args.mode!="portrait":(out/(camera+".camera.json")).write_text(json.dumps(dict(fromMeters=pos,lookAtMeters=aim,lensMm=lens,sensorWidthMm=cam.data.sensor_width,aspect="16:9",anchors=projected),indent=2)+"\n")
        for minute in {"preview":[300],"plates":[300],"lights":[570,840,1170],"twilight":[350,1010,1055],"character":[300],"flock":[300],"portrait":[300],"truth":[370,500,700,860,1030,1110]}[args.mode]:
            solar=sun_table[place][str(minute)]
            alt,az=map(math.radians,[solar["altitudeDeg"],solar["azimuthDeg"]])
            direction=Vector((math.sin(az)*math.cos(alt),math.cos(az)*math.cos(alt),math.sin(alt)))
            sun.rotation_euler=(-direction).to_track_quat("-Z","Y").to_euler()
            daylight=max(0,min(1,(math.sin(alt)+.1)*2.1));day=max(0,min(1,math.sin(alt)*2.8))
            sun.data.energy=3.4*max(0,min(1,(math.degrees(alt)+.55)/7))
            sun.data.color=(1,.55+.43*day,.28+.66*day)
            background.inputs["Strength"].default_value=.073+.57*daylight
            tint.inputs[2].default_value=(.31+.69*daylight,.49+.51*daylight,.92+.08*daylight,1)
            sky_file=args.scratch/("sky-"+format(minute,"04")+".hdr")
            if not sky_file.exists(): raise FileNotFoundError("Run sky.py first")
            hdri.image=bpy.data.images.load(str(sky_file),check_existing=True)
            mapping.inputs["Rotation"].default_value.z=0
            twilight=max(0,1-abs(math.degrees(alt)+1)/12)
            background.inputs["Strength"].default_value=.30+.78*daylight+.88*twilight
            tint.inputs[2].default_value=(1,1,1,1)
            sun.data.energy += .85*twilight if math.degrees(alt)>-1 else 0
            for hz in haze_nodes:
                hz.inputs["Color"].default_value=(.087+.45*daylight,.13+.46*daylight,.22+.37*daylight,1)
            sc.view_settings.exposure=1.12-.76*daylight
            folder=args.scratch/"truth"/place if args.mode=="truth" else out
            folder.mkdir(parents=True,exist_ok=True)
            base=folder/(camera+("-cenjiu-" if args.mode=="character" else "-flock-" if args.mode=="flock" else "-portrait-" if args.mode=="portrait" else "-")+format(minute,"04"))
            for name in ("use_pass_normal","use_pass_z","use_pass_diffuse_color","use_pass_object_index"):
                setattr(layer,name,args.mode=="plates")
            if args.mode=="plates":
                sc.render.image_settings.media_type="MULTI_LAYER_IMAGE"
                sc.render.image_settings.file_format="OPEN_EXR_MULTILAYER"
                sc.render.image_settings.color_depth="16"
                sc.render.filepath=str(base)+".exr"
                bpy.ops.render.render(write_still=True)
                sc.render.image_settings.media_type="IMAGE"
                sc.render.image_settings.file_format="PNG"
                sc.render.image_settings.color_depth="8"
                bpy.data.images["Render Result"].save_render(str(base)+".png",scene=sc)
            else:
                sc.render.image_settings.file_format="PNG";sc.render.filepath=str(base)+".png"
                bpy.ops.render.render(write_still=True)
            print("JX_RENDER",place,camera,minute,sc.render.filepath,flush=True)
(args.scratch/"sources.json").write_text(json.dumps([p.relative_to(reserve).as_posix() for p in sorted(used_files)],indent=2))
