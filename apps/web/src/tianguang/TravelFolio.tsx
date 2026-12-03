import { useEffect, useRef, useState } from 'react';
import { TurnReceiptSchema } from '@jiuxiao/contracts';

import { folioCopyKey, folioDocument, maxFolioCopyBytes, verifyFolioCopy, type FolioLeaf as Leaf, type FolioScope } from './folio-copy';

type Request = (path:string,method?:string,body?:unknown)=>Promise<Record<string,unknown>>;
const headings:Record<string,string> = {
  'move.arrived':'行至', 'move.blocked':'路阻', 'move.bypassed':'绕行', 'talk.occurred':'相逢',
  'observe.result':'所见', 'combat.resolved':'临事', 'quest.completed':'事成', 'quest.reward_claimed':'受赠',
  'r3.patrol.asked':'问程', 'r3.patrol.waited':'候人', 'cultivate.attempted':'调息', 'item.acquired':'所得', 'item.used':'所用',
};
function clock(minute:number|null) {
  if(minute===null)return '时刻未记';
  const hour=Math.floor(minute%1440/60), m=minute%60;
  return '第'+(Math.floor(minute/1440)+1)+'日 · '+String(hour).padStart(2,'0')+'时'+String(m).padStart(2,'0')+'分';
}

export function TravelFolio({ request, ownerId, saveId, revision, branch, afterErase }: { request:Request; ownerId:string; saveId:string; revision:number; branch:string;afterErase:(through:number)=>Promise<void> }) {
  const [confirm,setConfirm]=useState(false),[erasing,setErasing]=useState(false),[feedback,setFeedback]=useState('');
  async function eraseArchive() {
    setErasing(true);
    try{
      const result=await request('/api/games/'+encodeURIComponent(saveId)+'/story','DELETE',{confirm:'erase-prose',revision});
      if(result.erasedThrough!==revision)throw Error('ERASURE_NOT_CONFIRMED');
      setLeaves(rows=>rows.map(row=>({...row,text:null})));setConfirm(false);
      try {
        await afterErase(revision);
        setFeedback('已删除此局截至这一刻的存文。');
      } catch {
        setFeedback('服务器上的正文已删除，本机缓存清理尚未确认。请重新进入存档核对。');
      }
    }catch{setFeedback('请重读卷宗，核对此次操作结果。');}
    finally{setErasing(false);setRetry(n=>n+1);}
  }
  const [leaves,setLeaves]=useState<Leaf[]>([]), [error,setError]=useState(false), [ready,setReady]=useState(false);
  const [query,setQuery]=useState(''), [today,setToday]=useState(false), [retry,setRetry]=useState(0);
  useEffect(()=>{
    let current=true;
    async function gather(){
      let before:number|null=revision;
      const entries:Leaf[]=[];
      let erasedThrough = -1;
      const seen=new Set<number>();
      while(current && before!==null) {
        const page=await request('/api/games/'+encodeURIComponent(saveId)+'/story?before='+before);
        if(!Array.isArray(page.items))throw Error('INVALID_PAGE');
        if (typeof page.erasedThrough === 'number') erasedThrough = Math.max(erasedThrough, page.erasedThrough);
        for(const item of page.items){
          const receipt=TurnReceiptSchema.parse(item.receipt);
          if(receipt.saveId!==saveId || ('branchId' in receipt?receipt.branchId:'root')!==branch || receipt.decision.status!=='accepted' ||
             receipt.resultingRevision>before || seen.has(receipt.resultingRevision) ||
             !(item.text===null||typeof item.text==='string')) throw Error('INVALID_ENTRY');
          seen.add(receipt.resultingRevision);
          entries.push({revision:receipt.resultingRevision,minute:'clockMinute' in receipt ? receipt.clockMinute : null,
            heading:receipt.decision.events.map(e=>headings[e.type]??'行旅').filter((v,i,a)=>a.indexOf(v)===i).join(' · '),text:item.text});
        }
        const next=page.nextBefore;
        if(next!==null && (typeof next!=='number'||!Number.isSafeInteger(next)||next<0||next>=before))throw Error('INVALID_CURSOR');
        before=next as number|null;
      }
      if(current){for (const leaf of entries) if (leaf.revision <= erasedThrough) leaf.text = null;
        setLeaves(entries.sort((a,b)=>a.revision-b.revision));setReady(true);}
    }
    setReady(false);setError(false);setLeaves([]);
    void gather().catch(()=>{if(current)setError(true);});
    return ()=>{current=false;};
  },[request,saveId,branch,revision,retry]);
  const scope = {ownerId, saveId, branchId: branch};
  const lastDay=Math.floor((leaves.at(-1)?.minute??0)/1440);
  const shown=leaves.filter(leaf=>(!today || leaf.minute!==null && Math.floor(leaf.minute/1440)===lastDay) &&
    (leaf.heading+(leaf.text??'')+clock(leaf.minute)).includes(query.trim()));
  function download(){
    const url=URL.createObjectURL(new Blob([JSON.stringify(folioDocument(scope, revision, leaves),null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='九霄行旅卷宗.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="r3-folio"><div className="actions"><label>寻字 <input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <button aria-pressed={today} onClick={()=>setToday(!today)}>今日</button><button disabled={!ready} onClick={download}>导出全卷</button></div>
    {error?<p role="status">卷宗尚未读全。 <button onClick={()=>setRetry(v=>v+1)}>重读</button></p>:!ready?<p role="status">展卷中…</p>:!shown.length?<p>{leaves.length?'卷中未寻到这一笔。':'此卷初开，走过一程便会留下笔迹。'}</p>:
    shown.map(leaf=><article key={leaf.revision}><small>{clock(leaf.minute)}</small><h3>{leaf.heading}</h3><p>{leaf.text??'这一程留有行迹，尚无存文。'}</p></article>)}
    {ready && !erasing && <FolioCopies scope={scope} revision={revision} leaves={leaves}/>}
    <details><summary>卷宗与个人资料</summary><p>可删除本局已留存的正文。行动、人物见证和修订继续保留。已下载的文件可在设备上自行删除。本机导入记录可在“本机副本”中清除。</p>
      {confirm?<><button disabled={erasing} onClick={()=>void eraseArchive()}>确认删除这些正文</button><button disabled={erasing} onClick={()=>setConfirm(false)}>取消</button></>:
      <button disabled={!ready||!leaves.some(leaf=>leaf.text!==null)} onClick={()=>setConfirm(true)}>删除本局存文</button>}<span role="status">{feedback}</span><p>全卷取自本局已确认的行动和留存正文。导出文件保存在自己的设备，可自行删除。服务器资料可在账号页依已开放的隐私流程申请删除。</p><a href="/privacy-rights">资料权利与申请入口</a></details></section>;
}


function FolioCopies({scope, revision, leaves}: {scope: FolioScope; revision: number; leaves: Leaf[]}) {
  const key = folioCopyKey(scope);
  const legacyKey = 'jiuxiao.r3.folio.copy.' + scope.saveId + '.' + scope.branchId;
  const [copy, setCopy] = useState<Leaf[] | null>(null);
  const [stored, setStored] = useState(false);
  const [legacy, setLegacy] = useState(false);
  const [message, setMessage] = useState('');
  const generation = useRef(0);
  const {ownerId, saveId, branchId} = scope;
  useEffect(() => {
    function restore() {
      generation.current++;
      setCopy(null);
      try {
        const raw = localStorage.getItem(key);
        setLegacy(localStorage.getItem(legacyKey) !== null);
        setStored(raw !== null);
        setMessage('');
        if (raw !== null) setCopy(verifyFolioCopy(raw, {ownerId, saveId, branchId}, revision, leaves).entries);
      } catch {
        setMessage('本机副本无法通过当前可见记录核对。可删除该副本或重新导入。');
      }
    }
    const changed = (event: StorageEvent) => {
      if (event.key === key || event.key === legacyKey || event.key === null) restore();
    };
    restore();
    window.addEventListener('storage', changed);
    return () => { generation.current++; window.removeEventListener('storage', changed); };
  }, [key, legacyKey, ownerId, saveId, branchId, revision, leaves]);

  async function importCopy(file: File) {
    const attempt = ++generation.current;
    try {
      if (file.size > maxFolioCopyBytes) throw Error('COPY_TOO_LARGE');
      const raw = await file.text();
      if (attempt !== generation.current) return;
      const verified = verifyFolioCopy(raw, scope, revision, leaves);
      localStorage.setItem(key, JSON.stringify(verified));
      setStored(true);
      setCopy(verified.entries);
      setMessage('已将副本存入此浏览器。');
    } catch (error) {
      if (attempt !== generation.current) return;
      const reason = error instanceof Error && error.message === 'UNSCOPED_COPY'
        ? '旧版文件没有归属信息。请在原存档重新导出。'
        : '未能导入。请检查文件是否在 4 MiB 以内、属于此账号和分支、与本局可见记录一致，并确认浏览器有可用空间。';
      setMessage(file.name + '：' + reason);
    }
  }
  function eraseCopy(old: boolean) {
    generation.current++;
    try {
      localStorage.removeItem(old ? legacyKey : key);
      if (old) setLegacy(false);
      else { setStored(false); setCopy(null); }
      setMessage('这份浏览器副本已删除。');
    } catch { setMessage('删除失败，请检查浏览器存储权限。'); }
  }
  return <details><summary>本机副本</summary>
    <p>此处只收录能与当前账号、存档和分支的可见卷宗逐笔核对的副本。</p>
    <label>导入卷宗 <input type="file" accept=".json,application/json" onChange={e => {
      const file = e.target.files?.[0]; e.target.value = ''; if (file) void importCopy(file);
    }}/></label>
    {stored && <button onClick={() => eraseCopy(false)}>删除本机副本</button>}
    {legacy && <><p>此浏览器留有缺少归属信息的旧版副本，已停止展示。</p><button onClick={() => eraseCopy(true)}>删除旧版副本</button></>}
    {copy && <section aria-label="导入的行旅副本">{copy.map(leaf =>
      <section key={leaf.revision}><small>{clock(leaf.minute)} · {leaf.heading}</small><p>{leaf.text ?? '未留存正文'}</p></section>
    )}</section>}
    <span role="status">{message}</span>
  </details>;
}
