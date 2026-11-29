"""X3 场景：芦花渡抽象地形 + 石块 + 木桩，Cycles 真值与 G-buffer。

用法：
  blender -b --factory-startup --python blender_x3.py -- --elev 35 --az 205 --out out/x3_e35 --resx 384 --resy 216

输出：
  <out>_beauty.npy, _albedo.npy, _normal.npy, _depth.npy, _index.npy, _scene.json
所有 npy 为 (H,W,4) float32，top-left 原点，线性值。
"""
import bpy
import sys
import os
import json
import numpy as np
from math import radians
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default

elev = float(arg("--elev", "35"))
az = float(arg("--az", "205"))
out_prefix = arg("--out", "out/x3")
resx = int(arg("--resx", "384"))
resy = int(arg("--resy", "216"))
samples = int(arg("--samples", "64"))
sun_strength = float(arg("--sun", "50"))

# ---------------- 场景 ----------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = samples
scene.cycles.use_denoising = samples >= 16
scene.cycles.denoiser = "OPENIMAGEDENOISE"
scene.cycles.max_bounces = 3
scene.cycles.diffuse_bounces = 3
scene.cycles.glossy_bounces = 0
scene.cycles.transmission_bounces = 0
scene.render.resolution_x = resx
scene.render.resolution_y = resy
scene.render.resolution_percentage = 100
scene.render.film_transparent = False
scene.render.image_settings.file_format = "OPEN_EXR"
scene.render.image_settings.color_depth = "32"
scene.render.image_settings.exr_codec = "ZIP"
scene.view_settings.view_transform = "Raw"
scene.view_settings.look = "None"
scene.view_settings.exposure = 0.0
scene.view_settings.gamma = 1.0

# 地形：值噪声 fBm
def vnoise(x, y, seed):
    xi, yi = np.floor(x).astype(int), np.floor(y).astype(int)
    xf, yf = x - xi, y - yi
    u = xf * xf * (3 - 2 * xf); v = yf * yf * (3 - 2 * yf)

    def h(i, j):
        n = (i * 374761393 + j * 668265263 + seed * 1442695041) & 0xFFFFFFFF
        n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFFFF) / float(0xFFFFFF)

    a, b = h(xi, yi), h(xi + 1, yi)
    c, d = h(xi, yi + 1), h(xi + 1, yi + 1)
    return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v

def fbm(x, y, seed=11, octaves=4):
    out = np.zeros_like(x, dtype=float); amp = 0.5; freq = 1.0
    for o in range(octaves):
        out += amp * vnoise(x * freq, y * freq, seed + o * 17)
        amp *= 0.5; freq *= 2.0
    return out

N = 97
xs = np.linspace(-30, 30, N); ys = np.linspace(-30, 30, N)
X, Y = np.meshgrid(xs, ys)
H = 4.0 * (fbm(X / 14.0, Y / 14.0, 11, 4) - 0.5) + 0.8 * (fbm(X / 4.5, Y / 4.5, 31, 3) - 0.5)
# 一条浅沟，暗示河道
H -= 1.4 * np.exp(-((X + 6.0) / 3.6) ** 2)
verts = [(float(X[i, j]), float(Y[i, j]), float(H[i, j])) for i in range(N) for j in range(N)]
faces = []
for i in range(N - 1):
    for j in range(N - 1):
        a = i * N + j; b = a + 1; c = a + N; d = c + 1
        faces.append((a, b, d, c))
mesh = bpy.data.meshes.new("Terrain")
mesh.from_pydata(verts, [], faces)
mesh.update()
terrain = bpy.data.objects.new("Terrain", mesh)
scene.collection.objects.link(terrain)

mat_terrain = bpy.data.materials.new("TerrainMat"); mat_terrain.use_nodes = True
bsdf = mat_terrain.node_tree.nodes["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = (0.33, 0.30, 0.25, 1)
bsdf.inputs["Roughness"].default_value = 1.0
bsdf.inputs["Specular IOR Level"].default_value = 0.0
terrain.data.materials.append(mat_terrain)
terrain.color = (0.33, 0.30, 0.25, 1)
terrain.pass_index = 0
for p in mesh.polygons:
    p.use_smooth = True

# 石块
rocks = []
rock_params = [(-3.0, 1.0, 0.9), (2.5, 3.0, 1.4), (7.0, 8.0, 1.9), (-8.0, 6.0, 1.1), (0.5, -2.0, 0.7)]
mat_rock = bpy.data.materials.new("RockMat"); mat_rock.use_nodes = True
rb = mat_rock.node_tree.nodes["Principled BSDF"]
rb.inputs["Base Color"].default_value = (0.42, 0.40, 0.37, 1)
rb.inputs["Roughness"].default_value = 0.85
rb.inputs["Specular IOR Level"].default_value = 0.0
for k, (px, py, r) in enumerate(rock_params):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=r, location=(px, py, 0.0))
    ob = bpy.context.object
    ob.name = f"Rock{k}"
    # 压扁并贴地
    ob.scale = (1.0, 0.85, 0.55)
    # 找到该点地形高度（最近格点）
    ix = int(round((px + 30) / 60 * (N - 1))); iy = int(round((py + 30) / 60 * (N - 1)))
    ob.location.z = float(H[iy, ix]) + r * 0.25
    ob.data.materials.append(mat_rock)
    ob.color = (0.42, 0.40, 0.37, 1)
    ob.pass_index = 1
    rocks.append({"name": ob.name, "pos": [px, py, float(ob.location.z)], "radius": r,
                  "scale": [1.0, 0.85, 0.55]})

