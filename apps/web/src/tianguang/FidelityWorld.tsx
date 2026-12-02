import { useEffect, useRef, type CSSProperties } from 'react';
import { Lookout } from './Lookout';
import type { Camera, View } from './director';

export type Edition='fidelity'|'afterlight';
type Coordinate=[number,number];
export type Shot={kind:'silk'|'tide'|'dialogue'|'portrait'|'lookout';points:Record<string,Coordinate>;portrait:boolean;panoramic:boolean};
export function composeShot(edition:Edition, view:View, camera:Camera, talk:boolean, portrait:boolean):Shot|null {
  const {placeId,gameMinute,sublocationId}=view.spec.stand;
  const minute=((gameMinute%1440)+1440)%1440;
  if (sublocationId) return null;
  if (placeId==='loc_luhuadu' && (camera==='interaction' || camera==='detail') && talk && minute>=285 && minute<=375 && view.npcs.some(n=>n.id==='npc_cenjiu')) {
    return {kind:camera==='detail'?'portrait':'dialogue',points:{},portrait,panoramic:false};
  }
  if(camera!=='wide' && camera!=='approach')return null;
  if (placeId==='loc_wangqitai' && edition==='fidelity' && typeof OffscreenCanvas!=='undefined' && camera==='wide') {
    return {kind:'lookout',portrait,panoramic:true,points:{obstacle_rockslide:portrait?[.68,.38]:[.665,.55]}};
  }
  if(placeId!=='loc_luhuadu')return null;
  const tide=edition==='afterlight', wide=camera==='wide';
  const ferry:Coordinate=tide ? (portrait?[.42,.56]:[.44,.59]) : (portrait?[.44,.665]:[.54,.74]);
  const rock:Coordinate=tide ? (portrait?[.78,.552]:[.835,.578]) : (portrait?[.79,.74]:[.828,.75]);
  if(!wide && tide) ferry[0]-=.075;
  return {kind:tide?'tide':'silk',portrait,panoramic:wide,points:{obj_ferry:ferry,obj_ferry_gear:[ferry[0]+.035,ferry[1]],obstacle_rockslide:rock}};
}

