import { useEffect, useRef } from 'react';
import type { SceneSpec } from '@jiuxiao/scene';

type Weather = NonNullable<SceneSpec['light']['weather']>;
export function skyWords(w: Weather) {
  const air = w.rain > .5 ? '急雨' : w.rain > .08 ? '细雨' : w.mist > .48 ? '薄雾' : w.cloud > .58 ? '云合' : '云开';
  return air + (w.wind > .45 ? ' · 风紧' : ' · 风轻');
}

export function ValleyAir({ spec }: { spec: SceneSpec }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const weather = spec.light.weather;
  const place = spec.stand.placeId;
  useEffect(() => {
    const el = canvas.current, ctx = el?.getContext('2d');
    if (!el || !ctx || !weather) return;
    const w = weather, reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, last = -100, time = 0;
    const fraction = (x: number) => x - Math.floor(x);
    function paint(now: number) {
      if (!el || !ctx) return;
      frame = 0;
      if (now - last >= 50 || reduced.matches) {
        time += Math.min(.08, Math.max(0,(now-last)/1000));
        last = now;
        const width = el.width, height = el.height;
        ctx.clearRect(0,0,width,height);
        const cloud = ctx.createLinearGradient(0,0,0,height*.85);
        cloud.addColorStop(0,'rgba(32,45,61,'+w.cloud*.42+')');
        cloud.addColorStop(1,'rgba(32,45,61,0)');
        ctx.fillStyle=cloud;ctx.fillRect(0,0,width,height);
        const y = height*(place==='loc_wangqitai'?.46:.55);
        const haze = ctx.createRadialGradient(width*(.5+.14*Math.sin(time*.08)),y,0,width*.5,y,width*.67);
        haze.addColorStop(0,'rgba(199,203,191,'+w.mist*.49+')');
        haze.addColorStop(1,'rgba(199,203,191,0)');
        ctx.save();ctx.translate(0,y*.65);ctx.scale(1,.35);ctx.fillStyle=haze;ctx.fillRect(0,-height,width,height*4);ctx.restore();
        ctx.lineWidth=1;
        ctx.strokeStyle='rgba(204,220,225,'+(.13+.25*w.rain)+')';ctx.beginPath();
        for(let i=0;i<Math.round(145*w.rain);i++){
          const depth=.4+fraction(i*.732);
          const py=fraction(i*.618+time*(.45+.22*depth))*height;
          const px=fraction(i*.414+time*w.drift*.045)*width;
          ctx.moveTo(px,py);ctx.lineTo(px+4*w.drift*depth,py+9*depth);
        }
        ctx.stroke();
        if(place==='loc_luhuadu'){
          ctx.strokeStyle='rgba(208,225,218,'+w.ripple*.33+')';
          for(let i=0;i<18;i++){
            const wave=fraction(i*.271+time*.28), x=width*fraction(i*.618), yy=height*(.61+.25*fraction(i*.732));
            ctx.beginPath();ctx.ellipse(x,yy,2+wave*16,1+wave*2,0,.16,2.8);ctx.stroke();
          }
        }
        ctx.strokeStyle='rgba(38,49,40,.45)';
        const blades=place==='loc_wangqitai'?6:25;
        for(let i=0;i<blades;i++){
          const x=fraction(i*.618)*width, len=height*(.015+.055*fraction(i*.732));
          const bend=len*w.sway*(.5+.5*Math.sin(time*.8+i*.31));
          ctx.beginPath();ctx.moveTo(x,height);ctx.quadraticCurveTo(x+bend*.15,height-len*.56,x+bend,height-len);ctx.stroke();
        }
      }
      if(!reduced.matches && !document.hidden) frame=requestAnimationFrame(paint);
    }
    function reset(){cancelAnimationFrame(frame); last=-100; if(!document.hidden) paint(performance.now());}
    const resize=new ResizeObserver(()=>{el.width=Math.max(1,Math.min(1100,el.clientWidth));el.height=Math.max(1,Math.round(el.width*el.clientHeight/Math.max(1,el.clientWidth)));reset();});
    resize.observe(el);reduced.addEventListener('change',reset);document.addEventListener('visibilitychange',reset);
    return ()=>{resize.disconnect();cancelAnimationFrame(frame);reduced.removeEventListener('change',reset);document.removeEventListener('visibilitychange',reset);};
  },[weather,place]);
  return <canvas ref={canvas} className="r3-air" aria-hidden="true"/>;
}

export function BodyStudy({ stamina }: { stamina: number | null }) {
  const tired=stamina!==null && stamina<50;
  return <figure className={'r3-body'+(tired?' r3-tired':'')} aria-label="观形 · 炼体调息">
    <div className="r3-study-leaf" aria-hidden="true"><img src="/tianguang/r3/body-study.jpg" alt=""/>
      <span className="r3-meridian"/><span className="r3-study-mark">炼体</span></div>
    <figcaption><span>吐纳身架</span><strong>{tired?'收势':'沉肩'}</strong>
      {tired?'息短，肩背尚重。先收住前探的手。':'掌向外送，肩向下沉。呼气时，慢慢卸去臂上的力。'}</figcaption></figure>;
}

/** Ink figure in the middle distance. Each stop changes the angle of the
 * walking staff and the hand carrying the ferry register. */
export function PatrolFigure({place}:{place:string}) {
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const ctx=ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0,0,96,144);
    const ink=(color:string,path:string)=>{ctx.fillStyle=color;ctx.fill(new Path2D(path));};
    ink('#27332f88','M9 133 Q43 124 77 131 Q48 140 9 133');
    ink('#28312e','M38 88 L53 88 46 122 39 133 27 133 35 126Z M47 87 L59 84 62 121 70 128 68 131 56 129Z');
    ink('#626858','M31 41 Q37 34 48 37 Q58 37 60 53 L56 78 65 105 Q47 111 25 103 L33 69 23 79 20 72Z');
    ink('#39443d','M29 48 L39 44 36 76 27 100 24 102 30 73 19 82 17 75Z M47 65 L55 56 51 85 56 104 43 107Z');
    ink('#b8a079','M38 20 Q46 15 52 24 L51 29 55 31 51 34 47 35 47 40 39 38Z');
    ink('#46463a','M20 25 Q33 16 42 12 Q48 14 63 24 L63 26 Q43 25 22 29Z');
    ink('#9c885d','M22 24 L42 12 55 21 42 17Z');
    ink('#776347','M31 41 L35 38 52 66 50 72Z');
    const writing=place==='loc_zheguiping';
    ink('#3b352e',writing?'M51 60 L70 56 73 68 54 73Z':'M44 66 L60 64 62 79 45 82Z');
    ink('#c1ac82',writing?'M53 60 L69 58 70 61 54 65Z':'M45 66 L59 65 59 68 46 70Z');
    ink('#a08a69','M48 44 Q53 42 56 51 L62 58 69 55 71 58 60 64 49 56Z');
    if(!writing) ink('#544d3d',place==='loc_wangqitai'?'M71 44 L73 43 62 130 60 131Z':'M70 44 L72 44 73 130 71 131Z');
  },[place]);
  return <canvas ref={ref} width="96" height="144" className="r3-patrol" role="img" aria-label="分舵查渡人携着渡册" />;
}