# 木桩
mat_wood = bpy.data.materials.new("WoodMat"); mat_wood.use_nodes = True
wb = mat_wood.node_tree.nodes["Principled BSDF"]
wb.inputs["Base Color"].default_value = (0.22, 0.15, 0.10, 1)
wb.inputs["Roughness"].default_value = 0.9
wb.inputs["Specular IOR Level"].default_value = 0.0
posts = []
for k, (px, py) in enumerate([(-4.0, -1.0), (-1.5, 2.0), (3.5, -3.0)]):
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.14, depth=3.0, location=(px, py, 1.5))
    ob = bpy.context.object
    ob.name = f"Post{k}"
    ix = int(round((px + 30) / 60 * (N - 1))); iy = int(round((py + 30) / 60 * (N - 1)))
    ob.location.z = float(H[iy, ix]) + 1.4
    ob.data.materials.append(mat_wood)
    ob.color = (0.22, 0.15, 0.10, 1)
    ob.pass_index = 2
    posts.append({"name": ob.name, "pos": [px, py, float(ob.location.z)], "radius": 0.14, "height": 3.0})

# 墙体与屋舍：制造可见的长影与遮挡
mat_stone = bpy.data.materials.new("StoneMat"); mat_stone.use_nodes = True
sb = mat_stone.node_tree.nodes["Principled BSDF"]
sb.inputs["Base Color"].default_value = (0.52, 0.50, 0.46, 1)
sb.inputs["Roughness"].default_value = 1.0
sb.inputs["Specular IOR Level"].default_value = 0.0
boxes = []
def add_box(name, cx, cy, sx, sy, sz, color, idx=3):
    ix = int(round((cx + 30) / 60 * (N - 1))); iy = int(round((cy + 30) / 60 * (N - 1)))
    z0 = float(H[iy, ix])
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(cx, cy, z0 + sz / 2))
    ob = bpy.context.object
    ob.name = name
    ob.scale = (sx, sy, sz)
    ob.data.materials.append(mat_stone)
    ob.color = color
    ob.pass_index = idx
    boxes.append({"name": name, "min": [cx - sx / 2, cy - sy / 2, z0],
                  "max": [cx + sx / 2, cy + sy / 2, z0 + sz]})
add_box("Wall", -1.0, 4.5, 8.0, 0.5, 2.8, (0.52, 0.50, 0.46, 1))
add_box("Hut", 8.5, 11.0, 4.0, 4.0, 3.4, (0.46, 0.42, 0.36, 1))

# 相机
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 35.0
cam_data.sensor_width = 36.0
cam_data.sensor_fit = "HORIZONTAL"
cam_data.clip_start = 0.1
cam_data.clip_end = 200.0
cam_data.dof.use_dof = False
cam = bpy.data.objects.new("Cam", cam_data)
scene.collection.objects.link(cam)
cam.location = (0.0, -24.0, 3.2)
view_dir = Vector((0.0, 1.0, -0.07)).normalized()
cam.rotation_euler = view_dir.to_track_quat("-Z", "Y").to_euler()
scene.camera = cam

# 太阳
sun_dir = Vector((np.cos(radians(elev)) * np.sin(radians(az)),
                  np.cos(radians(elev)) * np.cos(radians(az)),
                  np.sin(radians(elev))))
sun_data = bpy.data.lights.new("Sun", type="SUN")
sun_data.energy = sun_strength
sun_data.angle = radians(0.545)
sun = bpy.data.objects.new("Sun", sun_data)
scene.collection.objects.link(sun)
sun.rotation_euler = (-sun_dir).to_track_quat("-Z", "Y").to_euler()

# 世界天空：Blender 5.3 多重散射
world = bpy.data.worlds.new("Sky")
scene.world = world
world.use_nodes = True
nt = world.node_tree; nt.nodes.clear()
sky = nt.nodes.new("ShaderNodeTexSky")
sky.sky_type = "MULTIPLE_SCATTERING"
sky.sun_elevation = radians(elev)
sky.sun_rotation = radians(az)
sky.sun_disc = False
sky.altitude = 0.0
sky.air_density = 1.0
sky.aerosol_density = 1.0
sky.ozone_density = 1.0
sky.ground_albedo = 0.0
bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs["Strength"].default_value = 1.0
outn = nt.nodes.new("ShaderNodeOutputWorld")
nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
nt.links.new(bg.outputs["Background"], outn.inputs["Surface"])

