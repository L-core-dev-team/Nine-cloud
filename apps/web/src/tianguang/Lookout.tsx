import { useEffect, useRef, useState } from 'react';
import type { View } from './director';

export function Lookout({view,portrait,flock,onRock,onFailure}:{view:View;portrait:boolean;flock:boolean;onRock:(p:[number,number])=>void;onFailure:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const [ready,setReady]=useState(false);
 const alt=view.spec.light.sun?.altitudeDeg??-90,az=view.spec.light.sun?.azimuthDeg??0;
 const rocks=!view.spec.clearance && view.spec.visibleObjects.some(o=>o.id==='obstacle_rockslide');
 const boat=view.spec.visibleObjects.some(o=>o.id==='obj_ferry');
 useEffect(()=>{
  setReady(false);
  const worker=new Worker(new URL('./lookout.worker.js',import.meta.url),{type:'module'});
  worker.onmessage=({data}:{data:{bitmap:ImageBitmap;rock:[number,number]}})=>{
   const ctx=canvas.current?.getContext('2d');
   if(ctx){ctx.drawImage(data.bitmap,0,0);onRock(data.rock);setReady(true);}
   data.bitmap.close();worker.terminate();
  };
  worker.onerror=()=>{worker.terminate();onFailure();};
  worker.postMessage({portrait,altitude:alt,azimuth:az,showBoat:boat,showRocks:rocks,showFlock:flock});
  return ()=>worker.terminate();
 },[alt,az,boat,rocks,flock,portrait,onRock,onFailure]);
 return <canvas ref={canvas} width={portrait?390:1600} height={portrait?844:900} data-lookout-ready={ready} aria-hidden="true"/>;
}
