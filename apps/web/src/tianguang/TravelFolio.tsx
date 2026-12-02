import { useEffect, useState } from 'react';
import { TurnReceiptSchema } from '@jiuxiao/contracts';

type Leaf = { revision:number; minute:number|null; heading:string; text:string|null };
export function parseFolioCopy(text:string):Leaf[] {
  if(new Blob([text]).size>4*1024*1024)throw Error('COPY_TOO_LARGE');
  const data=JSON.parse(text);
  if(data?.format!=='jiuxiao-folio-v1' || !Array.isArray(data.entries) || !Number.isSafeInteger(data.throughRevision) ||
    data.throughRevision<0 || data.entries.length>50000)throw Error('INVALID_FOLIO');
  let last=0;
  return data.entries.map((item:Leaf)=>{
    if(!item || !Number.isSafeInteger(item.revision) || item.revision<=last || item.revision>data.throughRevision ||
      !(item.minute===null||Number.isSafeInteger(item.minute)&&item.minute>=0) || typeof item.heading!=='string' ||
      item.heading.length>160 || !(item.text===null||typeof item.text==='string'&&item.text.length<=100000))throw Error('INVALID_LEAF');
    last=item.revision;
    return {revision:item.revision,minute:item.minute,heading:item.heading,text:item.text};
  });
}
type Request = (path:string)=>Promise<Record<string,unknown>>;
const headings:Record<string,string> = {
  'move.arrived':'行至', 'move.blocked':'路阻', 'move.bypassed':'绕行', 'talk.occurred':'相逢',
  'observe.result':'所见', 'combat.resolved':'临事', 'quest.completed':'事成', 'quest.reward_claimed':'受赠',
  'cultivate.attempted':'调息', 'item.acquired':'所得', 'item.used':'所用',
};
function clock(minute:number|null) {
  if(minute===null)return '时刻未记';
  const hour=Math.floor(minute%1440/60), m=minute%60;
  return '第'+(Math.floor(minute/1440)+1)+'日 · '+String(hour).padStart(2,'0')+'时'+String(m).padStart(2,'0')+'分';
}

export function TravelFolio({ request, saveId, revision, branch }: { request:Request; saveId:string; revision:number; branch:string }) {
  const [leaves,setLeaves]=useState<Leaf[]>([]), [error,setError]=useState(false), [ready,setReady]=useState(false);
  const [query,setQuery]=useState(''), [today,setToday]=useState(false), [retry,setRetry]=useState(0);
  useEffect(()=>{
    let current=true;
    async function gather(){
      let before:number|null=revision;
      const entries:Leaf[]=[];
      const seen=new Set<number>();
      while(current && before!==null) {
        const page=await request('/api/games/'+encodeURIComponent(saveId)+'/story?before='+before);
        if(!Array.isArray(page.items))throw Error('INVALID_PAGE');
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
      if(current){setLeaves(entries.sort((a,b)=>a.revision-b.revision));setReady(true);}
    }
    setReady(false);setError(false);setLeaves([]);
    void gather().catch(()=>{if(current)setError(true);});
    return ()=>{current=false;};
  },[request,saveId,branch,revision,retry]);
  const key='jiuxiao.r3.folio.copy.'+saveId+'.'+branch;
  const [copy,setCopy]=useState<Leaf[]|null>(null),[copyMessage,setCopyMessage]=useState('');
  useEffect(()=>{
    const restore=()=>{try{const value=localStorage.getItem(key);setCopy(value===null?null:parseFolioCopy(value));}catch{setCopy(null);}};
    const changed=(e:StorageEvent)=>{if(e.key===key||e.key===null)restore();};
    restore();window.addEventListener('storage',changed);return ()=>window.removeEventListener('storage',changed);
  },[key]);
  async function importCopy(file:File) {
    try {
      if(file.size>4*1024*1024)throw Error('COPY_TOO_LARGE');
      const raw=await file.text(), rows=parseFolioCopy(raw);
      localStorage.setItem(key,JSON.stringify({format:'jiuxiao-folio-v1',throughRevision:rows.at(-1)?.revision??0,entries:rows}));
      setCopy(rows);setCopyMessage('已将副本存入此浏览器。');
    } catch {setCopyMessage('未能导入。请使用 4 MiB 以内的卷宗文件，并检查本机可用空间。');}
  }
  function eraseCopy() {
    try {localStorage.removeItem(key);setCopy(null);setCopyMessage('这份浏览器副本已删除。');}
    catch {setCopyMessage('删除失败，请检查浏览器存储权限。');}
  }
  const lastDay=Math.floor((leaves.at(-1)?.minute??0)/1440);
  const shown=leaves.filter(leaf=>(!today || leaf.minute!==null && Math.floor(leaf.minute/1440)===lastDay) &&
    (leaf.heading+(leaf.text??'')+clock(leaf.minute)).includes(query.trim()));
  function download(){
    const url=URL.createObjectURL(new Blob([JSON.stringify({format:'jiuxiao-folio-v1',throughRevision:revision,entries:leaves},null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='九霄行旅卷宗.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="r3-folio"><div className="actions"><label>寻字 <input type="search" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <button aria-pressed={today} onClick={()=>setToday(!today)}>今日</button><button disabled={!ready} onClick={download}>导出全卷</button></div>
    {error?<p role="status">卷宗尚未读全。 <button onClick={()=>setRetry(v=>v+1)}>重读</button></p>:!ready?<p role="status">展卷中…</p>:!shown.length?<p>{leaves.length?'卷中未寻到这一笔。':'此卷初开，走过一程便会留下笔迹。'}</p>:
    shown.map(leaf=><article key={leaf.revision}><small>{clock(leaf.minute)}</small><h3>{leaf.heading}</h3><p>{leaf.text??'这一程留有行迹，尚无存文。'}</p></article>)}
    <details><summary>本机副本</summary><p>导入后可在此重读。副本只存于当前浏览器，与本局进度独立。</p>
      <label>导入卷宗 <input type="file" accept=".json,application/json" onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void importCopy(f);}}/></label>
      {copy && <><button onClick={eraseCopy}>删除本机副本</button><section aria-label="导入的行旅副本">{copy.map(leaf=><section key={leaf.revision}><small>{clock(leaf.minute)} · {leaf.heading}</small><p>{leaf.text??'未留存正文'}</p></section>)}</section></>}
      <span role="status">{copyMessage}</span></details>
    <details><summary>卷宗与个人资料</summary><p>全卷取自本局已确认的行动和留存正文。导出文件保存在自己的设备，可自行删除。服务器资料可在账号页依已开放的隐私流程申请删除。</p><a href="/privacy-rights">资料权利与申请入口</a></details></section>;
}
