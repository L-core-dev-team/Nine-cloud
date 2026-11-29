"""Blender 5.3 天空参考渲染（仅研究用）。

用法：
  blender -b --factory-startup --python blender_sky.py -- \
      --elev 5 --rot 90 --type MULTIPLE_SCATTERING --out out/sky_ms_e5.npy

输出：线性场景辐亮度（float32，top-left 原点，RGBA），以及可选 EXR。
相机使用等距柱状全景（EQUIRECTANGULAR），中心朝向 +X（东）。
"""
import bpy
import sys
import numpy as np
from math import radians

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []

def arg(name, default=None):
    if name in argv:
        return argv[argv.index(name) + 1]
    return default

elev = float(arg("--elev", "5"))
rot = float(arg("--rot", "90"))
sky_type = arg("--type", "MULTIPLE_SCATTERING")
out = arg("--out", "sky.npy")
res_x = int(arg("--resx", "512"))
res_y = int(arg("--resy", "256"))
air = float(arg("--air", "1.0"))
aerosol = float(arg("--aerosol", "1.0"))
ozone = float(arg("--ozone", "1.0"))
altitude = float(arg("--altitude", "0.0"))
sun_disc = arg("--sun-disc", "0") == "1"
albedo = float(arg("--albedo", "0.0"))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

world = bpy.data.worlds.new("JXSky")
scene.world = world
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
sky = nt.nodes.new("ShaderNodeTexSky")
sky.sky_type = sky_type
sky.sun_elevation = radians(elev)
sky.sun_rotation = radians(rot)
sky.sun_disc = sun_disc
sky.altitude = altitude
sky.air_density = air
sky.aerosol_density = aerosol
sky.ozone_density = ozone
sky.ground_albedo = albedo
bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs["Strength"].default_value = 1.0
out_node = nt.nodes.new("ShaderNodeOutputWorld")
nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
nt.links.new(bg.outputs["Background"], out_node.inputs["Surface"])

cam_data = bpy.data.cameras.new("PanoCam")
cam_data.type = "PANO"
cam_data.panorama_type = "EQUIRECTANGULAR"
cam = bpy.data.objects.new("PanoCam", cam_data)
scene.collection.objects.link(cam)
cam.location = (0, 0, 0)
# 全景中心朝向 +X（东）；Blender 相机本地 -Z 为视线方向
from mathutils import Vector
direction = Vector((1.0, 0.0, 0.0))
cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
scene.camera = cam

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 1
scene.cycles.use_denoising = False
scene.render.resolution_x = res_x
scene.render.resolution_y = res_y
scene.render.resolution_percentage = 100
scene.render.film_transparent = False
scene.render.image_settings.file_format = "OPEN_EXR"
scene.render.image_settings.color_depth = "32"
scene.render.image_settings.exr_codec = "ZIP"
exr_path = str(out).replace(".npy", ".exr")
scene.render.filepath = exr_path
# 输出线性数据，不做显示变换
scene.view_settings.view_transform = "Raw"
scene.view_settings.look = "None"
scene.view_settings.exposure = 0.0
scene.view_settings.gamma = 1.0

bpy.ops.render.render(write_still=True)

img = bpy.data.images.load(exr_path)
w, h = img.size
pixels = np.empty(w * h * 4, dtype=np.float32)
img.pixels.foreach_get(pixels)
pixels = pixels.reshape(h, w, 4)[::-1]  # Blender 原点左下，翻到左上
np.save(out, pixels)
print("WROTE", out, pixels.shape, "mean", float(pixels[..., :3].mean()),
      "max", float(pixels[..., :3].max()))
