import { isCharacterProfile, type CharacterProfile, type ProfileField } from '../../../../packages/contracts/dist/character-profile.js';
import {ISOLATED_PLAYTEST} from '../playtest-channel';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { EvidenceSchema, ActionIntentSchema, SaveEnvelopeSchema, TurnReceiptSchema, type SaveEnvelope, type TurnReceipt } from '@jiuxiao/contracts';
import { CloudHttpError, cloudRequest } from '../cloud-sync';
import {createExperienceCursor,readExperience,type Experience} from '../experience-client';
import {IntegratedVisual} from '../tianguang/IntegratedVisual';
const unifiedExperience=import.meta.env.VITE_R05_EXPERIENCE==='true'||import.meta.env.VITE_R06_EXPERIENCE==='true';
import { createIdempotencyKey, readActionDraft, writeActionDraft } from '../storage';
import { formatReceiptDelta, projectReceiptEvents } from '../receipt-event-view';
import { GameShell, GameInfoDialog } from '../components/GameShell';
import { RealmChart, RealmPlaque } from '../ui/RealmSeal';
import { realmPercent, realmStatusFromSave } from '../ui/realm';
import {CloudGameCacheBridge} from '../cloud-game-cache-bridge';
import {buildGameplayBrief} from '../gameplay-brief';
import type {ReadingPosition} from '../cloud-game-cache';
import { readPublishedNarrative } from '../turn-narration';
import { cloudGameDiagnostic, cloudGameErrorPlan, type CloudGameNextStep } from './cloud-game-errors';

import { direct, quoteParts, readView, sceneEnabled, type Citation, type View, type Camera, type Mode } from '../tianguang/director';
import type { InkCue } from '../tianguang/TianguangScene';
const TianguangScene = lazy(()=>import('../tianguang/TianguangScene').then(module=>({default:module.TianguangScene})));

type ActionSuggestion = { sourceRevision?: number; opportunityId?: string; id: string; kind: string; label: string; text: string; intent?: {kind: string; payload: Record<string, unknown>} | undefined };
type PendingTurn = { evidence?:Citation[]; idempotencyKey: string; text: string; expectedRevision: number; clarificationOf?: string; action?: {kind:string;payload:Record<string,unknown>} };
type RefreshOutcome = { rulesUnavailable: boolean; suggestionsUnavailable: boolean };
type CloudGameProps = { saveId: string; onBack: () => void; onHome: () => void; onLogin: () => void; onWorld: () => void };
const saveCannotBeRead = (error: unknown) => error instanceof CloudHttpError && (error.status === 401 || error.code === 'NOT_FOUND');
function readPendingTurn(saveId: string): PendingTurn | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(`jiuxiao_cloud_pending_${saveId}`) || 'null');
    return value && typeof value.text === 'string' && value.text.length <= 8000
      && typeof value.idempotencyKey === 'string' && /^[\w-]{8,200}$/.test(value.idempotencyKey)
      && Number.isSafeInteger(value.expectedRevision) && value.expectedRevision >= 0
      && (value.evidence === undefined || EvidenceSchema.safeParse(value.evidence).success)
      && (value.action === undefined || ActionIntentSchema.safeParse({saveId,actorId:'pending-player',branchId:'root',expectedRevision:value.expectedRevision,idempotencyKey:value.idempotencyKey,...value.action}).success)
      && (value.clarificationOf === undefined || typeof value.clarificationOf === 'string')
      ? value as PendingTurn : null;
  } catch { return null; }
}

export function CloudGame(props: CloudGameProps) {
  return <CloudGameSession key={props.saveId} {...props} />;
}

