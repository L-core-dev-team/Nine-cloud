import { useLayoutEffect, useRef } from 'react';
import { H, W } from './scroll-world-brush';
import { paintScroll, type ScrollWorldProps } from './scroll-world';

/** The canvas is the retained bitmap. A turn, a lens change, or a physical
 * resize can repaint it. There is no animation clock, including in reduced
 * motion mode. DOM evidence and keyboard targets belong to TianguangScene. */
export function ScrollWorld(props:ScrollWorldProps) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const latest=useRef(props);
  latest.current=props;
  const {spec,npcs}=props.view;
  const signature=JSON.stringify([spec.stand.placeId,spec.stand.sublocationId,props.camera,spec.clearance,
    spec.light.sun?.altitudeDeg,spec.light.sun?.azimuthDeg,
    spec.visibleObjects.map(o=>o.id),npcs.some(n=>n.id==='npc_cenjiu'),props.points,props.flockVisible]);
  useLayoutEffect(()=>{
    const el=canvas.current;
    if(!el)return;
    const g=el.getContext('2d',{alpha:false});
    if(!g)return;
    let queued=0,lastWidth=0;
    function draw(){
      queued=0;
      if(!el||!g)return;
      const width=Math.round(Math.min(2304,el.clientWidth*Math.min(window.devicePixelRatio||1,2)));
      if(width<=0||width===lastWidth)return;
      lastWidth=width;
      el.width=width;el.height=Math.round(width*H/W);
      g.setTransform(width/W,0,0,el.height/H,0,0);
      g.lineCap='round';g.lineJoin='round';
      paintScroll(g,latest.current);
    }
    function resize(){if(!queued)queued=requestAnimationFrame(draw);}
    draw();
    const observer=new ResizeObserver(resize);observer.observe(el);
    window.addEventListener('resize',resize);
    return ()=>{observer.disconnect();window.removeEventListener('resize',resize);cancelAnimationFrame(queued);};
  },[signature]);
  return <canvas ref={canvas} className="tg-scroll-world" data-artwork="river-handscroll" aria-hidden="true"
    style={{position:'absolute',inset:0,width:'100%',height:'100%',display:'block',pointerEvents:'none'}}/>;
}
