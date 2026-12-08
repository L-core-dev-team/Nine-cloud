import {useEffect,useRef,useState} from 'react';
import type {SaveEnvelope} from '@jiuxiao/contracts';
import {OmegaReadingPageSchema as pageSchema,type OmegaReadingPage as Page} from '../../../../packages/contracts/dist/narrative-omega.js';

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
      return {...row,readCodepoints:Math.max(row.readCodepoints,old.readCodepoints)};
    return row;
  });
  return {...next,story:{...next.story,items}};
}

export function OmegaReading({save,read}:{save:SaveEnvelope;read:(path:string,method?:string,body?:unknown)=>Promise<Record<string,unknown>>}) {
  const [page,setPage]=useState<Page|null>(null);
  const [error,setError]=useState(false);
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
        setPage(previous=>mergeReadingPage(previous,data));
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
  return <>
    {cursor!=null && <button type="button" disabled={loading} onClick={()=>void loadOlder()}>读取更早回合</button>}
    {historyError && <p role="status">更早的回合暂时无法读取。</p>}
    {progressError && <p role="status">阅读进度暂未保存。</p>}
    {[...page.story.items,...(activeHistory?.items??[])].reverse().map(item=>{
      const {presentation:p,text,feedback}=item;
      return (
    <section className="story-prose" data-reading-id={p.turnId} key={p.turnId}>
      {feedback.map((line,i)=><p key={i}>{line}</p>)}
      {item.expressionQuarantined && <p>此稿已停止用于后续表达接续。</p>}
      {text!==null && <p style={{whiteSpace:'pre-wrap'}}>{text}</p>}
      {p.status==='pending'&&<p role="status">正文生成中</p>}
      {['failed','withheld'].includes(p.status)&&<p role="status">本回合仅交付规则结果。</p>}
      {text!==null && p.publication && (item.readCodepoints>=Array.from(text).length ? <span>已读</span> :
        <button type="button" onClick={()=>void markRead(item)}>标记已读</button>)}
    </section>);})}</>;
}