function CloudGameSession({ saveId, onBack, onHome, onLogin, onWorld }: CloudGameProps) {
  const [showState, setShowState] = useState(false);
  const [experience,setExperience]=useState<Experience|null>(null);
  const experienceCursor=useRef(createExperienceCursor());
  const acceptedExperience=useRef<Experience|null>(null);
  const [profile, setProfile] = useState<CharacterProfile | null>(null);
  const [save, setSave] = useState<SaveEnvelope | null>(null);
  const [suggestions, setSuggestions] = useState<ActionSuggestion[]>([]);
  const [receipt, setReceipt] = useState<TurnReceipt | null>(null);
  const [narrative, setNarrative] = useState('');
  const [opening, setOpening] = useState<string[]>([]);
  const [scene, setScene] = useState('行旅');
  const [inventory,setInventory]=useState<{name:string;quantity:number}[]>([]);
  const [history, setHistory] = useState<{receipt:TurnReceipt;text:string|null;source:string|null}[]>([]);
  const [historyUnavailable,setHistoryUnavailable] = useState(false);
  const [nextBefore,setNextBefore] = useState<number|null>(null);
  const [selected,setSelected] = useState<ActionSuggestion|null>(null);
  const [enabled,setEnabled]=useState(sceneEnabled);
  const sceneActive=useRef(enabled);
  sceneActive.current=enabled;
  const [projected,setProjected]=useState<View|null>(null);
  const [citations,setCitations]=useState<Citation[]>([]);
  const [preference,setPreference]=useState<Mode|null>(null);
  const [manualCamera,setManualCamera]=useState<Camera|null>(null);
  const [cue,setCue]=useState<InkCue|null>(null);
  const [motionSkipped,setMotionSkipped]=useState(false);
  const returnFocus=useRef(false);
  const [showActions,setShowActions] = useState(false);
  const [text, setText] = useState(() => readActionDraft(`cloud-${saveId}`));
  const [busy, setBusy] = useState(false);
  const [refreshBusy, setRefreshBusy] = useState(true);
  const [saveNeedsRefresh, setSaveNeedsRefresh] = useState(true);
  const [failure, setFailure] = useState<{ next: CloudGameNextStep; diagnostic: string } | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [rulesUnavailable, setRulesUnavailable] = useState(false);
  const [pendingTurn, setPendingTurn] = useState<PendingTurn | null>(() => readPendingTurn(saveId));
  const bridge=useRef<CloudGameCacheBridge|null>(null);
  const [cacheReady,setCacheReady]=useState(false);
  const cacheBoot=useRef<Promise<{local:CloudGameCacheBridge;cached:Awaited<ReturnType<CloudGameCacheBridge['open']>>}>|null>(null);
  const cacheRestored=useRef(false);
  const [draftConflict,setDraftConflict]=useState<string>();
  const [readingPosition,setReadingPosition]=useState<ReadingPosition>();
  const [cacheKey,setCacheKey]=useState<string>();
  const abort=useRef(new AbortController());
  const gameRequest=useCallback(async(path:string,method='GET',body?:unknown)=>{
    const epoch=experienceCursor.current.begin();
    try{
      const response=await cloudRequest(path,method,body,bridge.current?.scope.ownerId,abort.current.signal);
      if(abort.current.signal.aborted||epoch!==experienceCursor.current.begin())throw new Error('GAME_SESSION_CHANGED');return response;
    }catch(error){
      if(unifiedExperience&&saveCannotBeRead(error)){
        experienceCursor.current.invalidate();acceptedExperience.current=null;
        setExperience(null);setProjected(null);setSave(null);setHistory([]);setNarrative('');setReceipt(null);
        setOpening([]);setSuggestions([]);setProfile(null);setInventory([]);setScene('行旅');setCue(null);setCitations([]);setText('');setSelected(null);setCacheReady(false);
      }
      throw error;
    }
  },[]);
  useEffect(()=>{
    const invalidate=()=>{experienceCursor.current.invalidate();acceptedExperience.current=null;setExperience(null);setProjected(null);setProfile(null);setInventory([]);setScene('行旅');setCue(null);setCitations([]);setSelected(null);try{bridge.current?.discardJournal();}catch{}abort.current.abort();setSave(null);setHistory([]);setOpening([]);setReceipt(null);setNarrative('');setText('');setPendingTurn(null);setSuggestions([]);setCacheReady(false);setFailure({next:'account',diagnostic:'GAME_SESSION_CHANGED'});setNotice('账号已改变，请重新进入这份存档。');};
    const check=()=>{const local=bridge.current;if(!local||document.visibilityState==='hidden'||abort.current.signal.aborted)return;
      void cloudRequest('/api/auth/session').then(result=>{if((result.account as {id?:unknown}|undefined)?.id!==local.scope.ownerId)invalidate();}).catch(error=>{if(error instanceof CloudHttpError&&error.status===401)invalidate();});};
    const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel('jiuxiao-cloud-game-session');
    if(channel)channel.onmessage=event=>{if(event.data?.ownerId===bridge.current?.scope.ownerId&&event.data?.apiBase===bridge.current?.scope.apiBase)invalidate();};
    window.addEventListener('focus',check);document.addEventListener('visibilitychange',check);
    return()=>{abort.current.abort();channel?.close();window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check);};
  },[]);

  const narrationReads = useRef(new Set<string>());
  const sending = useRef(false);
  const resultRegion = useRef<HTMLElement>(null);
  const presentingReceipt = useRef<string | null>(null);
  const [notice, setNotice] = useState('正在读取服务端存档……');
  const refreshNarration = useCallback((confirmed: TurnReceipt) => {
    const turnId = confirmed.idempotencyKey;
    if (narrationReads.current.has(turnId) || confirmed.decision.status !== 'accepted') return;
    narrationReads.current.add(turnId);
    const signal = abort.current.signal, epoch=experienceCursor.current.begin();
    void readPublishedNarrative(gameRequest, saveId, turnId, signal)
      .then(published => {
        if (signal.aborted||epoch!==experienceCursor.current.begin()) return;
        if (published) setHistory(previous => mergeHistory(previous, [{ receipt: confirmed, ...published }]));
        else if (presentingReceipt.current === turnId) setNarrative('行动已结算，正文可稍后刷新读取。');
      }).catch(() => {
        if (!signal.aborted && epoch===experienceCursor.current.begin() && presentingReceipt.current === turnId) setNarrative('行动已结算，正文暂时无法读取。');
      }).finally(() => { narrationReads.current.delete(turnId); });
  }, [gameRequest, saveId]);
  // P3 cache uses API/account/save scope; legacy draft is read only during owned-save migration.
  const changeText=(value:string)=>{setText(value);const current=bridge.current;if(current)void current.edit(value).then(()=>current.ready()).catch(()=>{setCacheReady(false);setNotice('草稿未保存：本机存储不可用或另一页面已修改。请保留输入并重新进入核对，当前不能提交。');});};
  const rememberPosition=useCallback((position:ReadingPosition)=>{void bridge.current?.remember(position).catch(()=>setNotice('阅读位置暂未保存，服务端进度不受影响。'));},[]);
  useEffect(() => {
    try {
      const key = `jiuxiao_cloud_pending_${saveId}`;
      if (pendingTurn) sessionStorage.setItem(key, JSON.stringify(pendingTurn));
      else sessionStorage.removeItem(key);
    } catch { /* The in-memory recovery request remains available. */ }
  }, [saveId, pendingTurn]);

  const ensureCache=useCallback(async()=>{
    if(!cacheBoot.current){
      const epoch=experienceCursor.current.begin();
      cacheBoot.current=(async()=>{
        const session=await gameRequest('/api/auth/session');const account=session.account as {id?:unknown}|undefined;
        if(typeof account?.id!=='string')throw Error('INVALID_SESSION');
        const local=new CloudGameCacheBridge(account.id,saveId),cached=await local.open();
        if(abort.current.signal.aborted||epoch!==experienceCursor.current.begin())throw Error('GAME_SESSION_CHANGED');
        bridge.current=local;return {local,cached};
      })().catch(error=>{cacheBoot.current=null;throw error;});
    }
    return cacheBoot.current;
  },[gameRequest,saveId]);
  const restoreCache=useCallback(async(next:SaveEnvelope,restorePresentation:boolean)=>{
    const epoch=experienceCursor.current.begin(),{local,cached}=await ensureCache();
    if(abort.current.signal.aborted||epoch!==experienceCursor.current.begin())throw Error('GAME_SESSION_CHANGED');
    if(!cacheRestored.current){
      const migrated=restorePresentation?(cached.draft||readActionDraft(`cloud-${saveId}`)):'';
      if(restorePresentation&&!cached.draft&&migrated)await local.edit(migrated);
      if(abort.current.signal.aborted||epoch!==experienceCursor.current.begin())throw Error('GAME_SESSION_CHANGED');
      cacheRestored.current=true;
      setDraftConflict(local.recoveryDraft);setCacheKey(cached.key);setReadingPosition(cached.position);
      if(restorePresentation){
        setText(migrated);
        const legacyPending=readPendingTurn(saveId);
        if(cached.pending)setPendingTurn(cached.pending);
        else if(!legacyPending||cached.history.some(row=>row.id===legacyPending.idempotencyKey))setPendingTurn(null);
        const last=cached.history.at(-1);if(last&&last.revision<=next.revision){setReceipt(last.receipt);setNarrative(last.text);}
        setHistory(previous=>mergeHistory(previous,cached.history.filter(row=>row.receipt.decision.status==='accepted'&&row.revision<=next.revision).map(row=>({receipt:row.receipt,text:row.text,source:'local-cache'}))));
      }
    }
    setCacheReady(local.recoveryDraft===undefined);
  },[ensureCache,saveId]);

  const refreshLegacy = useCallback(async (restorePresentation = false) => {
    setNotFound(false);
    setSaveNeedsRefresh(true);
    let response: Record<string, unknown>;
    try { response = await gameRequest(`/api/games/${encodeURIComponent(saveId)}`); }
    catch (error) {
      if (saveCannotBeRead(error)) {
        setSave(null);
        setSuggestions([]);
        setNotFound(error instanceof CloudHttpError && error.code === 'NOT_FOUND');
      }
      throw error;
    }
    const next = SaveEnvelopeSchema.parse(response.save);
    if (next.saveId !== saveId) throw new Error('INVALID_GAME_RESPONSE');
    await restoreCache(next,restorePresentation);
    if(abort.current.signal.aborted)throw new Error('GAME_SESSION_CHANGED');
    setProfile(isCharacterProfile(response.characterProfile) ? response.characterProfile : null);
    // Commit the scene and save together so an ordinary turn keeps its sound and camera.
    // A stale or missing projection immediately falls back to the original text interface.
    const nextView = sceneActive.current
      ? await gameRequest('/api/games/'+encodeURIComponent(saveId)+'/view')
        .then(body=>readView(body,next.revision,next.schemaVersion===3?next.branchId:'root',next.state.locationId,{
          saveId:next.saveId,ruleVersion:next.ruleVersion,canonVersion:next.canonVersion,
          canonArtifactHash:next.schemaVersion===3?next.canonArtifactHash:null,
        })).catch(()=>null)
      : null;
    if(abort.current.signal.aborted)throw new Error('GAME_SESSION_CHANGED');
    setProjected(nextView);
    setSave(next);
    const sceneValue=response.scene as {location?:unknown;inventory?:unknown}|undefined;
    setInventory(Array.isArray(sceneValue?.inventory)?sceneValue.inventory.filter((item):item is {name:string;quantity:number}=>!!item&&typeof item.name==='string'&&Number.isSafeInteger(item.quantity)&&item.quantity>0):[]);
    if(typeof sceneValue?.location==='string')setScene(sceneValue.location);
    try {
      const archive=await gameRequest(`/api/games/${encodeURIComponent(saveId)}/story`);
      const rows=parseHistory(archive.items,saveId,next.revision);
      setHistory(previous=>mergeHistory(previous,rows));setNextBefore(typeof archive.nextBefore==='number'?archive.nextBefore:null);setHistoryUnavailable(false);
    } catch { setHistoryUnavailable(true); }

    setOpening(Array.isArray(response.opening) ? response.opening.filter((line): line is string => typeof line === 'string').slice(0, 20) : []);
    if (restorePresentation && response.latestReceipt) {
      const prior = TurnReceiptSchema.parse(response.latestReceipt);
      if (prior.saveId !== saveId || prior.resultingRevision > next.revision) throw new Error('INVALID_GAME_RESPONSE');
      setReceipt(prior);
      setNarrative('这次行动已经确认，原剧情文字暂未读取。可重试读取存档，不会再次执行行动。');
      refreshNarration(prior);
    }
    let nextRulesUnavailable = false;
    let nextSuggestionsUnavailable = false;
    try {
      const result = await gameRequest(`/api/games/${encodeURIComponent(saveId)}/action-suggestions`);
      setSuggestions(Array.isArray(result.actions) ? result.actions.filter((value): value is ActionSuggestion =>
        !!value && typeof value === 'object' && typeof value.id === 'string' && typeof value.kind === 'string'
        && typeof value.label === 'string' && typeof value.text === 'string') : []);
    } catch (error) {
      setSuggestions([]);
      if (error instanceof CloudHttpError && error.code === 'RULES_NOT_READY') nextRulesUnavailable = true;
      else if (saveCannotBeRead(error)) {
        setSave(null);
        setNotFound(error instanceof CloudHttpError && error.code === 'NOT_FOUND');
        throw error;
      }
      else nextSuggestionsUnavailable = true;
    }
    setRulesUnavailable(nextRulesUnavailable);
    setSaveNeedsRefresh(false);
    return { save: next, rulesUnavailable: nextRulesUnavailable, suggestionsUnavailable: nextSuggestionsUnavailable } satisfies RefreshOutcome & { save: SaveEnvelope };
  }, [saveId,gameRequest,refreshNarration,restoreCache]);

  const refresh=useCallback(async(restorePresentation=false)=>{
    if(!unifiedExperience)return refreshLegacy(restorePresentation);
    const ticket=experienceCursor.current.begin();
    setNotFound(false);setSaveNeedsRefresh(true);
    let incoming:Experience;
    // Bind the account before the first game read; x-jiuxiao-account prevents
    // an account switch between auth/session and this response crossing scopes.
    await ensureCache();
    if(ticket!==experienceCursor.current.begin())throw Error('GAME_SESSION_CHANGED');
    try{incoming=readExperience(await gameRequest(`/api/games/${encodeURIComponent(saveId)}/experience`),saveId);}
    catch(error){
      if(saveCannotBeRead(error)){
        experienceCursor.current.invalidate();acceptedExperience.current=null;
        setSave(null);setProjected(null);setExperience(null);setSuggestions([]);setHistory([]);setNarrative('');setReceipt(null);
        setNotFound(error instanceof CloudHttpError&&error.code==='NOT_FOUND');
      }
      throw error;
    }
    const next=incoming.game.save;
    if(ticket!==experienceCursor.current.begin())throw Error('GAME_SESSION_CHANGED');
    await restoreCache(next,restorePresentation);
    if(abort.current.signal.aborted)throw Error('GAME_SESSION_CHANGED');
    if(!experienceCursor.current.accept(ticket,incoming)){
      const current=acceptedExperience.current;
      if(!current)throw Error('GAME_SESSION_CHANGED');
      if(current.revision<experienceCursor.current.minimumRevision())throw Error('GAME_CHANGED_DURING_READ');
      setSaveNeedsRefresh(false);
      return {save:current.game.save,rulesUnavailable:false,suggestionsUnavailable:false};
    }
    const previous=acceptedExperience.current;
    // A late null publication at the same revision cannot erase an already
    // received text preview. The full original text is retained by mergeHistory.
    if(previous?.revision===incoming.revision&&previous.integrations&&incoming.integrations){
      const published=new Map(previous.story.items.map(row=>[row.receipt.idempotencyKey,row]));
      incoming.story.items=incoming.story.items.map(row=>!row.text&&published.get(row.receipt.idempotencyKey)?.text
        ?published.get(row.receipt.idempotencyKey)!:row);
      const retained=new Map(previous.integrations.genesis.memories.map(row=>[row.id,row]));
      incoming.integrations.genesis.memories=incoming.integrations.genesis.memories.map(row=>
        !row.textPreview&&retained.get(row.id)?.textPreview?retained.get(row.id)!:row);
    }
    acceptedExperience.current=incoming;setExperience(incoming);
    setProfile(isCharacterProfile(incoming.game.characterProfile)?incoming.game.characterProfile:null);
    const nextView=sceneActive.current?readView(incoming.view,next.revision,next.schemaVersion===3?next.branchId:'root',next.state.locationId,{
      saveId:next.saveId,ruleVersion:next.ruleVersion,canonVersion:next.canonVersion,
      canonArtifactHash:next.schemaVersion===3?next.canonArtifactHash:null,
    }):null;
    setProjected(nextView);setSave(next);setScene(incoming.game.scene.location);setInventory(incoming.game.scene.inventory);
    setHistory(prior=>mergeHistory(prior,incoming.story.items));setNextBefore(incoming.story.nextBefore);setHistoryUnavailable(false);
    setOpening(incoming.game.opening);
    if(restorePresentation&&incoming.game.latestReceipt){
      const prior=incoming.game.latestReceipt;setReceipt(prior);
      const text=incoming.story.items.find(row=>row.receipt.idempotencyKey===prior.idempotencyKey)?.text;
      setNarrative(text??'行动已结算，正文可稍后刷新读取。');
      if(!text)refreshNarration(prior);
    }
    const proposals=incoming.integrations?.genesis.opportunities;
    setSuggestions(proposals?proposals.map(proposal=>({...incoming.actions.find(action=>action.id===proposal.actionId)!,
      label:proposal.title,sourceRevision:incoming.revision,opportunityId:proposal.id})):
      incoming.actions.map(action=>({...action,sourceRevision:incoming.revision})));
    setRulesUnavailable(false);setSaveNeedsRefresh(false);
    return {save:next,rulesUnavailable:false,suggestionsUnavailable:false};
  },[saveId,gameRequest,refreshLegacy,refreshNarration,restoreCache,ensureCache]);

  useEffect(() => {
    let active = true;
    void refresh(true).then(outcome => {
      if (!active) return;
      setNotice(outcome.rulesUnavailable ? cloudGameErrorPlan(new CloudHttpError(503, 'RULES_NOT_READY')).message
        : outcome.suggestionsUnavailable ? '存档已读取；当前无法读取行动建议，你仍可直接输入行动。'
          : '服务端存档已读取。提交后请以状态回执为准。');
      const pending=bridge.current?.snapshot().pending;if(pending)void queryPendingTurn(pending);
    })
      .catch(error => {
        if (!active) return;
        setNotFound(error instanceof CloudHttpError && error.code === 'NOT_FOUND');
        setSave(null);
        setNotice(error instanceof CloudHttpError?cloudGameErrorPlan(error).message:'存档或本机记录读取失败，请确认账号、网络和浏览器存储后重新进入。未自动提交行动。');
        setFailure({ next: error instanceof CloudHttpError && error.status === 401 ? 'account' : 'reload', diagnostic: cloudGameDiagnostic(error) });
      }).finally(() => { if (active) setRefreshBusy(false); });
    return () => { active = false; };
  }, [refresh]);

  async function reloadSave() {
    if (refreshBusy || busy) return;
    setRefreshBusy(true);
    setNotice('正在重新读取存档状态……');
    try {
      const outcome = await refresh();
      setFailure(null);
      setNotice(outcome.rulesUnavailable ? cloudGameErrorPlan(new CloudHttpError(503, 'RULES_NOT_READY')).message
        : outcome.suggestionsUnavailable ? '存档状态已更新；行动建议暂不可用，仍可直接输入。'
          : '存档状态已更新。请核对修订与回执后再继续。');
    } catch (error) {
      setNotFound(error instanceof CloudHttpError && error.code === 'NOT_FOUND');
      setNotice(cloudGameErrorPlan(error).message);
      const plan = cloudGameErrorPlan(error);
      setFailure({ next: plan.next === 'same-request' ? 'reload' : plan.next, diagnostic: cloudGameDiagnostic(error) });
    } finally { setRefreshBusy(false); }
  }

  async function sendTurn(request: PendingTurn, requestNarrative: boolean, recovering: boolean) {
    if (!save || busy || sending.current || refreshBusy || save.saveId !== saveId || (!recovering && saveNeedsRefresh)) return;
    const epoch=experienceCursor.current.begin();
    sending.current = true;
    setPendingTurn(request);
    setBusy(true);
    setFailure(null);
    if(view && !recovering) {
      const target=request.action?.payload.targetId;
      const object=view.spec.visibleObjects.find(o=>o.id===target || request.text.includes(o.label));
      setCue(object ? {key:request.idempotencyKey,objectId:object.id,label:object.label,phase:'writing'}:null);
      setMotionSkipped(false);
      returnFocus.current=true;
    }
    try {
      if(!bridge.current)throw new Error('GAME_CACHE_UNAVAILABLE');
      await bridge.current.prepare(request);
      if(epoch!==experienceCursor.current.begin()||abort.current.signal.aborted)throw Error('GAME_SESSION_CHANGED');
      setNotice(recovering ? '正在用原请求编号核对状态回执……' : '正在提交行动并等待服务器回执……');
      let result: Record<string, unknown>;
      try {
        const identity={...(request.evidence?.length?{evidence:request.evidence}:{}),saveId,actorId:save.state.playerId,branchId:'root',expectedRevision:request.expectedRevision,idempotencyKey:request.idempotencyKey,
          ...(request.clarificationOf?{clarificationOf:request.clarificationOf}:{})};
        result = request.action ? await gameRequest('/api/turns','POST',{
          intent:ActionIntentSchema.parse({...identity,kind:request.action.kind,payload:request.action.payload}),requestNarrative,
        }) : await gameRequest(`/api/games/${encodeURIComponent(saveId)}/turns`, 'POST', {
          ...(request.evidence?.length?{evidence:request.evidence}:{}),text: request.text, expectedRevision:request.expectedRevision,idempotencyKey:request.idempotencyKey,
          ...(request.clarificationOf?{clarificationOf:request.clarificationOf}:{}),requestNarrative,
        });
      } catch (error) {
        setCue(current=>current ? {...current,phase:'unknown'}:null);
        const plan = cloudGameErrorPlan(error);
        setFailure({ next: plan.next, diagnostic: cloudGameDiagnostic(error) });
        if (saveCannotBeRead(error)) {
          setSave(null);
          setSuggestions([]);
          setNotFound(error instanceof CloudHttpError && error.code === 'NOT_FOUND');
        }
        // A retry failing before settlement cannot disprove the original commit.
        // Retain its key until a matching receipt confirms the outcome.
        if(!recovering&&plan.next!=='same-request')await bridge.current!.abandonBeforeSettlement(request.idempotencyKey);
        setPendingTurn(recovering || plan.next === 'same-request' ? request : null);
        if (error instanceof CloudHttpError && error.code === 'RULES_NOT_READY') setRulesUnavailable(true);
        if (error instanceof CloudHttpError && error.code === 'REVISION_CONFLICT') {
          setSaveNeedsRefresh(true);
          setReceipt(null);
          try {
            const outcome = await refresh();
            setFailure(null);
            setNotice(outcome.rulesUnavailable ? cloudGameErrorPlan(new CloudHttpError(503, 'RULES_NOT_READY')).message
              : '这份存档已在别处更新。最新修订已读取；请核对后再继续。');
          } catch { setNotice(plan.message); }
        } else {
          if (plan.next === 'reload' || plan.next === 'account' || plan.next === 'home') setSaveNeedsRefresh(true);
          setNotice(recovering && error instanceof CloudHttpError && error.code === 'RULES_NOT_READY'
            ? '服务器规则尚未就绪，暂时无法核对原请求。之前的行动结果仍待确认。'
            : recovering && plan.next !== 'same-request' ? `${plan.message} 原请求的结果仍待确认。` : plan.message);
        }
        return;
      }

      let nextReceipt: TurnReceipt;
      try {
        nextReceipt = TurnReceiptSchema.parse(result.receipt);
        if (nextReceipt.saveId !== saveId || nextReceipt.idempotencyKey !== request.idempotencyKey) throw new Error('INVALID_GAME_RESPONSE');
      } catch (error) {
        const plan = cloudGameErrorPlan(error);
        setPendingTurn(request);
        setFailure({ next: 'same-request', diagnostic: cloudGameDiagnostic(error) });
        setNotice(plan.message);
        return;
      }
      presentingReceipt.current=nextReceipt.idempotencyKey;
      if(unifiedExperience&&nextReceipt.decision.status==='accepted'){
        experienceCursor.current.confirmRevision(nextReceipt.resultingRevision);
        if(nextReceipt.resultingRevision>(acceptedExperience.current?.revision??-1)){
          setProjected(null);setSaveNeedsRefresh(true);setShowState(false);
        }
      }
      setReceipt(nextReceipt);
      const resultNarrative = result.narrative && typeof result.narrative === 'object'
        ? result.narrative as Record<string, unknown> : undefined;
      const decision = nextReceipt.decision;
      setCue(current=>current ? {...current,phase:decision.status==='accepted'?'landed':'clarify'}:null);
      if(decision.status==='accepted')setCitations([]);
      const narrativePending = resultNarrative?.turnId === nextReceipt.idempotencyKey &&
        (resultNarrative.status === 'pending' || resultNarrative.status === 'running');
      setNarrative(typeof resultNarrative?.text === 'string' ? resultNarrative.text
        : decision.status === 'clarify' ? decision.question
          : decision.status === 'rejected' ? decision.message
            : narrativePending ? '行动已结算，正文正在生成。' : recovering ? '行动已确认。' : '行动已执行。');
      const local=await bridge.current.finish(request.idempotencyKey,nextReceipt,typeof resultNarrative?.text==='string'?resultNarrative.text:decision.status==='clarify'?decision.question:decision.status==='rejected'?decision.message:'行动已确认。');
      if(epoch!==experienceCursor.current.begin()||abort.current.signal.aborted)throw Error('GAME_SESSION_CHANGED');
      setPendingTurn(null);
      if(decision.status==='accepted') {
        const received=typeof resultNarrative?.text==='string'?resultNarrative.text:null;
        setHistory(previous=>mergeHistory(previous,[{receipt:nextReceipt,text:received,source:typeof resultNarrative?.source==='string'?resultNarrative.source:null}]));
        if (narrativePending) refreshNarration(nextReceipt);
      }
      setSelected(null);
      setText(local.draft);
      try {
        const outcome = await refresh();
        const baseNotice = recovering
          ? decision.status === 'accepted' ? '行动已确认，当前存档已同步。'
            : decision.status === 'clarify' ? '还需要补充说明；存档状态没有变化。'
              : '这次行动没有执行；存档状态没有变化。你可以修改后再试。'
          : decision.status === 'accepted' ? '行动已结算，当前存档已更新。'
            : decision.status === 'clarify' ? '还需要补充说明后才能继续；存档状态没有变化。'
              : '这次行动没有执行，存档状态没有变化。你可以修改后再试。';
        setNotice(outcome.rulesUnavailable
          ? `${cloudGameErrorPlan(new CloudHttpError(503, 'RULES_NOT_READY')).message} 已保留刚收到的回执。`
          : outcome.suggestionsUnavailable ? `${baseNotice} 行动建议暂不可用，你仍可直接输入。` : baseNotice);
      } catch (error) {
        setFailure({ next: saveCannotBeRead(error) ? cloudGameErrorPlan(error).next : 'reload', diagnostic: cloudGameDiagnostic(error) });
        setNotice(saveCannotBeRead(error)
          ? '行动回执已收到，但当前账号暂不能读取这份存档。请确认账号后再继续。'
          : '行动回执已收到，但最新存档暂未刷新。请重新读取状态后继续；本次回执仍显示在页面上。');
      }
    } catch {
      if(epoch!==experienceCursor.current.begin()||abort.current.signal.aborted)return;
      setPendingTurn(request);setFailure({next:'same-request',diagnostic:'GAME_CACHE_UNAVAILABLE'});
      setNotice('本机记录未能确认保存，原请求已保留。请先查询服务端结果，避免重复行动。');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const utterance = text.trim();
    if (!save || !utterance || busy || refreshBusy || saveNeedsRefresh || pendingTurn || rulesUnavailable) return;
    const clarificationOf = receipt?.decision.status === 'clarify' && receipt.decision.revision === save.revision
      ? receipt.idempotencyKey : undefined;
    const request: PendingTurn = {
      text: utterance,
      ...(view && citations.length ? {evidence:citations.filter(c=>view.facts.some(f=>f.id===c.factId))}:{}),
      expectedRevision: selected?.text.trim()===utterance ? selected.sourceRevision??save.revision : save.revision,
      idempotencyKey: createIdempotencyKey(),
      ...(clarificationOf ? { clarificationOf } : {}),
      ...(selected?.intent && selected.text.trim()===utterance ? {action:selected.intent}:{}),
    };
    await sendTurn(request, true, false);
  }

  async function queryPendingTurn(known?:PendingTurn) {
    const target=known??pendingTurn;
    if(!target||busy||(!known&&refreshBusy))return;
    const epoch=experienceCursor.current.begin();
    setBusy(true);
    try {
      const result=await gameRequest(`/api/games/${encodeURIComponent(saveId)}/receipts/${target.idempotencyKey}`);
      if(result.status!=='confirmed'||!result.receipt){setNotice('尚未查询到回执，结果仍待核实。可以再次查询，或用原请求编号核对。');return;}
      const confirmed=TurnReceiptSchema.parse(result.receipt);
      if(confirmed.saveId!==saveId||confirmed.idempotencyKey!==target.idempotencyKey)throw new Error('INVALID_RECEIPT');
      if(unifiedExperience&&confirmed.decision.status==='accepted'){
        experienceCursor.current.confirmRevision(confirmed.resultingRevision);
        if(confirmed.resultingRevision>(acceptedExperience.current?.revision??-1)){
          setProjected(null);setSaveNeedsRefresh(true);setShowState(false);
        }
      }
      const local=await bridge.current?.finish(target.idempotencyKey,confirmed,'服务端已确认此行动；原正文将从剧情记录读取。');
      if(!local)throw new Error('GAME_CACHE_UNAVAILABLE');
      if(epoch!==experienceCursor.current.begin()||abort.current.signal.aborted)throw Error('GAME_SESSION_CHANGED');
      presentingReceipt.current=confirmed.idempotencyKey;
      setReceipt(confirmed);setPendingTurn(null);setText(local.draft);await refresh();setNotice('已从服务端恢复回执；没有重新结算。');
    }catch{setNotice('暂时无法查询，待决请求保持不变。');}finally{setBusy(false);}
  }
  async function reconcilePendingTurn() {
    if (!pendingTurn || busy) return;
    // requestNarrative is presentation-only; keep the same action fingerprint/key
    // and omit another model call while resolving an ambiguous transport result.
    await sendTurn(pendingTurn, false, true);
  }

  function chooseSuggestion(item:ActionSuggestion) {
    changeText(item.text);setSelected(item);setShowActions(false);
    document.getElementById('p2-action-input')?.focus();
  }
  function suggestionButton(item:ActionSuggestion) {
    return <button type="button" className="story-suggestion" key={item.id} data-opportunity-id={item.opportunityId} data-source-revision={item.sourceRevision}
      disabled={busy||refreshBusy||saveNeedsRefresh||!!pendingTurn||rulesUnavailable} onClick={()=>chooseSuggestion(item)}>{item.label}</button>;
  }
  async function loadEarlier() {
    if(nextBefore===null||!save)return;
    const epoch=experienceCursor.current.begin();
    try{
      const result=unifiedExperience
        ?readExperience(await gameRequest(`/api/games/${encodeURIComponent(saveId)}/experience?before=${nextBefore}`),saveId).story
        :await gameRequest(`/api/games/${encodeURIComponent(saveId)}/story?before=${nextBefore}`);
      if(abort.current.signal.aborted||epoch!==experienceCursor.current.begin())return;
      setHistory(previous=>mergeHistory(previous,parseHistory(result.items,saveId,save.revision)));
      setNextBefore(typeof result.nextBefore==='number'?result.nextBefore:null);
    }catch{setNotice('较早的经历暂时无法读取，请稍后重试。');}
  }
  const eventRows=projectReceiptEvents(receipt);
  const currentInHistory=history.some(row=>row.receipt.idempotencyKey===receipt?.idempotencyKey&&!!row.text);
  useLayoutEffect(()=>{
    // A real reply first renders while its local cache is being committed, then
    // becomes a taller history entry. Re-align both phases and the settled UI.
    // Passive archive/cache restoration never overrides a reader's saved anchor.
    if(!receipt||presentingReceipt.current!==receipt.idempotencyKey)return;
    const result=resultRegion.current,reading=result?.closest<HTMLElement>('.story-reading');
    if(!result||!reading)return;
    const target=receipt.decision.status==='accepted'?(result.querySelector<HTMLElement>('p')??result):result;
    const padding=Number.parseFloat(getComputedStyle(reading).paddingTop)||0;
    reading.scrollTop+=target.getBoundingClientRect().top-reading.getBoundingClientRect().top-padding;
    if(!busy&&!pendingTurn&&(receipt.decision.status!=='accepted'||currentInHistory)){
      presentingReceipt.current=null;
      if(receipt.decision.status==='accepted')rememberPosition({entryId:receipt.idempotencyKey,
        fraction:Math.max(0,Math.min(1,(reading.getBoundingClientRect().top-result.getBoundingClientRect().top)/Math.max(1,result.offsetHeight)))});
    }
  },[receipt,currentInHistory,busy,pendingTurn,rememberPosition]);
  const stand=projected?.spec.stand;
  const view=enabled && save && stand?.saveId===save.saveId && stand.ruleVersion===save.ruleVersion &&
    stand.canonVersion===save.canonVersion && stand.canonArtifactHash===(save.schemaVersion===3?save.canonArtifactHash:null) &&
    stand.branchId===(save.schemaVersion===3?save.branchId:'root') && stand.revision===save.revision &&
    stand.placeId===save.state.locationId ? projected:null;
  const plan=direct(receipt,!!view?.npcs.length);
  const mode=preference==='tan'&&!view?.npcs.length?'you':preference??plan.mode;
  const camera=manualCamera??(mode==='tan'?'interaction':plan.camera);
  function switchMode(value:Mode){setPreference(value);setManualCamera(null);}
  function addCitation(value:Citation){
    if(!view?.facts.some(f=>f.id===value.factId)||busy||pendingTurn)return;
    setCitations(list=>[...list.filter(c=>c.factId!==value.factId),value].slice(-8));
    document.getElementById('p2-action-input')?.focus({preventScroll:true});
  }
  function renderPassage(line:string, row:HistoryEntry, start:number) {
    if(!view || row.receipt.decision.status!=='accepted')return line;
    const reported=new Set(row.receipt.decision.events.map(e=>e.payload.clueId));
    return quoteParts(line,row.receipt.idempotencyKey,view.facts.filter(f=>reported.has(f.id)),start).map((part,i)=>part.citation
      ? <button key={i} className="tg-quote" data-fact-id={part.citation.factId} title="摘句为证" aria-label={'摘句为证：'+part.text} onClick={()=>addCitation(part.citation!)}>{part.text}</button>
      : part.text);
  }
  useEffect(()=>{
    if(!busy&&returnFocus.current) {
      returnFocus.current=false;
      const input=document.getElementById('p2-action-input');
      if(document.activeElement===document.body || document.activeElement?.closest('.story-composer'))input?.focus({preventScroll:true});
    }
  },[busy]);
  const canAct=cacheReady&&!!save&&!busy&&!refreshBusy&&!saveNeedsRefresh&&!pendingTurn&&!rulesUnavailable;
  const focusedStory = !experience?.integrations && !!view && mode !== 'du' && history.length > 0;
  const shownHistory = focusedStory ? history.slice(-1) : history;
  const realm=realmStatusFromSave(save);
  const [showRealm,setShowRealm]=useState(false);
  return <GameShell saveId={saveId} readingReady={!!save&&cacheReady&&!refreshBusy} immersive readingScope={cacheKey} readingPosition={readingPosition} onReadingPositionChange={rememberPosition}>
    {view&&!experience?.integrations&&<Suspense fallback={null}><TianguangScene view={view} camera={camera} mode={mode} duration={motionSkipped?0:plan.duration}
      locked={!!manualCamera||!!preference} unlock={()=>{setManualCamera(null);setPreference(null);}} skip={()=>setMotionSkipped(true)}
      setCamera={setManualCamera} setMode={switchMode} add={addCitation} cue={cue} openJourney={()=>setShowState(true)} exit={onBack}/></Suspense>}
    <header className="story-header"><div><span className="eyebrow">{ISOLATED_PLAYTEST?'九霄 · 隔离试玩':'九霄 · 行旅'}</span><h1>{scene}</h1></div>
      {realm&&<RealmPlaque status={realm} onOpen={()=>setShowRealm(true)}/>}
      <div className="story-utilities"><span aria-live="polite">{busy?'正在记录…':pendingTurn?'结果待确认':save?(historyUnavailable?'进度已保存':'经历已保存'):'正在读取…'}</span>
      <button className="quiet-action" disabled={unifiedExperience&&saveNeedsRefresh} onClick={()=>setShowState(true)}>人物 · 行囊</button>{unifiedExperience&&<button className="quiet-action" disabled={busy||refreshBusy} onClick={()=>void reloadSave()}>重读当前经历</button>}<button className="quiet-action" onClick={onBack}>离开此局</button></div>
    </header>
    <div className="story-first-workspace" data-testid="p2-cloud-game">
      <div className="story-reading" role="region" tabIndex={0} aria-label="剧情记录">
        {view&&experience?.integrations&&<IntegratedVisual plan={experience.integrations.visual} scope={cacheKey??saveId}/>}
        {save&&experience?.integrations&&experience.integrations.genesis.memories.length>0&&<details className="r05-memories" data-testid="r05-memories"><summary>留下的经历</summary>
          <p className="quiet-note">这些记载来自已经结算的行动；回看不会再次改变世界。</p>
          {experience.integrations.genesis.memories.map(memory=><article key={memory.id} data-memory-id={memory.id} data-memory-turn={memory.turnId}>
            <strong>{memory.title}</strong><p>{memory.textPreview||'行动已记下，原文尚未留存。'}{memory.textTruncated?'…':''}</p>
            <button className="quiet-action" type="button" onClick={()=>document.querySelector(`[data-reading-id="${memory.turnId}"]`)?.scrollIntoView({block:'start'})}>回看这段经历</button>
          </article>)}
        </details>}
        {!focusedStory&&nextBefore!==null&&<button className="quiet-action" onClick={()=>void loadEarlier()}>读取更早的经历</button>}
        {save&&!focusedStory&&!!opening.length&&<article className="story-prose" data-reading-id="opening" aria-label="故事开场">{opening.map((line,index)=><p key={index}>{line}</p>)}</article>}
        {save&&shownHistory.map(row=><article ref={row.receipt.idempotencyKey===receipt?.idempotencyKey?resultRegion:undefined} className="story-prose story-history-entry" data-reading-id={row.receipt.idempotencyKey} data-story-revision={row.receipt.resultingRevision} key={row.receipt.idempotencyKey}>
          <span className="story-turn-kind">{turnLabel(row.receipt)}{row.source==='local-cache'?' · 本机保留的原文':row.source==='model'?' · AI 生成':''}</span>
          {row.text?<div data-testid={row.receipt.idempotencyKey===receipt?.idempotencyKey?'p2-narrative':undefined}>{row.text.split('\n').map((line,index)=><p key={index}>{renderPassage(line,row,row.text!.split('\n').slice(0,index).reduce((n,s)=>n+s.length+1,0))}</p>)}</div>
            :<p className="quiet-note">这段经历的原剧情尚未留存，行动记录仍在。</p>}
        </article>)}
        {save&&receipt&&receipt.decision.status!=='accepted'&&<section data-reading-id={receipt.idempotencyKey} ref={resultRegion} className="story-action-feedback" aria-live="polite">
          <h2>{receipt.decision.status==='clarify'?'再说具体一点':'这次没有做到'}</h2>
          <p data-testid="p2-narrative">{receipt.decision.status==='rejected'?receipt.decision.message:'这次行动尚未执行。请补充想去的地点、想观察的对象或想说的话，也可以选下方的一项行动。'}</p>
          {receipt.decision.status==='clarify'&&'candidates' in receipt.decision&&receipt.decision.candidates.length>0&&<ul>{receipt.decision.candidates.map((candidate,index)=><li key={index}>{candidate.label}</li>)}</ul>}
        </section>}
        {save&&!!narrative&&!currentInHistory&&receipt?.decision.status==='accepted'&&<section data-reading-id={receipt?.idempotencyKey} ref={resultRegion} className="story-prose" aria-live="polite"><p data-testid="p2-narrative">{narrative}</p></section>}
        {!save&&<section className="story-action-feedback"><h2>{notFound?'找不到这份存档':'行旅尚未载入'}</h2><p data-testid="p2-status" role="status">{notice}</p><div className="actions"><button onClick={()=>void reloadSave()} disabled={refreshBusy}>重新读取存档</button><button onClick={notFound?onHome:onLogin}>{notFound?'回到首页':'账号与云档'}</button></div></section>}
        <section className="story-reading-end" />
      </div>
      {save&&<section className={`story-action-area${pendingTurn&&!busy?' story-awaiting-confirmation':''}`} aria-label="接下来怎么做">
        {draftConflict!==undefined&&<details open className="story-draft-conflict"><summary>还有一段未保存的输入</summary><p>另一页面已保存不同草稿。请先复制下面这段文字保留，再核对已保存的草稿；当前不能提交行动。</p><textarea aria-label="尚未保存的输入" readOnly value={draftConflict}/><button type="button" onClick={()=>{bridge.current?.discardJournal();window.location.reload();}}>使用已保存的草稿</button></details>}
        <p className="story-action-instruction">你可以描述自己的行动，九霄会根据当前世界规则决定结果。</p>
        <div className="story-suggestions" aria-label="可编辑的行动建议">{suggestions.slice(0,3).map(suggestionButton)}{suggestions.length>1&&<button type="button" className={`story-suggestion${suggestions.length>3?'':' story-more-compact'}`} onClick={()=>setShowActions(true)}>更多行动</button>}</div>
        {view&&citations.length>0&&<div className="tg-evidence" aria-label="随行动提交的证物">{citations.map(c=><button key={c.factId} disabled={!canAct} aria-label={'移除证物 '+view.facts.find(f=>f.id===c.factId)?.label} onClick={()=>setCitations(previous=>previous.filter(p=>p.factId!==c.factId))}>〔{view.facts.find(f=>f.id===c.factId)?.label}〕 ×</button>)}</div>}
        <form className="story-composer"  aria-busy={busy||refreshBusy} onSubmit={submit}>
          <label htmlFor="p2-action-input">接下来，你想怎么做？</label>
          <textarea id="p2-action-input" data-testid="p2-action-input" value={text} placeholder="例如：观察渡船。点击建议后也可以修改文字。" maxLength={8000} onChange={event=>{changeText(event.target.value);setSelected(null);}} disabled={!save||!cacheReady||busy||refreshBusy||rulesUnavailable}/>
          <button type="submit" className="primary" data-testid="p2-submit-action" disabled={!canAct||!text.trim()}>{busy?'正在判定行动…':view?'落笔':'确认行动 · 继续故事'}</button>
        </form>
        {historyUnavailable&&!pendingTurn&&<button className="quiet-action story-history-retry" disabled={busy||refreshBusy} onClick={()=>void reloadSave()}>重读剧情记录</button>}
        <div className="story-save-feedback" role="status" aria-live="polite">{busy?'正在处理这次行动，请稍候。':pendingTurn?'本次结果尚未确认，内容已保留。':receipt?.decision.status==='clarify'?'世界没有变化，可以补充后继续。':receipt?.decision.status==='rejected'?'世界没有变化，请调整行动。':save?(historyUnavailable?'进度已保存；剧情记录暂不可用，请重试读取。':'已保存当前经历。'):''}</div>
        {pendingTurn&&!busy&&<section className="story-action-feedback" role="alert"><p>结果待确认，请先查询或核对本次提交。</p><div className="story-recovery-actions"><button type="button" disabled={busy||refreshBusy} onClick={()=>void reconcilePendingTurn()}>核对本次提交</button><button type="button" disabled={busy||refreshBusy} onClick={()=>void queryPendingTurn()}>查询行动结果</button></div></section>}
        {failure&&!pendingTurn&&<section className="story-action-feedback"><p>{notice}</p>{failure.next==='account'?<button onClick={onLogin}>账号与云档</button>:failure.next==='home'?<button onClick={onBack}>查看存档列表</button>:<button disabled={busy||refreshBusy} onClick={()=>void reloadSave()}>重新读取存档</button>}</section>}
        {rulesUnavailable&&!pendingTurn&&<section className="story-action-feedback"><p>当前环境的剧情规则尚未开放，行动已暂停。</p><button disabled={refreshBusy||busy} onClick={()=>void reloadSave()}>重新读取存档</button></section>}
        <details className="story-help"><summary>玩法范围与规则记录</summary><nav aria-label="法律链接"><a href="/privacy">隐私政策</a> · <a href="/privacy-rights">隐私权利</a> · <a href="/terms">用户协议</a></nav>
          <p>当前支持已列出的移动、观察、交谈及物品和任务操作，暂时不能理解所有自然语言表达。修改建议文字后，会重新判断其含义。</p>
          <p>自动保存已确认的行动；结果不确定时请先核对。{historyUnavailable?'本环境未开启或暂时无法读取完整剧情保存。':''}</p>
          <p data-testid="p3-world-brief">{save?buildGameplayBrief(save,receipt,suggestions).questStatus:''}</p>
          {enabled&&<button className="quiet-action" onClick={()=>{setEnabled(false);setCitations([]);setCue(null);try{localStorage.setItem('scene.tianguang','off');const addr=new URL(location.href);addr.searchParams.delete('scene.tianguang');window.history.replaceState(window.history.state,'',addr);}catch{/* session rollback remains effective */}}}>切回原行旅界面</button>}
          <button className="quiet-action" onClick={onWorld}>阅读世界资料</button>
          <section aria-label="服务端存档状态"><p>存档版本 <strong data-testid="p2-revision">{save.revision}</strong> · 行旅时间 <strong data-testid="p2-game-minute">{String(save.state.facts.gameMinute??'未记录')}</strong></p>
          {save.schemaVersion===3&&<p>{save.memoryMode==='forgetting'?'真实遗忘':'存档与继续'}</p>}</section>
          <p data-testid="p2-status">{notice}</p>
          {receipt&&<section data-testid="p2-receipt"><p>{receipt.decision.status==='accepted'?'行动已执行。':receipt.decision.status==='clarify'?'还需要补充说明。':'行动未执行。'}</p>
          {eventRows.length?<ul>{eventRows.map(event=><li key={event.eventId}>{event.delta?formatReceiptDelta(event.delta):'存档状态已记录。'}</li>)}</ul>:<p>存档状态没有变化。</p>}
          <p>请求 {receipt.idempotencyKey} · 修订 {receipt.resultingRevision}</p></section>}
          {failure&&<p>{failure.diagnostic}</p>}
        </details>
      </section>}
    </div>
    {showActions&&<GameInfoDialog label="当前可以尝试" onClose={()=>setShowActions(false)}><p>选择一项填入行动框，确认后才会执行。</p><div className="story-all-actions">{suggestions.map(suggestionButton)}</div></GameInfoDialog>}
    {showRealm&&realm&&<GameInfoDialog label="境界" className="jx-realm-dialog" onClose={()=>setShowRealm(false)}><RealmChart status={realm}/></GameInfoDialog>}
    {showState&&save&&<GameInfoDialog label="人物与行囊" onClose={()=>setShowState(false)}>
      {profile && <section aria-label="玩家设定"><h2>玩家设定</h2><dl>{Object.entries({name:"姓名",personality:"性格",origin:"出身",appearance:"外貌",goal:"个人目标"}).map(([key,label]) => profile[key as ProfileField] && <div key={key}><dt>{label}</dt><dd>{profile[key as ProfileField]}</dd></div>)}</dl></section>}
      <h2>规则状态</h2><p>当前地点：{scene}</p>{realm&&<p>境界：{realm.realm}期{realm.perfected?'圆满':`（修为 ${realmPercent(realm)}%）`}</p>}<p>体力：{String(save?.state.facts.stamina??'未记录')}</p><h2>行囊</h2>{inventory.length?<ul>{inventory.map(item=><li key={item.name}>{item.name} ×{item.quantity}</li>)}</ul>:<p>暂无可显示的随身物品。</p>}<details><summary>存档与技术详情</summary><pre>{JSON.stringify(save,null,2)}</pre></details><button className="quiet-action" onClick={onLogin}>账号与存档管理</button></GameInfoDialog>}
  </GameShell>;
}

