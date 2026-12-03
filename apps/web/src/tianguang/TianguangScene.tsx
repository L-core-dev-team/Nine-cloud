import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { SceneSpec } from '@jiuxiao/scene';
import { mountTianguangRenderer, platePath } from './renderer';
import type { Camera, Citation, Mode, View } from './director';
import { ScrollWorld } from './ScrollWorld';
import { Soundscape } from './Soundscape';
import './tianguang.css';
import './revival.css';
import { FidelityWorld,composeShot,type Edition } from './FidelityWorld';
import './fidelity.css';
import { ValleyAir, BodyStudy, PatrolFigure, skyWords } from './ValleyAir';
import './r3.css';

type Art = 'atlas'|'scroll'|'classic'|Edition;
function initialArt():Art {
  try {const saved=localStorage.getItem('jx.tianguang.art'); return saved==='scroll'||saved==='classic'||saved==='atlas'||saved==='afterlight'?saved:'fidelity';} catch {return 'fidelity';}
}

const cameras: Record<Camera,string> = {wide:'远望',approach:'平视',interaction:'近景',detail:'细察'};
type Point = [number,number];
type Projection = Record<string,Point>;
export type InkCue = {key:string; objectId:string; label:string; phase:'writing'|'landed'|'unknown'|'clarify'};

function usePlate(spec: SceneSpec, camera:Camera, textOnly:boolean) {
  const photo = platePath({...spec.stand, camera, cleared:spec.clearance});
  const [projected,setProjected] = useState<{photo:string;points:Projection}>();
  useEffect(()=>{
    if(textOnly)return;
    const controller = new AbortController();
    void fetch(photo+'.camera.json',{signal:controller.signal}).then(async r=>{
      if (!r.ok) return;
      const data = await r.json() as {anchors?:Record<string,unknown>};
      const points:Projection={};
      for (const [id,p] of Object.entries(data.anchors??{})) {
        if(Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&n>=0&&n<=1)) points[id]=[p[0],p[1]];
      }
      if (!controller.signal.aborted) setProjected({photo,points});
    }).catch(()=>{});
    return ()=>controller.abort();
  },[photo,textOnly]);
  return {photo,points:!textOnly && projected?.photo===photo?projected.points:{}, ready:textOnly || projected?.photo===photo};
}

type Quality = 'auto'|'webgl2'|'text';
function ArtSurface({spec,camera,photo,onTier,quality,painted}:{painted:boolean;spec:SceneSpec;camera:Camera;photo:string;quality:Quality;onTier:(s:string)=>void}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const active=useRef<Awaited<ReturnType<typeof mountTianguangRenderer>> | null>(null);
  const frame={painted,placeId:spec.stand.placeId,camera,cleared:spec.clearance,sublocationId:spec.stand.sublocationId,gameMinute:spec.stand.gameMinute,sun:spec.light.sun};
  const latest=useRef(frame);latest.current=frame;
  useEffect(()=>{
    const controller=new AbortController();
    if(canvas.current) void mountTianguangRenderer(canvas.current,latest.current,{signal:controller.signal,onTier,prefer:quality}).then(engine=>{
      if(controller.signal.aborted) {engine.dispose();return;}
      active.current=engine;
      void engine.update(latest.current);
    }).catch(()=>{if(!controller.signal.aborted)onTier('T0');});
    return ()=>{controller.abort();active.current?.dispose();active.current=null;};
  },[onTier,quality,painted]);
  useEffect(()=>{if(active.current) void active.current.update(latest.current);},[photo,spec]);
  return <><img className="tg-plate" src={photo+(painted?'.paint.webp':'.webp')} alt="" draggable={false} onError={e=>{e.currentTarget.style.visibility='hidden';}} onLoad={e=>{e.currentTarget.style.visibility='visible';}}/><canvas ref={canvas} className="tg-canvas" aria-hidden="true"/></>;
}

