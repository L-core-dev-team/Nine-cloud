"""Run X1(b) on local ComfyUI with SDXL + depth ControlNet. Restrict edits to the interior of rock ID 5."""
import argparse
import io
import json
import time
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
import requests

p=argparse.ArgumentParser()
p.add_argument("scratch",type=Path)
p.add_argument("--server", choices=["http://127.0.0.1:8189","http://127.0.0.1:8188"], default="http://127.0.0.1:8189")
args=p.parse_args()
url=args.server
folder=args.scratch/"loc_wangqitai"
out=args.scratch/"x1b"
out.mkdir(exist_ok=True)
public=Path(__file__).resolve().parents[2]/"apps/web/public/tianguang/loc_wangqitai"
base=Image.open(folder/"detail-0300.png").convert("RGB")
# Inputs use identical aspect, and depth is inverted to the near-white ControlNet convention.
depth=np.array(Image.open(public/"detail.depth.png"),dtype=np.float32)
near,far=np.quantile(depth,[.01,.97])
depth=Image.fromarray((255*(1-np.clip((depth-near)/max(1,far-near),0,1))).astype("uint8")).convert("RGB")
def upload(image,name):
    b=io.BytesIO();image.resize((1024,576),Image.Resampling.LANCZOS).save(b,format="PNG")
    r=requests.post(url+"/upload/image",files={"image":(name,b.getvalue(),"image/png")},timeout=30)
    r.raise_for_status();return r.json()["name"]
def node(kind,**inputs):
    return dict(class_type=kind,inputs=inputs)
models=requests.get(url+"/object_info/ControlNetLoader",timeout=15).json()["ControlNetLoader"]["input"]["required"]["control_net_name"][0]
control=next(x for x in models if "depth-sdxl" in x.lower())
graph={
 "1":node("CheckpointLoaderSimple",ckpt_name="sd_xl_base_1.0.safetensors"),
 "2":node("LoadImage",image=upload(base,"jx-r2-wqt-rock.png")),
 "3":node("LoadImage",image=upload(depth,"jx-r2-wqt-depth.png")),
 "4":node("CLIPTextEncode",clip=["1",1],text="close photograph of weathered blue-grey sedimentary river stone, damp fissures, weathering and mineral grains, muted warm dawn grazing light, natural rock texture"),
 "5":node("CLIPTextEncode",clip=["1",1],text="animals, people, letters, illustration, glossy plastic, carving, new objects"),
 "6":node("ControlNetLoader",control_net_name=control),
 "7":node("ControlNetApplyAdvanced",positive=["4",0],negative=["5",0],control_net=["6",0],image=["3",0],strength=.86,start_percent=0,end_percent=1),
 "8":node("VAEEncode",pixels=["2",0],vae=["1",2]),
 "9":node("KSampler",model=["1",0],seed=172032,steps=16,cfg=4.5,sampler_name="dpmpp_2m",scheduler="karras",positive=["7",0],negative=["7",1],latent_image=["8",0],denoise=.27),
 "10":node("VAEDecode",samples=["9",0],vae=["1",2]),
 "11":node("SaveImage",images=["10",0],filename_prefix="jx-r2-wqt-x1b"),
}
r=requests.post(url+"/prompt",json={"prompt":graph},timeout=30)
if not r.ok: raise RuntimeError(r.text)
pid=r.json()["prompt_id"]
(out/"workflow.json").write_text(json.dumps(graph,indent=2),encoding="utf8")
for i in range(360):
    h=requests.get(url+"/history/"+pid,timeout=10).json().get(pid)
    if h:break
    time.sleep(2)
else:raise TimeoutError(pid)
if "11" not in h["outputs"]:raise RuntimeError(str(h["status"])[:2000])
r=requests.get(url+"/view",params=h["outputs"]["11"]["images"][0],timeout=30);r.raise_for_status()
raw=Image.open(io.BytesIO(r.content)).convert("RGB").resize(base.size,Image.Resampling.LANCZOS)
ids=np.asarray(Image.open(public/"detail.mask.png").resize(base.size,Image.Resampling.NEAREST))
mask=Image.fromarray(np.where(ids==5,255,0).astype("uint8")).filter(ImageFilter.MinFilter(17))
mask=Image.fromarray(np.where(ids==5,np.asarray(mask.filter(ImageFilter.GaussianBlur(2)))*.64,0).astype("uint8"))
assert np.count_nonzero(mask)>1000
candidate=Image.composite(raw,base,mask)
assert np.array_equal(np.asarray(candidate)[ids!=5],np.asarray(base)[ids!=5])
candidate.save(out/"rock-candidate.png");base.save(out/"rock-original.png");mask.save(out/"rock-mask.png")
print("X1(b) depth-conditioned crop complete, unchanged outside stone mask",pid)