type HistoryEntry={receipt:TurnReceipt;text:string|null;source:string|null};
function parseHistory(value:unknown,saveId:string,revision:number):HistoryEntry[] {
 if(!Array.isArray(value)||value.length>100)throw new Error('INVALID_STORY_HISTORY');
 return value.map(raw=>{if(!raw||typeof raw!=='object')throw new Error('INVALID_STORY_HISTORY');const row=raw as Record<string,unknown>;
  const receipt=TurnReceiptSchema.parse(row.receipt);if(receipt.saveId!==saveId||receipt.decision.status!=='accepted'||receipt.resultingRevision>revision)throw new Error('INVALID_STORY_HISTORY');
  if(row.text!==null&&(typeof row.text!=='string'||row.text.length>100000))throw new Error('INVALID_STORY_HISTORY');
  return {receipt,text:row.text as string|null,source:typeof row.source==='string'?row.source:null};});
}
function mergeHistory(previous:HistoryEntry[],rows:HistoryEntry[]):HistoryEntry[]{
 const merged=new Map(previous.map(row=>[row.receipt.idempotencyKey,row]));for(const row of rows){const prior=merged.get(row.receipt.idempotencyKey);merged.set(row.receipt.idempotencyKey,row.text===null&&prior?.text?prior:row);}
 return [...merged.values()].sort((a,b)=>a.receipt.resultingRevision-b.receipt.resultingRevision);
}
function turnLabel(receipt:TurnReceipt):string {
 if(receipt.decision.status!=='accepted')return '行旅';
 const event=receipt.decision.events[0]?.type??'';
 return event.startsWith('talk.')?'交谈':event.startsWith('observe.')?'观察':event.startsWith('move.')?'行路':event.startsWith('quest.')?'任务':'行旅';
}