export function TianguangScene({view,camera,mode,setCamera,setMode,add,openJourney,exit,cue,duration,skip,locked,unlock,stamina=null,openJournal,preparePractice,speakerId}:{
  speakerId?:string|undefined;view:View;camera:Camera;mode:Mode;setCamera:(v:Camera)=>void;setMode:(v:Mode)=>void;
  add:(value:Citation)=>void;openJourney:()=>void;exit:()=>void;cue:InkCue|null;duration:number;
  skip:()=>void;locked:boolean;unlock:()=>void;stamina?:number|null;openJournal?:()=>void;preparePractice?:(()=>void)|undefined;
}) {
  const spec=view.spec;
  const [art,setArt]=useState<Art>(initialArt);
  function changeArt(next:Art) {
    setArt(next);setPicking(null);
    try{localStorage.setItem('jx.tianguang.art',next);}catch{/* Current page still switches. */}
  }
  const scene=useRef<HTMLDivElement>(null);
  const [size,setSize]=useState<[number,number]>([1,1]);
  const [tier,setTier]=useState('T0');
  const [quality,setQuality]=useState<Quality>(()=>{try{
    const stored=localStorage.getItem('jx.tianguang.quality');
    return stored==='text'||stored==='webgl2'?stored:'auto';
  }catch{return 'auto';}});
  function changeQuality(next:Quality){
    setQuality(next);setTier('T0');
    try{localStorage.setItem('jx.tianguang.quality',next);}catch{/* Session preference still applies. */}
  }
  const [picking,setPicking]=useState<string|null>(null);
  const [controls,setControls]=useState(false);
  const [skipMotion,setSkipMotion]=useState(false);
  const {photo,points:platePoints,ready}=usePlate(spec,camera,quality==='text');
  const ink=useRef<HTMLSpanElement>(null);
  useLayoutEffect(()=>{
    if(!scene.current)return;
    const el=scene.current;
    function measure(){setSize([el.clientWidth,el.clientHeight]);}
    measure();const ro=new ResizeObserver(measure);ro.observe(el);return ()=>ro.disconnect();
  },[]);
  useEffect(()=>{setPicking(null);setSkipMotion(false);},[camera,spec.stand.revision]);
  const flockVisible = spec.visibleFlock;
  const edition=art==='fidelity'||art==='afterlight'?art:null;
  const [lookoutPoint,setLookoutPoint]=useState<Point>();
  const [lostLookout,setLostLookout]=useState(false);
  const handleLookoutFailure=useCallback(()=>setLostLookout(true),[]);
  const shot=edition && !(lostLookout && spec.stand.placeId==='loc_wangqitai') && quality!=='text' && mode!=='du' ? composeShot(edition,view,camera,mode==='tan' && (!speakerId || speakerId==='npc_cenjiu'),size[0]/size[1]<.8):null;
  const points=shot?.kind==='lookout' && lookoutPoint ? {...shot.points,obstacle_rockslide:lookoutPoint} : shot ? shot.points : platePoints;
  const objects=spec.visibleObjects.filter(o=>points[o.id]);
  const anchors=spec.anchors.filter(a=>a.kind==='fact');
  // Cover the window where possible. If cropping would hide a fact, pull
  // back and translate the camera plate and its DOM hit targets together.
  const [w,h]=size, aspect=16/9, gutter=26;
  const missing=ready?spec.visibleObjects.filter(o=>!points[o.id] && anchors.some(a=>a.objectId===o.id)):[];
  const topMargin = Math.min(84,h*.24), bottomMargin = Math.min(105,h*.27);
  const essential=objects.filter(o=>anchors.some(a=>a.objectId===o.id)).map(o=>points[o.id]!);
  const xs=essential.map(p=>p[0]),ys=essential.map(p=>p[1]);
  const span=(arr:number[])=>arr.length>1 ? Math.max(...arr)-Math.min(...arr) : 0;
  const pw=shot?w:Math.min(Math.max(w,h*aspect),span(xs)>0?(w-2*gutter)/span(xs):Infinity,span(ys)>0?(h-topMargin-bottomMargin)*aspect/span(ys):Infinity);
  const ph=shot?h:pw/aspect;
  function origin(available:number,extent:number,coords:number[],before=gutter,after=gutter) {
    const center=(available-extent)/2;
    if (!coords.length) return center;
    return Math.min(available-after-extent*Math.max(...coords),Math.max(before-extent*Math.min(...coords),center));
  }
  const left=shot?0:origin(w,pw,xs),top=shot?0:origin(h,ph,ys,topMargin,bottomMargin);
  const inkPoint=cue && points[cue.objectId];
  const ix=inkPoint?left+pw*inkPoint[0]:w/2,iy=inkPoint?top+ph*inkPoint[1]:h/2;
  useEffect(()=>{
    const el=ink.current, bounds=scene.current?.getBoundingClientRect(), input=document.querySelector('#p2-action-input')?.getBoundingClientRect();
    if(!el||!cue||!bounds||!input||!inkPoint||matchMedia('(prefers-reduced-motion: reduce)').matches || skipMotion)return;
    const dx=input.left+Math.min(input.width*.35,150)-bounds.left-ix,dy=input.top-bounds.top-iy;
    const halfway='translate('+dx*.42+'px,'+(dy*.44-28)+'px)';
    const frames=cue.phase==='writing'?[{transform:'translate('+dx+'px,'+dy+'px)',opacity:0},{transform:halfway,opacity:1}]
      :cue.phase==='landed'?[{transform:halfway,opacity:1},{transform:'translate(0,0)',opacity:1},{transform:'translate(0,0)',opacity:0}]:[{transform:halfway,opacity:1},{transform:halfway,opacity:.4}];
    const anim=el.animate(frames,{duration:cue.phase==='landed'?480:320,easing:'ease-out',fill:'both'});
    return ()=>anim.cancel();
  },[cue,ix,iy,inkPoint,skipMotion]);
  const style={'--tg-sweep':(skipMotion?0:duration)+'ms'} as CSSProperties;
  return <section className="tg-scene" data-testid="tianguang-scene" data-world={view.r3?"r3":undefined} data-place={spec.stand.placeId} data-revision={spec.stand.revision} data-camera={camera} data-mode={mode} data-shot={shot?.kind??'plate'} data-period={(spec.light.sun?.altitudeDeg??0)<-5?'night':'lit'} data-tier={shot?'2D':art==='scroll'&&quality!=='text'?'2D':tier} data-art={art} data-quality={quality} style={style}>
    <div className="tg-stage" ref={scene} aria-label={spec.fallback.altText}>
      {quality!=='text'&&<div className="tg-frame" style={{width:pw,height:ph,left,top}}>{shot ? <FidelityWorld view={view} shot={shot} flock={flockVisible} onRock={setLookoutPoint} onFailure={handleLookoutFailure}/> : art==='scroll'? <ScrollWorld view={view} camera={camera} points={points} flockVisible={flockVisible}/> : <><ArtSurface key={quality+art} painted={art==='atlas'||!!edition} quality={quality} spec={spec} camera={camera} photo={photo} onTier={setTier}/>{flockVisible&&<img className="tg-character" data-state-layer="flock" src={photo+'.flock.webp'} alt="石上停着灰羽鸦"/>}{photo.startsWith("/tianguang/loc_luhuadu") && view.npcs.some(n=>n.id==="npc_cenjiu") && (art==='classic'||!!edition||mode!=='tan') && <img className="tg-character" alt="" src={"/tianguang/loc_luhuadu/"+camera+".cenjiu.webp"} style={{filter:"brightness("+Math.max(.35,1+(spec.light.sun?.altitudeDeg??0)/100)+")"}}/>}</>}</div>}
      {view.r3 && quality!=='text' && spec.light.weather && <ValleyAir spec={spec}/>}
      {view.r3 && quality!=='text' && (mode==='you' || (mode==='tan' && speakerId==='npc_ferry_envoy')) &&
        view.npcs.some(npc=>npc.id==='npc_ferry_envoy') && <PatrolFigure place={spec.stand.placeId}/>}
      {view.r3 && mode==='guan' && <BodyStudy stamina={stamina}/>}
      <div key={photo} className="tg-cut" aria-hidden="true"/>
      <div className="tg-vignette" aria-hidden="true"/>
      {objects.map(o=>{
        const group=anchors.filter(a=>a.objectId===o.id);if(!group.length)return null;
        const p=points[o.id]!;
        return <button key={o.id} type="button" className="tg-anchor" style={{left:left+pw*p[0],top:top+ph*p[1]}} data-anchor-object={o.id} aria-label={'查看证物 · '+o.label} aria-expanded={picking===o.id}
          onClick={()=>setPicking(picking===o.id?null:o.id)}><span aria-hidden="true">◇</span></button>;
      })}
      {missing.length>0&&<div className="tg-insets">{missing.map(o=>{
        const cut = o.id==='obj_ferry'?'approach':'detail';
        const ref = platePath({placeId:spec.stand.placeId,cleared:spec.clearance,camera:cut});
        return <button key={o.id} className="tg-inset" data-anchor-object={o.id} aria-label={'查看画外证物 · '+o.label}
          aria-expanded={picking===o.id} onClick={()=>setPicking(picking===o.id?null:o.id)}>
          {quality!=='text'&&<img src={ref+(art==='atlas'?'.paint.webp':'.webp')} alt=""/>}<span>{o.label}</span></button>;
      })}</div>}
      {cue&&inkPoint&&<span ref={ink} className="tg-word" aria-hidden="true" data-ink-phase={cue.phase} style={{left:ix,top:iy}}>{cue.label}</span>}
      {picking && <div className="tg-facts" aria-label="已知证物">{anchors.filter(a=>a.objectId===picking).map(a=><button key={a.id} data-fact-id={a.factId} onClick={()=>{add({factId:a.factId});setPicking(null);}}>摘取 · {a.label}</button>)}<button onClick={()=>setPicking(null)}>收起</button></div>}
    </div>
    <div className="tg-chrome"><div className="tg-head"><button className="tg-brand" onClick={exit} aria-label="离开此局">九霄</button><span>序 章</span></div>
    <nav aria-label="行旅形态">{(['you','du',...(view.r3?['guan']:[]),...((view.speakers?.length ?? view.npcs.some(n=>n.id==='npc_cenjiu'))?['tan']:[])] as Mode[]).map(value=><button key={value} aria-pressed={mode===value} onClick={()=>setMode(value)}>{{you:'游',du:'读',tan:'谈',dou:'斗',guan:'观'}[value]}</button>)}{mode==='dou'&&<span>斗</span>}{view.r3 && <button onClick={openJournal} aria-label="打开行旅卷宗">卷</button>}{view.r3 && mode==='guan' && preparePractice && <button type="button" className="r3-practice" onClick={preparePractice}>调息一刻</button>}<button aria-label="人物与行囊" onClick={openJourney}>囊</button></nav></div>
    {!edition && art!=='scroll' && mode==='tan' && (!speakerId || speakerId==='npc_cenjiu') && quality!=='text' && spec.stand.placeId==='loc_luhuadu' && view.npcs.some(n=>n.id==='npc_cenjiu') &&
      <figure className="tg-speaker"><img src={art==='classic'?'/tianguang/loc_luhuadu/cenjiu-portrait.webp':'/tianguang/revival/cenjiu.webp'} alt="岑九，浅竹笠下露着晒深的脸，手扶竹篙"/><figcaption>岑九</figcaption></figure>}
    {shot && (shot.kind === 'dialogue' || shot.kind === 'portrait') &&
      <button className="jx-portrait-cut" onClick={()=>setCamera(shot.kind === 'portrait' ? 'interaction' : 'detail')}>
        {shot.kind === 'portrait' ? '回望河岸' : '近看岑九'}
      </button>}
    <div className="tg-place"><div className="tg-time">第 {spec.time.day+1} 日 <span>／</span> {spec.time.clock}</div><h1>{spec.stand.sublocationId==='subloc_ferry_berm'?'渡口作业位':spec.stand.sublocationId==='subloc_reef_ledge'?'礁石小径':view.place}</h1>{view.r3 && spec.light.weather && <div className="r3-fieldnote">{skyWords(spec.light.weather)}{view.activity && <span>{view.activity}</span>}</div>}</div>
    <div className="tg-tools"><button type="button" aria-expanded={controls} onClick={()=>setControls(!controls)}>镜与声</button>
      {controls&&<div className="tg-tools-panel"><div className="tg-cameras" aria-label="镜头">{spec.cameraFamilies.map(c=><button key={c.id} aria-pressed={camera===c.id} onClick={()=>setCamera(c.id)}>{cameras[c.id]}</button>)}</div>
      <label className="tg-quality">画境 <select aria-label="画境" value={art} onChange={e=>changeArt(e.target.value as Art)}><option value="fidelity">原作入境</option><option value="afterlight">潮痕</option><option value="atlas">天光</option><option value="scroll">山河手卷</option><option value="classic">原版对照</option></select></label>
      {edition&&<a href="/atelier/" target="_blank" rel="noreferrer">原作试读 ↗</a>}
      <label className="tg-quality">画面 <select value={quality} onChange={e=>changeQuality(e.target.value as Quality)}>
        <option value="auto">自动</option><option value="webgl2">兼容图形</option><option value="text">文字</option></select></label>
      {locked&&<button onClick={unlock}>跟随回合切镜</button>}
      <button onClick={()=>{setSkipMotion(true);skip();}}>跳过镜头</button></div>}
      <div hidden={!controls}><Soundscape weather={view.r3?spec.light.weather:null} body={mode==='guan'} placeId={spec.stand.placeId} gameMinute={spec.stand.gameMinute} listening={art!=='classic'&&mode==='tan'} landing={art!=='classic'&&cue?.phase==='landed'&&inkPoint?cue.key:undefined} pan={inkPoint?inkPoint[0]*2-1:0}/></div>
    </div>
  </section>;
}
