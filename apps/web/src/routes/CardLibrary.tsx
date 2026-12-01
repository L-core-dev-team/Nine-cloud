import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CardImportClient, cardError, type CardItem, type ImportItem, type SessionItem, type PersonaItem } from '../card-import-client';
import { GameInfoDialog } from '../components/GameShell';
import { ReadableData } from '../components/ReadableData';
import './card-ui.css';
import './card-e.css';
import { WorldbookPanel } from './WorldbookPanel';
import { CardPortrait } from '../ui/CardPortrait';
import { CardProfile } from './CardProfile';
import { Seal } from '../ui/Ornaments';

const EDIT_FIELDS = [
  ['name','角色名称'], ['description','新版本角色描述'], ['personality','性格'], ['scenario','场景'],
  ['first_mes','原始开场'], ['mes_example','示例对话'], ['system_prompt','角色提示'], ['post_history_instructions','历史后提示'],
] as const;
type EditKey = typeof EDIT_FIELDS[number][0];
const readFields = (card:CardItem):Record<EditKey,string> => {
  const doc=card.parsed?.document;const data=doc?.data&&typeof doc.data==='object'&&!Array.isArray(doc.data)?doc.data as Record<string,unknown>:doc;
  return Object.fromEntries(EDIT_FIELDS.map(([key])=>[key,typeof data?.[key]==='string'?data[key]:''])) as Record<EditKey,string>;
};
type Props = { owner: string; onSession: (id: string) => void; onBack: () => void };
export function CardLibrary(props: Props) { return <CardLibraryForOwner key={props.owner} {...props} />; }
function CardLibraryForOwner({ owner, onSession, onBack }: Props) {
  const controller = useMemo(() => new AbortController(), []);
  const api = useMemo(() => new CardImportClient(owner, controller.signal), [owner, controller]);
  const loadOriginal = useCallback((importId: string) => api.original(importId), [api]);
  const loadThumbnail = useCallback((importId: string) => api.thumbnail(importId), [api]);
  const [imports, setImports] = useState<ImportItem[]>([]), [cards, setCards] = useState<CardItem[]>([]), [sessions, setSessions] = useState<SessionItem[]>([]);
  const [groupCards,setGroupCards]=useState<string[]>([]),[groupPersona,setGroupPersona]=useState(''),[groupRecursive,setGroupRecursive]=useState(false),[pendingGroup,setPendingGroup]=useState<{id:string;cards:string[];persona:string|null;recursive:boolean}|null>(null),[editDraft,setEditDraft]=useState<Partial<Record<EditKey,string>>>({});
  const [nextCursor,setNextCursor]=useState<string|null>(null);
  const [personas,setPersonas]=useState<PersonaItem[]>([]), [query,setQuery]=useState(''), [chosenCard,setChosenCard]=useState<CardItem|null>(null), [persona,setPersona]=useState(''), [greetingIndex,setGreetingIndex]=useState(-1), [recursive,setRecursive]=useState(false);
  const [selected, setSelected] = useState<ImportItem | null>(null), [detail, setDetail] = useState<CardItem | null>(null);
  const [file, setFile] = useState<File | null>(null), [kind, setKind] = useState<'card' | 'worldbook' | 'attachment'>('card');
  const [rights, setRights] = useState(false), [source, setSource] = useState(''), [notes, setNotes] = useState(''), [parent, setParent] = useState('');
  const [bindings, setBindings] = useState<Record<string, string>>({});
  const [extraImport, setExtraImport] = useState(''), [extraUri, setExtraUri] = useState('');
  const [sessionSearch,setSessionSearch]=useState(''), [archive,setArchive]=useState(false);
  const [message, setMessage] = useState('正在读取角色卡资料……'), [busy, setBusy] = useState(false), [sealing, setSealing] = useState(false);
  const createPanel = useRef<HTMLElement>(null);
  useEffect(() => { if (!chosenCard) return; const panel = createPanel.current; if (!panel) return; panel.scrollIntoView({ block: 'center', behavior: 'auto' }); panel.querySelector<HTMLElement>('select')?.focus({ preventScroll: true }); }, [chosenCard]);
  const [pendingSession, setPendingSession] = useState<{ id: string; cardId: string; options:{personaVersionId?:string|null;greetingIndex:number;recursiveWorldbook:boolean} } | null>(null);
  async function refresh() { const [a, b, c, d] = await Promise.all([api.imports(), api.library(query), api.sessions(),api.personas()]); if(controller.signal.aborted)return; setImports(a); setCards(b.items);setNextCursor(b.nextCursor); setSessions(c); setPersonas(d); }
  useEffect(() => { void refresh().then(() => setMessage('角色卡资料已读取。')).catch(e => { if (!controller.signal.aborted) setMessage(cardError(e)); }); return () => controller.abort(); }, [api, controller]);
  async function run(task: () => Promise<void>) { if (busy) return; setBusy(true); try { await task(); } catch (e) { if (!controller.signal.aborted) setMessage(cardError(e)); } finally { if (!controller.signal.aborted) setBusy(false); } }
  const [restore,setRestore]=useState<{file:unknown;summary:string}|null>(null);
  function lineage(s:SessionItem){
    const names:string[]=[];const seen=new Set<string>();
    let node:SessionItem|undefined=s;
    while(node&&!seen.has(node.id)){names.unshift(node.title||node.character_name||'未命名故事');seen.add(node.id);
      const parent:string|null|undefined=node.previous_id??node.fork_source;node=sessions.find(x=>x.id===parent);}
    return names.join(' › ');
  }
  async function saveBackup(id:string,whole:boolean){
    const archive=await api.backup(id,whole);
    const url=URL.createObjectURL(new Blob([JSON.stringify(archive)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='story-'+id+'.jxstory.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function select(item: ImportItem) { setSelected(item); setSource(''); setNotes(''); setParent(''); setBindings({}); setExtraImport(''); setExtraUri(''); }
  function upload(event: FormEvent) { event.preventDefault(); if (!file || !rights) return; void run(async () => { const item = await api.upload(file, kind); select(item); await refresh(); setMessage(item.error ? `文件已保存，但识别失败：${item.error}` : item.duplicate ? '相同文件已存在，已显示原导入结果。' : '文件已保存，请核对识别结果。'); }); }
  function confirm() { if (!selected?.parsed || selected.kind !== 'card') return; void run(async () => {
    const refs = selected.parsed!.assetRefs;
    if (refs.some(uri => !bindings[uri])) { setMessage('请为每个资源地址选择导入文件。'); return; }
    if (!!extraImport !== !!extraUri.trim()) { setMessage('附加资料需要同时选择文件和填写绑定名称。'); return; }
    const links = refs.map(uri => ({ uri, importId: bindings[uri]! }));
    if (extraImport) links.push({ uri: extraUri.trim(), importId: extraImport });
    if (new Set(links.map(link => link.uri)).size !== links.length) { setMessage('绑定名称不能重复。'); return; }
    await api.confirm({ importId: selected.id, parentId: parent || null, source, notes, links }); await refresh(); setMessage('角色卡版本已确认保存。');
  }); }
  function remove(type: 'imports' | 'cards' | 'sessions', id: string) { if (!window.confirm(type==='sessions'?'永久删除这卷故事的开场、全部行动和回复？无法撤销。被续卷或分支引用的故事须保留。':'确定删除这项资料？无法撤销。')) return; void run(async () => { await api.remove(type, id); if (selected?.id === id) setSelected(null); if (detail?.id === id) setDetail(null); await refresh(); setMessage('已删除。'); }); }
  function create(cardId: string) { if (sealing || (pendingSession && pendingSession.cardId !== cardId)) return; const attempt = pendingSession ?? { id: crypto.randomUUID(), cardId, options:{personaVersionId:persona||null,greetingIndex,recursiveWorldbook:recursive} }; setPendingSession(attempt); void run(async () => { const session = await api.createSession(attempt.id, attempt.cardId, attempt.options); if (!controller.signal.aborted) { setPendingSession(null); enter(session.id); } }); }
  /** 落印：会话建立后，品牌印落下一次再入卷；减少动态效果时直接进入。 */
  function enter(id: string) {
    const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (still) { onSession(id); return; }
    setSealing(true); setMessage('会话已建立，正在入卷。');
    window.setTimeout(() => { if (!controller.signal.aborted) onSession(id); }, 820);
  }
  function download(id: string) { void run(async () => { const bytes = await api.original(id); const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' })); const a = document.createElement('a'); a.href = url; a.download = 'original.bin'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); setMessage('已下载原文件。'); }); }
  const attachments = imports.filter(item => item.kind !== 'card' && !item.error);
  // 详情接口返回的卡片可能不带 name 字段；先用解析出的角色名，文件名只作最后的回退。
  const cardName = (card: CardItem) => card.name || card.parsed?.name || imports.find(item => item.id === card.import_id)?.filename || card.id;
  return <section className="card-library" aria-label="角色卡资料库">
    <header className="card-ui-heading"><div><h1>角色卡资料库</h1><p>导入、核对并保存角色卡，或继续独立会话。</p></div><button className="secondary" onClick={onBack}>返回</button></header>
    <p role="status" className="card-ui-status">{message}</p>
    <section className="card card-ui-section card-ui-form" aria-label="我的故事"><h2>我的故事</h2>
      <details><summary>恢复完整故事备份</summary><label>选择故事备份<input type="file" accept=".json" disabled={busy} onChange={e=>{const f=e.target.files?.[0];e.target.value='';setRestore(null);if(f)void run(async()=>{if(f.size>64*1024*1024)throw Error('FILE_SIZE');const file:unknown=JSON.parse(await f.text());const p=await api.previewBackup(file);setRestore({file,summary:(p.title||'未命名故事')+' · '+p.volumes+' 卷 · '+p.turns+' 回合 · '+p.files+' 份素材'});});}}/></label>{restore&&<div><p>已核对文件完整性。{restore.summary}</p><button disabled={busy} onClick={()=>void run(async()=>{const next=await api.restoreBackup(restore.file);await refresh();onSession(next.id);})}>恢复为新故事</button></div>}</details>
      <label>搜索会话或角色<input value={sessionSearch} onChange={e=>setSessionSearch(e.target.value)} /></label>
      <label className="card-ui-check"><input type="checkbox" checked={archive} onChange={e=>setArchive(e.target.checked)} />查看归档</label>
      <ul className="card-ui-list">{sessions.filter(s=>Boolean(s.archived)===archive &&
        [s.title,s.character_name,...(s.members??[])].join(' ').toLocaleLowerCase().includes(sessionSearch.trim().toLocaleLowerCase())).map(s=>
        <li key={s.id}><strong>{s.title||s.character_name||'未命名故事'}</strong>
          {(s.previous_id||s.fork_source)&&<small>{lineage(s)}{s.fork_source?' · 分叉于第 '+s.fork_revision+' 回合':''}</small>}
          <span>{s.members?.length?s.members.join('、'):s.character_name} · {s.revision} 回合{s.previous_id?' · 续卷':''}</span>
          {s.last_played&&<small>最近游玩 {new Date(s.last_played).toLocaleString()}</small>}
          <div className="actions"><button disabled={busy} onClick={()=>onSession(s.id)}>继续</button>
          <button disabled={busy} onClick={()=>{const title=window.prompt('会话名称（最多 120 字）',s.title??'');if(title!==null)void run(async()=>{await api.settings(s.id,{title});await refresh();});}}>重命名</button>
          <button disabled={busy} onClick={()=>void run(async()=>{await api.settings(s.id,{archived:!archive});await refresh();})}>{archive?'恢复归档':'归档'}</button>
          <details><summary>备份与删除</summary><button disabled={busy} onClick={()=>void run(()=>saveBackup(s.id,true))}>备份整个故事</button><button disabled={busy} onClick={()=>void run(()=>saveBackup(s.id,false))}>仅备份本线及来源卷</button>
          <button disabled={busy} onClick={()=>remove('sessions',s.id)}>删除</button></details></div></li>)}</ul></section>
    <section className="card card-ui-section"><h2>导入文件</h2><p>提交后原文件会保存到服务器；请先确认你有权使用。每个文件最多 8 MiB。</p>
      <form onSubmit={upload} className="card-ui-form"><label>文件类型<select value={kind} onChange={e => { setKind(e.target.value as typeof kind); setFile(null); setRights(false); }} disabled={busy}><option value="card">角色卡 PNG / JSON</option><option value="worldbook">世界书 JSON</option><option value="attachment">附件</option></select></label>
      <label>选择文件<input key={kind} type="file" accept={kind === 'card' ? '.png,.json' : kind === 'worldbook' ? '.json' : undefined} onChange={e => { setFile(e.currentTarget.files?.[0] ?? null); setRights(false); }} disabled={busy} /></label>
      <label className="card-ui-check"><input type="checkbox" checked={rights} onChange={e => setRights(e.target.checked)} disabled={busy} />我确认有权上传并使用此文件。</label><button className="primary" disabled={busy || !file || !rights}>上传并核对</button></form>
    </section>
    {selected && <section className="card card-ui-section" aria-label="导入核对"><h2>核对：{selected.filename}</h2><p>原文件已保存。{selected.duplicate ? '这是已有导入。' : ''}</p>{selected.error ? <p role="alert">识别失败：{selected.error}</p> : selected.parsed && <><p>{selected.parsed.format} · {selected.parsed.name || '未命名'}；外部内容仅按文本展示。</p><GamePreview value={selected.parsed.document} />
      {selected.kind === 'card' && <div className="card-ui-form"><label>来源<input maxLength={2048} value={source} onChange={e => setSource(e.target.value)} /></label><label>备注<textarea maxLength={8000} value={notes} onChange={e => setNotes(e.target.value)} /></label>
      <label>作为已有卡片的新版本<select value={parent} onChange={e => setParent(e.target.value)}><option value="">新卡片</option>{cards.map(card => <option key={card.id} value={card.id}>{cardName(card)} · {card.id.slice(0, 8)}</option>)}</select></label>
      {selected.parsed.assetRefs.map((uri, index) => <label key={`${index}-${uri}`}>资源地址（仅显示）：<code>{uri}</code><select value={bindings[uri] || ''} onChange={e => setBindings({ ...bindings, [uri]: e.target.value })}><option value="">选择已导入附件</option>{attachments.map(item => <option value={item.id} key={item.id}>{item.filename}</option>)}</select></label>)}
      <label>附加世界书或附件<select value={extraImport} onChange={e => setExtraImport(e.target.value)}><option value="">不附加</option>{attachments.map(item => <option value={item.id} key={item.id}>{item.filename}</option>)}</select></label><label>附加资料绑定名称<input value={extraUri} maxLength={2048} onChange={e => setExtraUri(e.target.value)} /></label>
      <button className="primary" disabled={busy} onClick={confirm}>确认并保存版本</button></div>}</>}
      <button className="secondary" disabled={busy} onClick={() => download(selected.id)}>下载原文件</button>
    </section>}
    <section className="card card-ui-section"><h2>已保存卡片</h2><label>搜索卡片<input value={query} onChange={e=>setQuery(e.target.value)} /></label><button disabled={busy} onClick={()=>void run(async()=>{const page=await api.library(query);setCards(page.items);setNextCursor(page.nextCursor);})}>搜索</button>{!cards.length && <p>还没有保存的卡片。</p>}<ul className="card-ui-list jx-card-shelf">{cards.map(card => <li key={card.id}><CardPortrait name={cardName(card)} importId={card.import_id} load={loadOriginal} thumbnail={loadThumbnail} skip={card.parsed?.format === 'json'} /><span className="jx-scroll-name" title={`卡片 ${card.id}`}>{cardName(card)}</span><small className="jx-scroll-meta">{card.parent_id ? '修订版' : '初版'}{(() => { const count = sessions.filter(session => session.card_id === card.id).length; return count ? `，${count} 段会话` : ''; })()}</small><div className="actions"><button disabled={busy} onClick={() => void run(async () => {const item=await api.card(card.id);setEditDraft(readFields(item));setDetail(item);})}>查看</button><button disabled={busy || (!!pendingSession && pendingSession.cardId !== card.id)} onClick={() => void run(async()=>{const detail=await api.card(card.id);setChosenCard(detail);setPersona('');setGreetingIndex(-1);setRecursive(false);})}>{pendingSession?.cardId === card.id ? '核对并继续创建' : '开始会话'}</button><button disabled={busy} onClick={() => remove('cards', card.id)}>删除</button></div></li>)}</ul>{nextCursor && <button disabled={busy} onClick={()=>void run(async()=>{const page=await api.library(query,nextCursor);setCards(old=>[...old,...page.items]);setNextCursor(page.nextCursor);})}>加载更多</button>}{pendingSession && <p role="status">建局结果尚未确认；再次点击将使用同一会话标识。刷新后请先检查会话列表。</p>}</section>
    <section className="card card-ui-section" aria-label="创建群聊"><h2>创建群聊</h2><p>选择 2 至 3 张卡，群聊使用独立会话和固定版本。</p>{cards.map(card=><label className="card-ui-check" key={card.id}><input type="checkbox" checked={groupCards.includes(card.id)} disabled={busy||!!pendingGroup||(!groupCards.includes(card.id)&&groupCards.length>=3)} onChange={e=>setGroupCards(old=>e.target.checked?[...old,card.id]:old.filter(id=>id!==card.id))}/>{cardName(card)}</label>)}<div className="card-ui-form"><label>群聊玩家身份<select value={groupPersona} disabled={!!pendingGroup} onChange={e=>setGroupPersona(e.target.value)}><option value="">不使用 Persona</option>{personas.map(p=><option key={p.version_id} value={p.version_id}>{p.name}{p.is_default?'（默认）':''}</option>)}</select></label><label className="card-ui-check"><input type="checkbox" checked={groupRecursive} disabled={!!pendingGroup} onChange={e=>setGroupRecursive(e.target.checked)}/>启用群聊世界书递归</label><button disabled={busy||(!pendingGroup&&(groupCards.length<2||groupCards.length>3))} onClick={()=>{const attempt=pendingGroup??{id:crypto.randomUUID(),cards:groupCards,persona:groupPersona||null,recursive:groupRecursive};setPendingGroup(attempt);void run(async()=>{const session=await api.createGroup(attempt.id,attempt.cards,attempt.persona,attempt.recursive);if(!controller.signal.aborted){setPendingGroup(null);onSession(session.id);}});}}>{pendingGroup?'核对原群聊创建请求':'确认创建群聊'}</button>{pendingGroup&&<p>创建结果待核实；再次点击使用同一个会话标识，不会自动重复创建。</p>}</div></section>
    <WorldbookPanel api={api} imports={imports} onChanged={refresh}/>
    {chosenCard && <section ref={createPanel} className="card card-ui-section" aria-label="创建角色卡会话"><h2>创建会话</h2><div className="card-ui-form">
      <label>玩家身份<select value={persona} onChange={e=>setPersona(e.target.value)}><option value="">不使用 Persona</option>{personas.map(p=><option key={p.version_id} value={p.version_id}>{p.name}{p.is_default?'（默认）':''}</option>)}</select></label>
      <label>开场<select value={greetingIndex} onChange={e=>setGreetingIndex(Number(e.target.value))}><option value={-1}>原开场</option>{(()=>{const doc=chosenCard.parsed?.document; const d=doc?.data && typeof doc.data==='object'&&!Array.isArray(doc.data)?doc.data as Record<string,unknown>:doc;return Array.isArray(d?.alternate_greetings)?d.alternate_greetings.map((v,i)=>typeof v==='string'?<option key={i} value={i}>{`备用 ${i+1}：${v.slice(0,60)}`}</option>:null):null;})()}</select></label>
      <label className="card-ui-check"><input type="checkbox" checked={recursive} onChange={e=>setRecursive(e.target.checked)} />启用世界书递归</label>
      <button className="primary" disabled={busy} onClick={()=>create(chosenCard.id)}>确认创建</button><button type="button" onClick={()=>setChosenCard(null)}>取消</button></div></section>}

    <section className="card card-ui-section"><h2>导入记录</h2>{!imports.length && <p>暂无导入记录。</p>}<ul className="card-ui-list">{imports.map(item => <li key={item.id}><span>{item.filename} · {item.kind}{item.error ? ` · ${item.error}` : ''}</span><div className="actions"><button disabled={busy} onClick={() => void run(async () => select(await api.import(item.id)))}>核对</button><button disabled={busy} onClick={() => download(item.id)}>下载原文件</button><button disabled={busy} onClick={() => remove('imports', item.id)}>删除</button></div></li>)}</ul></section>
    {detail && <GameInfoDialog label="角色卡资料" className="jx-liezhuan-dialog" onClose={() => setDetail(null)}><CardProfile card={detail} name={cardName(detail)} cards={cards} imports={imports} sessions={sessions} load={loadOriginal} thumbnail={loadThumbnail} busy={busy || sealing} startBlocked={!!pendingSession && pendingSession.cardId !== detail.id} onStart={index => { const item = detail; setDetail(null); setChosenCard(item); setPersona(''); setGreetingIndex(index); setRecursive(false); }} onDelete={() => remove('cards', detail.id)} onExport={format => void run(async()=>{const bytes=await api.exportCard(detail.id,format);const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:format==='png'?'image/png':'application/json'}));const link=document.createElement('a');link.href=url;link.download=`character.${format==='png'?'png':'json'}`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);})} revision={<div className="card-ui-form">{EDIT_FIELDS.map(([key,label])=><label key={key}>{label}<textarea value={editDraft[key]??''} onChange={e=>setEditDraft(old=>({...old,[key]:e.target.value}))} maxLength={key==='name'?256:32000}/></label>)}<button disabled={busy} onClick={()=>void run(async()=>{const original=readFields(detail),changes:Record<string,unknown>={};for(const [key] of EDIT_FIELDS)if((editDraft[key]??'')!==original[key])changes[key]=editDraft[key]??'';if(!Object.keys(changes).length){setMessage('请先修改内容。');return;}await api.editCard(detail.id,changes);await refresh();setMessage('已创建卡片新版本；旧会话不变。');setDetail(null);})}>保存为新版本</button></div>} raw={<GamePreview value={detail.parsed?.document} />} /></GameInfoDialog>}
    {sealing && <div className="jx-stamp" aria-hidden="true"><Seal size="lg" /></div>}
  </section>;
}
function GamePreview({ value }: { value: unknown }) { return <details><summary>查看解析资料（部分字段可能折叠或截断）</summary><ReadableData value={value} /></details>; }