# ---------------- G-buffer 材质 ----------------
def emission_material(name, color_expr, strength_expr=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree; t.nodes.clear()
    out = t.nodes.new("ShaderNodeOutputMaterial")
    em = t.nodes.new("ShaderNodeEmission")
    t.links.new(em.outputs["Emission"], out.inputs["Surface"])
    if strength_expr is not None:
        t.links.new(strength_expr, em.inputs["Strength"])
    t.links.new(color_expr, em.inputs["Color"])
    return m

# albedo：Object Info Color
m_albedo = bpy.data.materials.new("BufAlbedo"); m_albedo.use_nodes = True
t = m_albedo.node_tree; t.nodes.clear()
out = t.nodes.new("ShaderNodeOutputMaterial"); em = t.nodes.new("ShaderNodeEmission")
oi = t.nodes.new("ShaderNodeObjectInfo")
t.links.new(oi.outputs["Color"], em.inputs["Color"])
t.links.new(em.outputs["Emission"], out.inputs["Surface"])

# normal：Geometry Normal * 0.5 + 0.5
m_normal = bpy.data.materials.new("BufNormal"); m_normal.use_nodes = True
t = m_normal.node_tree; t.nodes.clear()
out = t.nodes.new("ShaderNodeOutputMaterial"); em = t.nodes.new("ShaderNodeEmission")
geo = t.nodes.new("ShaderNodeNewGeometry"); vm = t.nodes.new("ShaderNodeVectorMath")
vm.operation = "MULTIPLY_ADD"; vm.inputs[1].default_value = (0.5, 0.5, 0.5); vm.inputs[2].default_value = (0.5, 0.5, 0.5)
t.links.new(geo.outputs["Normal"], vm.inputs[0])
t.links.new(vm.outputs["Vector"], em.inputs["Color"])
t.links.new(em.outputs["Emission"], out.inputs["Surface"])

# depth：Camera Data View Distance 作为 Emission Strength
m_depth = bpy.data.materials.new("BufDepth"); m_depth.use_nodes = True
t = m_depth.node_tree; t.nodes.clear()
out = t.nodes.new("ShaderNodeOutputMaterial"); em = t.nodes.new("ShaderNodeEmission")
cd = t.nodes.new("ShaderNodeCameraData")
em.inputs["Color"].default_value = (1, 1, 1, 1)
t.links.new(cd.outputs["View Distance"], em.inputs["Strength"])
t.links.new(em.outputs["Emission"], out.inputs["Surface"])

# index：Object Info Object Index → 除以 255
m_index = bpy.data.materials.new("BufIndex"); m_index.use_nodes = True
t = m_index.node_tree; t.nodes.clear()
out = t.nodes.new("ShaderNodeOutputMaterial"); em = t.nodes.new("ShaderNodeEmission")
oi = t.nodes.new("ShaderNodeObjectInfo"); div = t.nodes.new("ShaderNodeMath")
div.operation = "DIVIDE"; div.inputs[1].default_value = 255.0
t.links.new(oi.outputs["Object Index"], div.inputs[0])
t.links.new(div.outputs["Value"], em.inputs["Color"])
t.links.new(em.outputs["Emission"], out.inputs["Surface"])

all_meshes = ([terrain] + [bpy.data.objects[r["name"]] for r in rocks]
              + [bpy.data.objects[p["name"]] for p in posts]
              + [bpy.data.objects[b["name"]] for b in boxes])
orig = {ob.name: [m for m in ob.data.materials] for ob in all_meshes}

def set_buffer(mat):
    bpy.context.view_layer.material_override = mat
    scene.view_layers[0].material_override = mat
    bg.inputs["Strength"].default_value = 0.0
    bpy.context.view_layer.update()

def restore():
    bpy.context.view_layer.material_override = None
    scene.view_layers[0].material_override = None
    bg.inputs["Strength"].default_value = 1.0
    bpy.context.view_layer.update()

def render_save(path):
    path = os.path.abspath(path)
    scene.render.filepath = path
    print("BUFRENDER", os.path.basename(path), "override",
          bpy.context.view_layer.material_override.name if bpy.context.view_layer.material_override else None,
          "ctxvl", bpy.context.view_layer.name, "vl0", scene.view_layers[0].name)
    bpy.ops.render.render(write_still=True)
    return path

# 真值
render_save(out_prefix + "_beauty.exr")
# G-buffers
set_buffer(m_albedo); render_save(out_prefix + "_albedo.exr")
set_buffer(m_normal); render_save(out_prefix + "_normal.exr")
set_buffer(m_depth); render_save(out_prefix + "_depth.exr")
set_buffer(m_index); render_save(out_prefix + "_index.exr")
restore()

# 相机矩阵
R = np.array(cam.matrix_world.to_3x3())
loc = np.array(cam.location)
scene_info = {
    "sun_elev": elev, "sun_az": az, "sun_strength": sun_strength,
    "sun_dir": list(sun_dir),
    "camera_loc": loc.tolist(), "camera_R": R.tolist(),
    "lens_mm": 35.0, "sensor_mm": 36.0, "res": [resx, resy],
    "terrain": {"N": N, "size": 60.0, "H": H.tolist()},
    "rocks": rocks, "posts": posts, "boxes": boxes,
}
with open(out_prefix + "_scene.json", "w") as f:
    json.dump(scene_info, f)
print("X3DONE", out_prefix)
