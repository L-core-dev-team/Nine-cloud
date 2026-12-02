"""Composite the actor-free matte behind photographed geometry, preserving the camera's data window.

Run with the R2 multilinear EXR directory as the sole argument. Set PYTHONPATH for
OpenEXR if necessary. Distances below are metres along the original camera ray.
"""
import sys
from pathlib import Path

import numpy as np
import OpenEXR
from PIL import Image, ImageFilter

runtime = Path(__file__).resolve().parents[1] / 'runtime'
scratch = Path(sys.argv[1])
# Layout of the distant cyclorama. The close reverse and inserts keep their physical foreground.
layouts = {
    'loc_luhuadu': {'wide': ('river', 1, .5), 'approach': ('river', 1.21, .60),
                    'interaction': ('river', 1.49, .79), 'detail': ('river', 2.6, .77)},
    'loc_wangqitai': {'wide': ('lookout', 1, .56), 'approach': ('river', 1.47, .32),
                      'interaction': ('lookout', 1.32, .36), 'detail': ('river', 2.8, .90)},
    'loc_zheguiping': {'wide': ('road', 1, .5), 'approach': ('road', 1.15, .60),
                       'interaction': ('road', 1.50, .68), 'detail': ('road', 2.08, .87)},
}
def ramp(x, lo, hi):
    t = np.clip((x-lo)/(hi-lo), 0, 1)
    return t*t*(3-2*t)

def compose(place, name, camera):
    prefix = scratch / name / (camera + '-0300')
    parts = OpenEXR.File(str(prefix.with_suffix('.exr')), separate_channels=True).parts
    channels = {k: v.pixels.astype('float32') for part in parts for k, v in part.channels.items()}
    surface = channels['ViewLayer.Object Index.X']
    distance = np.nan_to_num(channels['ViewLayer.Depth.Z'], posinf=1e6)
    plates = runtime / name
    plate = Image.open(plates / (camera+'.webp')).convert('RGB')
    size = plate.size
    painting, zoom, aim = layouts[place][camera]
    matte = Image.open(runtime/'revival'/(painting+'.webp'))
    w, h = matte.size
    crop_w, crop_h = w/zoom, h/zoom
    left, top = (w-crop_w)*aim, (h-crop_h)*.54
    sky = np.asarray(matte.crop((left, top, left+crop_w, top+crop_h)).resize(size, Image.Resampling.LANCZOS))/255.
    # Preserve visible geometry of ferry, ropes, deck and the slide, even when a shot cuts across sites.
    objects = np.isin(surface, [3, 4, 5])
    foreground = (surface == 1) * (1-ramp(distance, 7, 22))
    # The gate and its jointed beams have no separate object ID. They share the metric near-slope pass.
    if place == 'loc_zheguiping':
        foreground = (distance < 1e4) * (1-ramp(distance, 17, 27))
        if camera == 'wide':
            foreground *= .46
    if camera == 'detail':
        foreground = 1-ramp(distance, 14, 36)
    riverbank = place == 'loc_luhuadu' or (place == 'loc_wangqitai' and camera in ('approach','detail'))
    if riverbank:
        # Rocks sit on the connected near shore. The telephoto bank is over 50 m
        # from the eye; a near-object depth cutoff alone detaches it from the water.
        bank = (surface == 1) * (1-ramp(distance, 95, 155))
        foreground = np.maximum(foreground, bank)
    if place == 'loc_wangqitai' and camera == 'interaction':
        # The plank ends and rail post meet the hillside below them.
        foreground = np.maximum(foreground,(surface==1)*(1-ramp(distance,45,90)))
    keep = np.maximum(objects, foreground)
    # Keep the photographed water contact immediately under the hull and its attached gear.
    contact = Image.fromarray((255*(surface==3)).astype('uint8')).filter(ImageFilter.GaussianBlur(6))
    keep = np.maximum(keep, .54*np.asarray(contact)/255.*(surface==2))
    coverage = np.asarray(Image.fromarray(np.uint8(255*np.clip(keep,0,1))).resize(size,Image.Resampling.LANCZOS).filter(ImageFilter.GaussianBlur(.55)))/255.
    color = np.asarray(plate)/255.
    albedo = np.asarray(Image.open(plates/(camera+'.albedo.webp')).convert('RGB').resize(size, Image.Resampling.BILINEAR))/255.
    normals = channels['ViewLayer.Normal.X']*.47 + channels['ViewLayer.Normal.Z']*.64
    rake = np.clip(normals,0,1)
    # Edge-facing planes catch a thin warm light while the darks keep blue skylight.
    luminance = color @ [.2126,.7152,.0722]
    base = np.clip((color-.035)*1.48 + .018,0,1)
    warm = (rake**2 * (.14 + .34*luminance))[...,None]
    graded = np.clip(base*[.90,.94,1.04] + warm*[.50,.24,.045] + albedo*.052,0,1)
    result = sky*(1-coverage[...,None])+graded*coverage[...,None]
    Image.fromarray(np.uint8(np.clip(result,0,1)*255+.5)).save(plates/(camera+'.paint.webp'),quality=91,method=5)

for location, cameras in layouts.items():
    for name in [location,location+'-cleared']:
        if not (runtime/name).is_dir():
            continue
        for camera in cameras:
            compose(location,name,camera)
