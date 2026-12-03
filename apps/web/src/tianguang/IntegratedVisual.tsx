import {useLayoutEffect,useRef,useState} from 'react';
import type {VisualPlan} from '../experience-client';
import {mountTianguangRenderer,type TianguangRenderer,type TianguangTier} from './renderer';
import './tianguang.css';

/** One scoped plan owns one renderer and every decoded layer. Nothing becomes
 * visible until all actual media are ready; cleanup wins over late promises. */
export function IntegratedVisual({plan,scope}:{plan:VisualPlan;scope:string}){
  const stage=useRef<HTMLDivElement>(null);
  const [status,setStatus]=useState('text');
  const [tier,setTier]=useState<TianguangTier>('T0');
  useLayoutEffect(()=>{
    const host=stage.current;if(!host)return;
    const controller=new AbortController();let engine:TianguangRenderer|undefined;
    let ready=false,currentTier:TianguangTier='T0';
    host.replaceChildren();host.style.visibility='hidden';setStatus('text');setTier('T0');
    const show=()=>{
      if(controller.signal.aborted)return;
      const visible=ready&&(currentTier==='T1'||currentTier==='T2');
      host.style.visibility=visible?'visible':'hidden';setStatus(visible?'displayed':'text');setTier(currentTier);
    };
    if(plan.eligible&&plan.frame){
      const canvas=document.createElement('canvas');canvas.className='r05-visual-canvas';canvas.setAttribute('aria-hidden','true');host.append(canvas);setStatus('loading');
      void(async()=>{
        try{
          const mounted=await mountTianguangRenderer(canvas,plan.frame!,{signal:controller.signal,prefer:'webgl2',onTier:next=>{currentTier=next;if(ready)show();}});
          if(controller.signal.aborted){mounted.dispose();return;}engine=mounted;
          const layers:HTMLImageElement[]=[];
          for(const layer of plan.layers??[]){
            const image=new Image();image.className='r05-visual-layer';image.src=layer.src;image.alt=layer.alt;image.style.filter=`brightness(${layer.brightness})`;
            await image.decode();if(controller.signal.aborted)return;layers.push(image);
          }
          if(controller.signal.aborted)return;
          host.append(...layers);ready=true;show();
        }catch{if(!controller.signal.aborted){engine?.dispose();host.replaceChildren();host.style.visibility='hidden';setStatus('text');setTier('T0');}}
      })();
    }
    return()=>{controller.abort();engine?.dispose();host.style.visibility='hidden';host.replaceChildren();};
  // The bound presentation token includes every image/frame dependency. The
  // auth/cache scope is separate and always destroys the old renderer.
  },[plan.token,plan.eligible,scope]);
  return <section className="r05-visual" aria-label="眼前所见" data-testid="r05-visual" data-status={status} data-tier={tier}
    data-revision={plan.sourceRevision} data-reason={plan.reason} data-plate={plan.eligible?plan.plate:''}>
    <div className="r05-visual-stage" ref={stage}/>
    <p className="quiet-note">{status==='displayed'?(plan.caption??'眼前景物以当前观察为准。'):
      status==='loading'?'正在呈现眼前景物……':'当前以文字记录眼前所知。'}</p>
  </section>;
}
