import {useEffect,useState} from 'react';
import type {SaveEnvelope} from '@jiuxiao/contracts';
import {OmegaReadingPageSchema as pageSchema,type OmegaReadingPage as Page} from '../../../../packages/contracts/dist/narrative-omega.js';

export function OmegaReading({save,read}:{save:SaveEnvelope;read:(path:string)=>Promise<Record<string,unknown>>}) {
  const [page,setPage]=useState<Page|null>(null);
  const [error,setError]=useState(false);
  useEffect(()=>{
    let active=true;
    let timer:ReturnType<typeof setTimeout>|undefined;
    async function refresh(){
      try {
        const data=pageSchema.parse(await read('/api/games/'+encodeURIComponent(save.saveId)+'/experience'));
        const {scope}=data;
        if(save.schemaVersion!==3 || data.revision!==save.revision || scope.saveId!==save.saveId ||
          scope.branchId!==save.branchId || scope.canonArtifactHash!==save.canonArtifactHash || scope.ruleVersion!==save.ruleVersion ||
          scope.canonVersion!==save.canonVersion) throw Error('SCOPE_CHANGED');
        for(const {presentation:p,text} of data.story.items) {
          if(Object.entries(scope).some(([key,value])=>p.scope[key as keyof typeof scope]!==value) ||
            p.worldRevision>data.revision || (p.status==='published')!==(text!==null)) throw Error('INVALID_PUBLICATION');
        }
        if(!active) return;
        setError(false);
        setPage(previous=>{
          if(previous && scope.deletionEpoch<previous.scope.deletionEpoch) return previous;
          const newest=data.story.items[0]?.presentation, prior=previous?.story.items[0]?.presentation;
          if(previous?.scope.deletionEpoch===scope.deletionEpoch && newest && prior &&
            newest.turnId===prior.turnId && newest.presentationRevision<prior.presentationRevision) return previous;
          return data;
        });
        timer=setTimeout(()=>void refresh(),data.story.items.some(i=>i.presentation.status==='pending')?350:5000);
      } catch {
        if(active){setPage(null);setError(true);}
      }
    }
    void refresh();
    return ()=>{active=false;clearTimeout(timer)};
  },[save,read]);
  if(error) return <p role="status">本次卷宗暂时无法读取。</p>;
  if(!page || save.saveId!==page.scope.saveId || page.revision!==save.revision) return null;
  return <>{page.story.items.slice().reverse().map(({presentation:p,text,feedback})=>
    <section className="story-prose" data-reading-id={p.turnId} key={p.turnId}>
      {feedback.map((line,i)=><p key={i}>{line}</p>)}
      {text!==null && <p style={{whiteSpace:'pre-wrap'}}>{text}</p>}
      {p.status==='pending'&&<p role="status">正文生成中</p>}
      {['failed','withheld'].includes(p.status)&&<p role="status">本回合仅交付规则结果。</p>}
    </section>)}</>;
}