// A pictorial exposure curve. Solar altitude selects the palette. The wave
// bands describe an artist's water surface, not a solved fluid simulation.
function drawTide(ctx:CanvasRenderingContext2D,w:number,h:number,alt:number,minute:number,portrait:boolean){
 const clamp=(x:number)=>Math.max(0,Math.min(1,x));
 const day=clamp((alt+4)/33), twilight=clamp(1-Math.abs(alt-1)/13);
 const dusk=minute%1440>720, horizon=h*(portrait?.55:.577),sx=w*(dusk?.32:.69);
 const mix=(a:number[],b:number[],k:number)=>a.map((v,i)=>v+(b[i]!-v)*k);
 const color=(a:number[])=>'rgb('+a.map(n=>Math.round(n)).join(',')+')';
 const zenith=mix([8,14,33],[94,150,173],day);
 const edge=mix(mix([27,37,64],[211,220,201],day),dusk?[215,116,91]:[225,174,126],twilight*.85);
 const water=mix([8,15,32],[46,91,107],day);
 const sky=ctx.createLinearGradient(0,0,0,horizon);sky.addColorStop(0,color(zenith));sky.addColorStop(.71,color(mix(zenith,edge,.35)));sky.addColorStop(1,color(edge));ctx.fillStyle=sky;ctx.fillRect(0,0,w,horizon);
 const sea=ctx.createLinearGradient(0,horizon,0,h);sea.addColorStop(0,color(mix(edge,water,.58)));sea.addColorStop(.48,color(water));sea.addColorStop(1,color(mix(water,[4,12,24],.7)));ctx.fillStyle=sea;ctx.fillRect(0,horizon,w,h-horizon);
 let seed=790216;const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let layer=0;layer<3;layer++){
  ctx.fillStyle=color(mix(edge,water,.2+layer*.18));ctx.beginPath();ctx.moveTo(0,horizon);
  for(let x=0;x<=w+2;x+=2){const t=x/w;const bank=Math.max(0,1-t*(1.7+layer))**1.5+Math.max(0,(t-.84)*4);
   const folds=.54+.23*Math.sin(t*16+layer*1.8)+.13*Math.cos(t*54)+.06*Math.sin(t*117);
   ctx.lineTo(x,horizon-bank*folds*h*(.1-layer*.026));}
  ctx.lineTo(w,horizon+1);ctx.fill();
 }
 const light=ctx.createLinearGradient(0,0,w,0);for(const [t,alpha] of [[0,.02],[sx/w-.16,.14],[sx/w,.94],[sx/w+.17,.17],[1,.02]] as const)light.addColorStop(t,'rgba(255,198,135,'+alpha*(.23+.75*twilight)+')');
 ctx.fillStyle=light;ctx.fillRect(0,horizon,w,Math.max(1,h*.0017));
 for(let i=0;i<1800;i++){const z=rand()**1.7,x=rand()*w,y=horizon+z*(h-horizon);const shine=Math.exp(-((x-sx)**2)/(w*w*(.003+.024*z)));
  ctx.fillStyle='rgba(229,209,174,'+(.018+rand()*.06+shine*.18*twilight)+')';ctx.fillRect(x,y,(.002+rand()*.04)*w*(.35+z),.35+z*.7);}
 if(alt>-.7 && alt<22){const sy=horizon-h*Math.sin(alt*Math.PI/180)*.96;const halo=ctx.createRadialGradient(sx,sy,0,sx,sy,h*.13);halo.addColorStop(0,'rgba(255,220,167,.34)');halo.addColorStop(1,'rgba(255,219,169,0)');ctx.fillStyle=halo;ctx.fillRect(sx-h*.13,sy-h*.13,h*.26,h*.26);ctx.fillStyle='#f7d5a6';ctx.beginPath();ctx.arc(sx,sy,h*.006,0,Math.PI*2);ctx.fill();}
}
export function FidelityWorld({view,shot,flock,onRock,onFailure}:{view:View;shot:Shot;flock:boolean;onRock:(p:Coordinate)=>void;onFailure:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null);
 const minute=view.spec.stand.gameMinute,alt=view.spec.light.sun?.altitudeDeg??-10;
 const period=alt < -5?'night':alt>16?'day':minute%1440>720?'dusk':'dawn';
 useEffect(()=>{
  const el=canvas.current;if(!el||shot.kind!=='tide')return;
  const render=()=>{const ratio=Math.min(1.5,window.devicePixelRatio||1);const w=el.clientWidth,h=el.clientHeight;if(w<1||h<1)return;
   el.width=Math.round(w*ratio);el.height=Math.round(h*ratio);const ctx=el.getContext('2d');if(ctx){ctx.scale(ratio,ratio);drawTide(ctx,w,h,alt,minute,shot.portrait);}};
  render();const observer=new ResizeObserver(render);observer.observe(el);return()=>observer.disconnect();
 },[shot.kind,shot.portrait,alt,minute]);
 const surface=shot.portrait?'phone':'desktop';
 const src=shot.kind==='dialogue'?'conversation.webp':shot.kind==='lookout'?'dawn-study-'+surface+'.webp':'scroll-'+period+'-'+surface+'.webp';
 const objs=view.spec.visibleObjects.map(o=>o.id),ferry=shot.points.obj_ferry,rock=shot.points.obstacle_rockslide;
 function at(p:Coordinate):CSSProperties{return {left:p[0]*100+'%',top:p[1]*100+'%'};}
 return <div className={'jx-painted '+shot.kind} data-artwork={shot.kind} data-period={period} data-distance={shot.panoramic?'far':'near'} aria-hidden="true">
  {shot.kind==='portrait'?<img className="jx-ferryman-study" src="/tianguang/revival/cenjiu.webp" alt=""/>:shot.kind==='lookout'?<Lookout view={view} portrait={shot.portrait} flock={flock} onRock={onRock} onFailure={onFailure}/>:shot.kind==='tide'?<canvas ref={canvas}/>:<img src={'/tianguang/fidelity/'+src} alt=""/>}
  {ferry&&objs.includes('obj_ferry')&&<svg className="ink-skiff" style={at(ferry)} viewBox="0 0 120 58"><path d="M1 40Q50 51 117 36Q94 59 26 52Z"/>{view.npcs.some(n=>n.id==='npc_cenjiu')&&<g><path d="M78 35l2-18 4-6 4 4 2 19zM76 13l9-8 10 7z"/><path d="M96 0L76 56" fill="none" stroke="currentColor" strokeWidth="1.4"/></g>}</svg>}
  {rock && view.spec.clearance && <svg className="ink-current" data-state-layer="open-channel" style={at(rock)} viewBox="0 0 140 36">
    <g fill="none" stroke="currentColor" strokeLinecap="round"><path d="M4 18q18-2 30 0t29-1m9 0 23-1m7 0 23-2M20 23q18-3 38-1t37-2M37 28q21-3 34-2"/></g>
  </svg>}
  {shot.kind!=='lookout'&&rock&&(objs.includes('obstacle_rockslide')||flock)&&!view.spec.clearance&&<svg className="ink-bank" style={at(rock)} viewBox="0 0 92 40"><path d="m0 35 13-13 11 1 9-18 17 2 8 12 9-5 12 10 5 1 8 12-47 2z"/>{flock&&<path data-state-layer="flock" d="m26 7 3 2 3-3m12-3 3 2 2-2m12 5 4 2 3-3" fill="none" stroke="currentColor"/>}</svg>}
 </div>;
}
