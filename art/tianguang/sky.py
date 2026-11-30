"""Light a clear game-day sky with a calibrated solar direction and scanned cloud structure.

This is a display-oriented sky model, not a spectral atmosphere solver. The source HDR
contributes cloud structure only; no photographed landscape or second sun is sampled.
"""
from pathlib import Path
import cv2
import json
import numpy as np
import os
import sys

scratch=Path(sys.argv[1])
r=Path(os.environ["JX_ART_RESERVE"])
raw=cv2.imread(str(r/"02_HDRI/cloud_layers/cloud_layers_2k.hdr"),-1)[:,:,::-1]
h,w=512,1024
u,v=np.meshgrid((np.arange(w)+.5)/w,(np.arange(h)+.5)/h)
lat=(.5-v)*np.pi
ang=(.5-u)*np.pi*2
# Blender's equirectangular environment maps +X to centre and +Y to the left.
directions=np.stack([np.cos(ang)*np.cos(lat),np.sin(ang)*np.cos(lat),np.sin(lat)],axis=-1)
clouds=cv2.resize(raw,(w,h))
clouds=clouds[:,:,0]/np.maximum(.03,clouds[:,:,2])
# Reflect the upper sky in the lower hemisphere for illumination at the horizon.
clouds=clouds[np.clip((h*.40-np.abs(np.sin(lat))*h*.64).astype(int),0,h//2-12),np.broadcast_to(np.arange(w),(h,w))]
clouds=np.clip((clouds-.44)*2.3,0,1)
log=json.loads((scratch/"sun.json").read_text(encoding="utf-8-sig"))
for m,sun in log["loc_luhuadu"].items():
    alt,az=np.radians([sun['altitudeDeg'],sun['azimuthDeg']])
    elev=np.maximum(.0,np.sin(lat));day=np.clip((np.degrees(alt)+5)/13,0,1)
    noon=np.clip(np.sin(alt)*2.25,0,1)
    sky=np.zeros((h,w,3))
    horizon=(np.array([.86,.60,.43])*(1-noon)+np.array([.60,.77,.93])*noon)*day+np.array([.018,.032,.075])
    zenith=(np.array([.16,.26,.48])*(1-noon)+np.array([.11,.34,.69])*noon)*day+np.array([.004,.011,.035])
    blend=elev[:,:,None]**.55
    sky=horizon*(1-blend)+zenith*blend
    l=np.array([np.cos(alt)*np.sin(az),np.cos(alt)*np.cos(az),np.sin(alt)])
    dot=np.clip(directions@l,-1,1);theta=np.arccos(dot)
    gold=np.exp(-theta**1.4/.27)[:,:,None]
    sky+=gold*np.array([2.3,.86,.24])*day*(1-noon*.72)
    cloudshade=np.array([.32,.32,.40])*(1-noon)+np.array([.78,.84,.90])*noon
    sky=sky*(1-.46*clouds[:,:,None])+clouds[:,:,None]*(cloudshade*day+np.array([.008,.01,.016]))*.41
    sky+=np.exp(-theta**2/.00024)[:,:,None]*np.array([9.5,4.9,1.7])*day
    out=scratch/f"sky-{int(m):04d}.hdr"
    cv2.imwrite(str(out),sky[:,:,::-1].astype("float32"))
