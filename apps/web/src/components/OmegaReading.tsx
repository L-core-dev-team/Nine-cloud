import {useEffect,useRef,useState} from 'react';
import type {SaveEnvelope} from '@jiuxiao/contracts';
import {OmegaReadingPageSchema as pageSchema,type OmegaReadingPage as Page} from '../../../../packages/contracts/dist/narrative-omega.js';
import {CloudHttpError} from '../cloud-sync';

function matchesSave(page:Page,save:SaveEnvelope):boolean {
  const {scope}=page;
  return save.schemaVersion===3 && page.revision===save.revision && scope.saveId===save.saveId &&
    scope.branchId===save.branchId && scope.ruleVersion===save.ruleVersion && scope.canonVersion===save.canonVersion &&
    scope.canonArtifactHash===save.canonArtifactHash;
}
function transientReadFailure(error:unknown):boolean {
  if(error instanceof CloudHttpError) return [408,425,429].includes(error.status) || error.status>=500;
  return error instanceof TypeError || error instanceof DOMException && error.name==='TimeoutError';
}

function mergeReadingPage(prior:Page|null, next:Page):Page {
  if (!prior || prior.scope.saveId!==next.scope.saveId) return next;
  if (next.scope.deletionEpoch<prior.scope.deletionEpoch) return prior;
  if (Object.entries(next.scope).some(([key,value])=>prior.scope[key as keyof Page['scope']]!==value)) return next;
  if (next.revision<prior.revision) return prior;
  const priorItems=new Map(prior.story.items.map(row=>[row.presentation.turnId,row]));
  const items=next.story.items.map(row=>{
    const old=priorItems.get(row.presentation.turnId);
    if (!old || old.presentation.receiptDigest!==row.presentation.receiptDigest) return row;
    if (old.presentation.presentationRevision>row.presentation.presentationRevision ||
        (old.presentation.presentationRevision===row.presentation.presentationRevision &&
         old.presentation.status==='published' && row.presentation.status==='pending')) return old;
    if (old.presentation.publication && row.presentation.publication &&
        old.presentation.publication.publicationId===row.presentation.publication.publicationId &&
        old.presentation.publication.contentHash===row.presentation.publication.contentHash)
      return {...row,exposed:old.exposed||row.exposed,readCodepoints:Math.max(row.readCodepoints,old.readCodepoints)};
    return row;
  });
  return {...next,story:{...next.story,items}};
}

type ReadExperience=(path:string,method?:string,body?:unknown)=>Promise<Record<string,unknown>>;
function VisibleProse({item,read}:{item:Page['story']['items'][number];read:ReadExperience}) {
  const paragraph=useRef<HTMLParagraphElement>(null);
  const {presentation:p}=item;
  useEffect(()=>{
    const node=paragraph.current,publication=p.publication;
    if (!node || item.exposed || !publication) return;
    const observer=new IntersectionObserver(entries=>{
      if (document.visibilityState!=='visible' || !entries.some(entry=>entry.isIntersecting)) return;
      observer.disconnect();
      // Zero records exposure only. Explicit reading progress remains monotonic on the server.
      void read('/api/games/'+encodeURIComponent(p.scope.saveId)+'/experience/read','POST',{
        turnId:p.turnId,epoch:p.scope.deletionEpoch,publicationId:publication.publicationId,
        contentHash:publication.contentHash,codepoints:0}).catch(()=>{});
    });
    observer.observe(node);
    const onVisible=()=>{if(document.visibilityState==='visible'){observer.unobserve(node);observer.observe(node)}};
    document.addEventListener('visibilitychange',onVisible);
    return ()=>{observer.disconnect();document.removeEventListener('visibilitychange',onVisible)};
  },[item.exposed,p,read]);
  return <p ref={paragraph} style={{whiteSpace:'pre-wrap'}}>{item.text}</p>;
}

