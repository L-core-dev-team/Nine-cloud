import { useCallback, useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { CardHttpError, CardImportClient, cardError, type HistoryItem, type RequestItem, type SessionItem, type GroupMember, type GroupHistoryItem, type CardModelStatus } from '../card-import-client';
import { GameShell } from '../components/GameShell';
import { Folio, type FolioBook, type FolioTurn } from '../ui/Folio';
import { FOLIO_ENABLED } from '../ui/folio-flag';
import { savedTavernModels } from '../ai-settings';
import './card-ui.css';

type Props = { owner: string; sessionId: string; onSession:(id:string)=>void; onBack: () => void };
export function CardSession(props: Props) { return <CardSessionForOwner key={`${props.owner}:${props.sessionId}`} {...props} />; }
function CardSessionForOwner({ owner, sessionId, onBack, onSession }: Props) {
  const controller = useMemo(() => new AbortController(), []);
  const api = useMemo(() => new CardImportClient(owner, controller.signal), [owner, controller]);
  const [session, setSession] = useState<SessionItem | null>(null), [history, setHistory] = useState<HistoryItem[]>([]);
  const [members,setMembers]=useState<GroupMember[]|null>(null),[groupHistory,setGroupHistory]=useState<GroupHistoryItem[]>([]),[strategy,setStrategy]=useState<'manual'|'auto'>('manual'),[mode,setMode]=useState<'manual'|'auto'|'multi'>('manual'),[speakers,setSpeakers]=useState<string[]>([]);
  const [hostModel,setModel]=useState<CardModelStatus|null>(null);
  const [modelError, setModelError] = useState('');
  const [requestModel,setRequestModel]=useState<CardModelStatus|null>(null);
  const [opening, setOpening] = useState('');
  const [text, setText] = useState(''), [pending, setPending] = useState<{ key: string; action: string; revision: number; status: RequestItem['status']; error?: string | null } | null>(null);
  const [recoveryBlocked,setRecoveryBlocked]=useState(true);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('正在读取会话……');
  const ignorePosition = useCallback(() => {}, []);
  const pendingKey=`jx-card-pending:${location.origin}:${import.meta.env.VITE_API_BASE_URL||'/api'}:${owner}:${sessionId}`;
  const preferenceKey=pendingKey+':bluebird';
  const [choice,setChoice]=useState(()=>{try{return sessionStorage.getItem(preferenceKey) || '';}catch{return '';}});
  const options=useMemo(savedTavernModels,[]);
  const preset=options.find(option=>option.id===choice);
  const matched=preset && (hostModel?.choices??(hostModel?[hostModel]:[])).find(item=>
    item.protocol===preset.protocol && item.model===preset.model && item.baseUrl===preset.baseUrl);
  const model=choice ? matched : hostModel;
  const [requireAllSelected, setRequireAllSelected] = useState(false);
  const strictKey = pendingKey + ':strict-multi';
  function rememberStrict(enabled: boolean, ids: string[]) {
    setRequireAllSelected(enabled);
    try {
      if (enabled) sessionStorage.setItem(strictKey, JSON.stringify(ids));
      else sessionStorage.removeItem(strictKey);
    } catch { /* The option still applies to the current request. */ }
  }
  const clearPending=()=>{try{sessionStorage.removeItem(pendingKey);}catch{/* result can still be queried */}};
  async function load(restorePreferences = false) {
    try {
      const status = await api.modelStatus();
      if (!controller.signal.aborted) { setModel(status); setModelError(''); }
    } catch (error) {
      if (controller.signal.aborted) throw error;
      setModel(null);
      setModelError('暂时无法核验模型，已暂停提交。');
    }
    const current = await api.session(sessionId);
    let group:GroupMember[]|null=null;try{group=await api.group(sessionId);}catch(e){if(!(e instanceof CardHttpError&&e.code==='NOT_GROUP_SESSION'))throw e;}
    let cursor=0;const rows:HistoryItem[]=[];const segments:GroupHistoryItem[]=[];
    if(group){const setting=await api.groupStrategy(sessionId);if(!controller.signal.aborted){
      setStrategy(setting.strategy);setMembers(group);setSpeakers(old=>old.filter(id=>group.some(x=>x.id===id)));
      if (restorePreferences) {
        setMode(setting.strategy);
        try {
          const saved: unknown = JSON.parse(sessionStorage.getItem(strictKey) ?? 'null');
          if (Array.isArray(saved) && saved.length <= 3 && saved.every(id => group.some(member => member.id === id))) {
            setRequireAllSelected(true); setMode('multi'); setSpeakers(saved);
          }
        } catch { /* Malformed optional preferences never authorize a request. */ }
      }
    }
      for(let page=0;page<11;page++){const next=await api.groupHistory(sessionId,cursor);let max=cursor;for(const row of next){if(!Number.isSafeInteger(row.resulting_revision)||row.resulting_revision<=cursor||!group.some(x=>x.id===row.participant_id))throw Error('INVALID_CARD_HISTORY');max=Math.max(max,row.resulting_revision);segments.push(row);}const turns=new Set(next.map(x=>x.resulting_revision)).size;cursor=max;if(turns<100)break;if(page===10)throw Error('INVALID_CARD_HISTORY');}
    }else{if(!controller.signal.aborted)setMembers(null);for(let page=0;page<11;page++){const next=await api.history(sessionId,cursor);for(const row of next){if(!Number.isSafeInteger(row.resulting_revision)||row.resulting_revision<=cursor)throw Error('INVALID_CARD_HISTORY');cursor=row.resulting_revision;rows.push(row);}if(next.length<100)break;if(page===10)throw Error('INVALID_CARD_HISTORY');}}
    const greeting = typeof current.greeting === 'string' ? current.greeting : '';
    if (!controller.signal.aborted) { setSession(current); setHistory(rows);setGroupHistory(segments);setOpening(greeting); }
  }
  useEffect(() => {
    async function restore() {
      await load(true);
      if (controller.signal.aborted) return;
      let saved: { key: string; action: string; revision: number; status: 'unknown' } | null = null;
      try {
        const raw = sessionStorage.getItem(pendingKey);
        if (raw) {
          const value = JSON.parse(raw);
          if (typeof value.key !== 'string' || typeof value.action !== 'string' || !Number.isSafeInteger(value.revision)) {
            throw Error('INVALID_PENDING_ACTION');
          }
          saved = { key: value.key, action: value.action, revision: value.revision, status: 'unknown' };
        }
      } catch {
        setMessage('无法读取待核实请求，请先核对服务器请求记录。');
        return;
      }
      if (saved) {
        try {
          const result = await api.requestStatus(sessionId, saved.key);
          if (controller.signal.aborted) return;
          if (result.key !== saved.key || !['unknown','pending','completed','failed'].includes(result.status)) {
            throw Error('INVALID_CARD_RESPONSE');
          }
          if (result.status === 'completed') {
            await load();
            if (controller.signal.aborted) return;
            clearPending();
            setMessage('已恢复已完成的行动。');
          } else {
            setPending({ ...saved, status: result.status, error: result.error ?? null });
            setText(saved.action);
            setMessage('已恢复原请求，请查询后再操作。');
          }
        } catch (error) {
          if (controller.signal.aborted) return;
          if (error instanceof CardHttpError && [401, 403].includes(error.status)) throw error;
          setPending(saved);
          setText(saved.action);
          setMessage(cardError(error) + ' 请查询原请求。');
        }
        setRecoveryBlocked(false);
        return;
      }
      const recent = await api.requests(sessionId);
      if (controller.signal.aborted) return;
      const waiting = recent.filter(x => x.status === 'pending');
      if (waiting.length > 1) {
        setMessage('发现多个待核实请求，请联系管理员核对；请勿重复提交。');
        return;
      }
      const item = waiting[0];
      if (item) {
        setPending({ key: item.key, action: item.action, revision: item.expected_revision, status: 'pending' });
        setText(item.action);
        setMessage('发现待处理请求，请核对原请求。');
      } else {
        setMessage('会话已读取；如有更早的未知请求，请先核实。');
      }
      setRecoveryBlocked(false);
    }
    void restore().catch(error => { if (!controller.signal.aborted) setMessage(cardError(error)); });
    return () => controller.abort();
  }, [api, controller, sessionId]);
  useEffect(() => {
    if (!pending || pending.status === 'failed') return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, [pending]);
  async function apply(result: RequestItem, current: NonNullable<typeof pending>) {
    if (!['unknown', 'pending', 'completed', 'failed'].includes(result.status) || result.key !== current.key) throw new Error('INVALID_CARD_RESPONSE');
    if(result.model_snapshot)setRequestModel(result.model_snapshot);
    if (result.status === 'completed') { await load(); clearPending(); setPending(null); setText(''); setMessage('行动已完成，历史已更新。'); }
    else { const latest=await api.modelStatus().catch(()=>null);if(!controller.signal.aborted)setModel(latest); setPending({ ...current, status: result.status, error: result.error ?? null }); setMessage(result.status === 'failed' ? `行动未完成：${result.error ? cardError(new CardHttpError(400,result.error)) : '生成失败'} 可由你决定是否重新提交。` : result.status === 'unknown' ? '服务端尚未确认这次请求；请保留当前页面并继续查询，不要创建新请求。' : '行动仍在处理；请继续查询。'); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); if (!session || pending || busy || recoveryBlocked || !!session?.next_id || !model?.available || !text.trim()) return;
    if(members && ((mode==='manual'&&speakers.length!==1)||(mode==='multi'&&(speakers.length<2||speakers.length>3)))){setMessage('请选择所需的群聊参与角色。');return;}
    const current = { key: crypto.randomUUID(), action: text, revision: session.revision, status: 'unknown' as const, modelBinding:model?.binding };
    try{sessionStorage.setItem(pendingKey,JSON.stringify(current));}catch{setMessage('本机无法保存请求标识，未提交行动。');return;}
    setPending(current); setBusy(true); setMessage('正在提交行动……');
    let received = false;
    try { const result = members ? await api.groupAction(sessionId,{idempotencyKey:current.key,expectedRevision:current.revision,action:current.action,mode,...(mode==='multi' && requireAllSelected ? {requireAllSelected:true} : {}),participantIds:mode==='auto'?[]:speakers,...(current.modelBinding?{modelBinding:current.modelBinding}:{})}) : await api.action(sessionId, { idempotencyKey: current.key, expectedRevision: current.revision, action: current.action, ...(current.modelBinding?{modelBinding:current.modelBinding}:{}) }); received = true; await apply(result, current); }
    catch (e) {
      if (!controller.signal.aborted) {
        // These responses occur before the candidate records a new request.
        if (!received && e instanceof CardHttpError && ['MODEL_NOT_AUTHORIZED','MODEL_APPROVAL_REQUIRED','MODEL_APPROVAL_EXPIRED','MODEL_CREDENTIAL_MISSING','MODEL_CONFIG_INVALID','MODEL_BINDING_CHANGED','MODEL_NOT_CONFIGURED', 'RATE_LIMITED', 'SESSION_LIMIT', 'VOLUME_CONTINUED', 'AUTH_REQUIRED', 'ACCOUNT_MISMATCH', 'ORIGIN_REJECTED', 'REVISION_CONFLICT'].includes(e.code || '')) { clearPending(); setPending(null); setMessage(cardError(e)); if (e.code === 'REVISION_CONFLICT' || e.code === 'VOLUME_CONTINUED') await load().catch(() => {}); }
        else { setMessage(`${cardError(e)} 本次结果未知，请查询原请求。`); }
      }
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }
  async function query(recover: boolean) {
    if (!pending || busy) return; setBusy(true);
    try { await apply(recover ? await api.recover(sessionId, pending.key) : await api.requestStatus(sessionId, pending.key), pending); }
    catch (e) { if (!controller.signal.aborted) setMessage(cardError(e)); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }
  const [forkRetry,setForkRetry]=useState(()=>{try{return !!sessionStorage.getItem(pendingKey+':branch');}catch{return false;}});
  const [related,setRelated]=useState<SessionItem[]>([]);
  async function loadRelated(){
    try{const list=await api.sessions();if(controller.signal.aborted)return;
      const family=new Set([sessionId]);
      for(let i=0;i<list.length;i++){const size=family.size;for(const v of list){
        const parent=v.previous_id??v.fork_source;if(parent&&(family.has(parent)||family.has(v.id))){family.add(parent);family.add(v.id);}
      }if(size===family.size)break;}
      setRelated(list.filter(v=>family.has(v.id)));
    }catch(e){if(!controller.signal.aborted)setMessage(cardError(e));}
  }
  const [forkTurn,setForkTurn]=useState(0);
  const [forkName,setForkName]=useState('');
  async function createBranch(){
    if(!session||busy||pending||recoveryBlocked)return;
    setBusy(true);
    try {
      const storageKey=pendingKey+':branch';
      const saved=sessionStorage.getItem(storageKey);
      const attempt=saved?JSON.parse(saved):{key:crypto.randomUUID(),title:forkName.trim(),revision:forkTurn};
      if(!attempt.title)throw Error('EMPTY_TITLE');
      sessionStorage.setItem(storageKey,JSON.stringify(attempt));setForkRetry(true);
      const result=await api.branch(sessionId,attempt.key,attempt.revision,attempt.title);
      if(!controller.signal.aborted){sessionStorage.removeItem(storageKey);onSession(result.id);}
    } catch(e){if(!controller.signal.aborted){if(e instanceof CardHttpError&&[400,413].includes(e.status)){sessionStorage.removeItem(pendingKey+':branch');setForkRetry(false);}setMessage(cardError(e));}}
    finally{if(!controller.signal.aborted)setBusy(false);}
  }
  async function exportStory(format:'json'|'md') {
    if(!session) return;
    try {
      const current=await api.session(sessionId);
      if(controller.signal.aborted)return;
      if(current.revision!==session.revision) throw new CardHttpError(409,'REVISION_CONFLICT');
      const turns=new Map<number,{revision:number;action:string;replies:{participantId:string;name:string;text:string}[]}>();
      for(const row of members?groupHistory:history) {
        const revision=row.resulting_revision;
        const turn=turns.get(revision)??{revision,action:row.action,replies:[]};
        const participantId='participant_id' in row?row.participant_id:session.card_id;
        turn.replies.push({participantId,name:members?.find(m=>m.id===participantId)?.display_name??current.character_name??'角色',text:'body' in row?row.body:row.narrative});
        turns.set(revision,turn);
      }
      if(turns.size!==current.revision) throw Error('INCOMPLETE_HISTORY');
      const story={version:1,sessionId,previousId:current.previous_id??null,cardVersion:session.card_id,title:current.title||current.character_name||'会话',opening,openingSpeaker:members?.find(m=>m.card_id===session.card_id)?.id??session.card_id,participants:(members??[]).map(m=>({id:m.id,name:m.display_name,cardVersion:m.card_id})),turns:[...turns.values()]};
      const content=format==='json'?JSON.stringify(story,null,2):['# '+story.title,opening&&((current.character_name||'角色')+' · 开场\n\n'+opening),...story.turns.flatMap(t=>['## 第 '+t.revision+' 回合','玩家\n\n'+t.action,...t.replies.map(r=>r.name+'\n\n'+r.text)])].filter(Boolean).join('\n\n');
      const url=URL.createObjectURL(new Blob([content],{type:format==='json'?'application/json':'text/markdown;charset=utf-8'}));
      const link=document.createElement('a');link.href=url;link.download='story-'+sessionId+'.'+format;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch(error) { if(!controller.signal.aborted)setMessage(cardError(error)); }
  }
  const [folio, setFolio] = useState<FolioBook | null>(null);
  /** 成卷: re-typeset what is already loaded; the only extra read is the card name for the title. */
  function openFolio() {
    const turns: FolioTurn[] = [];
    if (members) for (const row of groupHistory) {
      const index = members.findIndex(member => member.id === row.participant_id);
      const part = { speaker: members[index]?.display_name || '未命名角色', pigment: (Math.max(0, index) % 8) + 1, text: row.body };
      const last = turns.at(-1);
      if (last?.key === row.key) last.parts.push(part); else turns.push({ key: row.key, label: row.resulting_revision, action: row.action, parts: [part] });
    } else for (const row of history) turns.push({ key: row.key, label: row.resulting_revision, action: row.action, parts: [{ text: row.narrative }] });
    setFolio({ title: members ? members.map(member => member.display_name || '未命名角色').join('、') : '角色卡会话', opening: opening || undefined, turns });
    if (!members && session) void api.card(session.card_id).then(card => { const name = card.name || card.parsed?.name; if (name && !controller.signal.aborted) setFolio(old => old && { ...old, title: name }); }).catch(() => undefined);
  }
  function back() { if (pending && pending.status !== 'failed' && !window.confirm('当前请求尚未确认。原请求标识已保存在本标签页，返回后请查询；离开不会撤销已提交的行动。仍要离开吗？')) return; onBack(); }
  return <GameShell saveId={`card-${sessionId}`} readingReady={!!session} readingScope={`card:${owner}:${sessionId}`} onReadingPositionChange={ignorePosition}>
    <header className="game-topline card-session-heading"><div><h1>{members?'角色卡群聊':'角色卡会话'}</h1><span>独立会话 · 修订 {session?.revision ?? '—'}</span></div>{FOLIO_ENABLED ? <div className="actions"><button type="button" className="secondary" disabled={!session} onClick={openFolio}>成卷</button><button className="secondary" onClick={back}>返回卡库</button></div> : <button className="secondary" onClick={back}>返回卡库</button>}</header>
    <section className="card card-ui-section" aria-label="角色卡模型状态"><label>本次游玩的模型<select value={choice} disabled={busy||!!pending||recoveryBlocked} onChange={e=>{
      const value=e.target.value;
      setChoice(value);
      try{if(value)sessionStorage.setItem(preferenceKey,value);else sessionStorage.removeItem(preferenceKey);}catch{/* Applies for this visit. */}
    }}><option value="">宿主默认</option>{options.map(option=><option key={option.id} value={option.id}>青鸟 · {option.title} · {option.model}</option>)}
    {choice&&!preset&&<option value={choice}>先前选择的青鸟配置已移除</option>}</select></label>
    {!options.length&&<small>在青鸟设置中保存启用的模型，即可在此选择。</small>}<p>{!model?(modelError || (choice&&hostModel?'此青鸟配置未获当前宿主授权，已暂停生成。':'正在核验宿主模型…')):model.mode==='synthetic'?'合成演示（非真实 AI）':model.model?`宿主模型：${model.model} · ${model.protocol} · 输出上限 ${model.maxOutputTokens} tokens`:'宿主模型不可用'}</p>{model?.reason&&<p role="status">{cardError(new CardHttpError(403,model.reason))}</p>}{model?.counting&&<p>本地文本 token 估算并预留余量；不等于供应商账单。剩余调用：{model.remainingCalls??'待授权'}</p>}{requestModel?.model&&<p>最近核实请求固定模型：{requestModel.model}</p>}</section>
    {session&&<section className="card card-ui-section" aria-label="故事卷册">
      <h2>{session.title||session.character_name||'故事卷册'}</h2>
      <details onToggle={e=>{if(e.currentTarget.open)void loadRelated();}}><summary>切换故事分支</summary><ul>{related.map(v=><li key={v.id}><button disabled={v.id===sessionId} onClick={()=>onSession(v.id)}>{v.title||v.character_name}{v.fork_source?' · 第 '+v.fork_revision+' 回合分叉':v.previous_id?' · 续卷':' · 原故事'}{v.id===sessionId?'（当前）':''}</button></li>)}</ul></details>
      {(session.revision>=950||(session.request_count??0)>=1900)&&<p>本卷接近容量上限，可以另开续卷。</p>}
      <div className="actions"><button className="secondary" onClick={()=>void exportStory('md')}>导出 Markdown</button><button className="secondary" onClick={()=>void exportStory('json')}>导出 JSON</button>
      {session.fork_source&&<button className="secondary" onClick={()=>onSession(session.fork_source!)}>查看分支来源 · 第 {session.fork_revision} 回合</button>}
      {session.previous_id&&<button className="secondary" onClick={()=>onSession(session.previous_id!)}>阅读前卷</button>}
      <button className="secondary" disabled={busy||!!pending||recoveryBlocked} onClick={()=>void (async()=>{
        if(session.next_id){onSession(session.next_id);return;}
        if(!window.confirm('开启续卷后，本卷将保留供阅读。继续吗？'))return;
        setBusy(true);
        try {const next=await api.continueVolume(sessionId,session.revision);if(!controller.signal.aborted)onSession(next.id);}
        catch(e){if(!controller.signal.aborted)setMessage(cardError(e));}
        finally{if(!controller.signal.aborted)setBusy(false);}
      })()}>{session.next_id?'进入续卷':'开启续卷'}</button></div><details><summary>从此处开启新故事</summary><label>分叉回合<select value={forkTurn} onChange={e=>setForkTurn(Number(e.target.value))}><option value={0}>开场</option>{Array.from({length:session.revision},(_,i)=><option key={i+1} value={i+1}>第 {i+1} 回合之后</option>)}</select></label><label>分支名称<input value={forkName} maxLength={120} onChange={e=>setForkName(e.target.value)}/></label><button disabled={busy||!!pending||recoveryBlocked||(!forkName.trim()&&!forkRetry)} onClick={()=>void createBranch()}>建立或核实分支</button></details></section>}
    <div className="game-workspace card-session"><div className={`story-column${members?' card-group-column':''}`}>
      <div className="story-reading" role="region" tabIndex={0} aria-label="角色卡会话历史"><p role="status" className="card-session-status">{message}</p>
        {members && <section className="card card-ui-section" aria-label="群聊参与者"><h2>参与角色</h2><p>{members.map(m=>`${m.display_name||'未命名角色'} · ${m.id.slice(0,8)}`).join('、')}</p><p>默认策略：{strategy==='auto'?'自动轮流':'手动指定'}</p><div className="actions"><button type="button" disabled={busy||!!pending} onClick={()=>void (async()=>{try{const next=strategy==='manual'?'auto':'manual';const saved=await api.setGroupStrategy(sessionId,next);if(!controller.signal.aborted){rememberStrict(false,[]);setStrategy(saved.strategy);setMode(saved.strategy);}}catch(e){if(!controller.signal.aborted)setMessage(cardError(e));}})()}>切换默认策略</button></div></section>}
        {opening && <section className="card card-session-turn" data-reading-id="card-opening"><h2 className="jx-turn-no">开场</h2><p className="jx-narrative">{opening}</p></section>}
        {!(members?groupHistory.length:history.length) && session && <p>还没有完成的行动。</p>}
        {history.map(row => <section className="card card-session-turn" key={row.key} data-reading-id={row.key}><h2 className="jx-turn-no">行动 {row.resulting_revision}</h2><p className="jx-act">{row.action}</p><h3 className="jx-visually-hidden">剧情</h3><p className="jx-narrative">{row.narrative}</p></section>)}
        {members && groupHistory.map((row,index)=>{const speakerIndex=members.findIndex(x=>x.id===row.participant_id);const speakerName=members[speakerIndex]?.display_name||'未命名角色';return <section className="card card-session-turn jx-speaker-turn" key={`${row.key}:${row.ordinal}`} data-reading-id={`${row.key}:${row.ordinal}`} style={{'--jx-speaker':`var(--jx-pigment-${(Math.max(0,speakerIndex)%8)+1})`} as CSSProperties}>{(index===0||groupHistory[index-1]?.key!==row.key)&&<><h2 className="jx-turn-no">行动 {row.resulting_revision}</h2><p className="jx-act">{row.action}</p></>}<h3 className="jx-speaker" data-initial={Array.from(speakerName)[0]}>{speakerName}<span className="jx-speaker-id"> · {row.participant_id.slice(0,8)}</span></h3><p>{row.body}</p></section>;})}
        {pending && <section className="card card-session-pending jx-receipt" aria-label="待核实行动"><p>请求状态：{pending.status}。{pending.status === 'failed' ? '此请求已失败。' : '请勿刷新或离开页面。'}</p>
          {pending.status !== 'failed' ? <div className="actions"><button disabled={busy} onClick={() => void query(false)}>查询原请求</button><button disabled={busy} onClick={() => void query(true)}>核对过期请求</button></div> : <button disabled={busy} onClick={() => { clearPending(); setPending(null); setMessage('可以修改行动并主动再次提交。'); }}>准备新行动</button>}</section>}
      </div>
      {members && <div className="card-ui-form card-group-controls">
        <label>本次发言方式<select value={mode} disabled={busy||!!pending} onChange={e=>{
          rememberStrict(false, []); setMode(e.target.value as typeof mode); setSpeakers([]);
        }}><option value="manual">手动指定</option><option value="auto">自动轮流</option><option value="multi">多角色一起回复</option></select></label>
        {mode === 'multi' && <label className="card-ui-check">
          <input type="checkbox" checked={requireAllSelected} disabled={busy||!!pending}
            onChange={e=>rememberStrict(e.target.checked, speakers)}/>要求每个选中角色都回复
        </label>}
        {mode !== 'auto' && <div role="group" aria-label="选择发言角色">{members.map(member=>
          <label className="card-ui-check" key={member.id}>
            <input type={mode==='manual'?'radio':'checkbox'} name="card-speaker" checked={speakers.includes(member.id)}
              disabled={busy||!!pending} onChange={e=>{
                const next = mode==='manual' ? [member.id] : e.target.checked
                  ? [...speakers, member.id] : speakers.filter(id=>id!==member.id);
                setSpeakers(next);
                if (mode==='multi' && requireAllSelected) rememberStrict(true, next);
              }}/>{member.display_name||'未命名角色'} · {member.id.slice(0,8)}
          </label>)}</div>}
      </div>}
      <form className="intent-composer" onSubmit={e => void submit(e)}><label htmlFor="card-action">你要做什么？</label><textarea id="card-action" aria-label="角色卡行动" value={text} maxLength={8000} onChange={e => setText(e.target.value)} disabled={!session || busy || !!pending || recoveryBlocked} /><button className="primary" type="submit" disabled={!session || busy || !!pending || recoveryBlocked || !!session?.next_id || !model?.available || !text.trim()}>{busy ? '处理中…' : '提交行动'}</button></form>
    </div></div>
  {folio && <Folio book={folio} onClose={() => setFolio(null)} />}</GameShell>;
}
