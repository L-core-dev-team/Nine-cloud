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