export function OmegaReading({save,read}:{save:SaveEnvelope;read:ReadExperience}) {
  const [page,setPage]=useState<Page|null>(null);
  const [error,setError]=useState<'retrying'|'unavailable'|null>(null);
  const [history,setHistory]=useState<{key:string;items:Page['story']['items'];cursor:number|null}|null>(null);
  const [historyError,setHistoryError]=useState(false);
  const [loading,setLoading]=useState(false);
  const [progressError,setProgressError]=useState(false);
  async function markRead(item:Page['story']['items'][number]) {
    const {presentation:p,text}=item;
    if (!p.publication || text===null) return;
    const {contentHash,publicationId}=p.publication;
    const codepoints=Array.from(text).length;
    try {
      const result=await read('/api/games/'+encodeURIComponent(p.scope.saveId)+'/experience/read','POST',{
        turnId:p.turnId,publicationId,contentHash,epoch:p.scope.deletionEpoch,codepoints});
      if(result.accepted!==true) throw Error('PROGRESS_UNACKNOWLEDGED');
      const update=(rows:Page['story']['items'])=>rows.map(row=>row.presentation.publication?.publicationId===publicationId ?
        {...row,readCodepoints:Math.max(row.readCodepoints,codepoints)} : row);
      setPage(prior=>prior && {...prior,story:{...prior.story,items:update(prior.story.items)}});
      setHistory(prior=>prior && {...prior,items:update(prior.items)});
      setProgressError(false);
    } catch {setProgressError(true);}
  }
  const pending=useRef(false);
  const historyKey=page ? JSON.stringify([page.scope,page.revision]) : null;
  const activeHistory=historyKey!==null && history?.key===historyKey ? history : null;
  const cursor=activeHistory ? activeHistory.cursor : page?.story.nextBefore;
  async function loadOlder() {
    if (!page || !historyKey || cursor==null || pending.current) return;
    pending.current=true;
    setLoading(true);
    setHistoryError(false);
    try {
      const data=pageSchema.parse(await read('/api/games/'+encodeURIComponent(save.saveId)+'/experience/history?before='+cursor+'&epoch='+page.scope.deletionEpoch));
      const matches=(scope:Page['scope'])=>Object.entries(page.scope).every(([k,v])=>scope[k as keyof typeof scope]===v);
      if (!matches(data.scope) || data.revision!==page.revision ||
          (data.story.nextBefore!==null && data.story.nextBefore>=cursor) ||
          data.story.items.some(({presentation:p,text})=>!matches(p.scope) || p.worldRevision>cursor ||
            (p.status==='published')!==(text!==null))) throw Error('INVALID_HISTORY_PAGE');
      setHistory({key:historyKey,items:[...(activeHistory?.items??[]),...data.story.items],cursor:data.story.nextBefore});
    } catch { setHistoryError(true); }
    finally { pending.current=false;setLoading(false); }
  }
  useEffect(()=>{
    let active=true;
    let timer:ReturnType<typeof setTimeout>|undefined;
    let retryDelay=1000;
    async function refresh(){
      try {
        const data=pageSchema.parse(await read('/api/games/'+encodeURIComponent(save.saveId)+'/experience'));
        const {scope}=data;
        if(!matchesSave(data,save)) throw Error('SCOPE_CHANGED');
        for(const {presentation:p,text} of data.story.items) {
          if(Object.entries(scope).some(([key,value])=>p.scope[key as keyof typeof scope]!==value) ||
            p.worldRevision>data.revision || (p.status==='published')!==(text!==null)) throw Error('INVALID_PUBLICATION');
        }
        if(!active) return;
        setError(null);
        setPage(previous=>mergeReadingPage(previous,data));
        retryDelay=1000;
        timer=setTimeout(()=>void refresh(),data.story.items.some(i=>i.presentation.status==='pending')?350:5000);
      } catch(error) {
        if(!active) return;
        if(transientReadFailure(error)) {
          // Only retry reads. Already authorized prose stays within the current save fence.
          setError('retrying');
          timer=setTimeout(()=>void refresh(),retryDelay);
          retryDelay=Math.min(retryDelay*2,15000);
        } else {
          // Authorization, session, scope and contract failures must discard cached prose.
          setPage(null);setHistory(null);setError('unavailable');
        }
      }
    }
    void refresh();
    return ()=>{active=false;clearTimeout(timer)};
  },[save,read]);
  if(error==='unavailable') return <p role="status">本次卷宗暂时无法读取。</p>;
  const retryNotice=error==='retrying' ? <p role="status">卷宗暂时无法更新，正在重试。</p> : null;
  if(!page || !matchesSave(page,save)) return retryNotice;
  return <>
    {retryNotice}
    {cursor!=null && <button type="button" disabled={loading} onClick={()=>void loadOlder()}>读取更早回合</button>}
    {historyError && <p role="status">更早的回合暂时无法读取。</p>}
    {progressError && <p role="status">阅读进度暂未保存。</p>}
    {[...page.story.items,...(activeHistory?.items??[])].reverse().map(item=>{
      const {presentation:p,text,feedback}=item;
      return (
    <section className="story-prose" data-reading-id={p.turnId} key={p.turnId}>
      {feedback.map((line,i)=><p key={i}>{line}</p>)}
      {item.expressionQuarantined && <p>此稿已停止用于后续表达接续。</p>}
      {text!==null && <VisibleProse item={item} read={read}/>}
      {p.status==='pending'&&<p role="status">正文生成中</p>}
      {['failed','withheld'].includes(p.status)&&<p role="status">本回合仅交付规则结果。</p>}
      {text!==null && p.publication && (item.readCodepoints>=Array.from(text).length ? <span>已读</span> :
        <button type="button" onClick={()=>void markRead(item)}>标记已读</button>)}
    </section>);})}</>;
}
