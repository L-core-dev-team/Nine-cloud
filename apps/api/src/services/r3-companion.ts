import { createHash } from 'node:crypto';
import type { SceneSpec } from '@jiuxiao/scene';
import type { TurnReceipt } from '@jiuxiao/contracts';
import { playerReceipt, type WorldView } from './player-world-view.js';

export function companionFrame(saveId:string, view:WorldView, scene:SceneSpec, receipt:TurnReceipt|null) {
  const stand=scene.stand;
  if(view.r3World!==true || stand.revision!==view.revision || stand.branchId!==view.branchId ||
    stand.placeId!==view.place.id || stand.gameMinute!==view.gameMinute) return null;
  const publicReceipt=receipt?playerReceipt(receipt):null;
  const committed=publicReceipt?.saveId===saveId && 'branchId' in publicReceipt && publicReceipt.branchId===view.branchId &&
    publicReceipt.resultingRevision===view.revision && publicReceipt.decision.status==='accepted' ? publicReceipt.decision.events : [];
  const visible=new Set(view.visibleObjects.map(object=>object.id));
  const anchors=scene.anchors.flatMap(a=>a.kind==='fact' && visible.has(a.objectId)?[{object:a.objectId,fact:a.factId}]:[]);
  const revisionKey=createHash('sha256').update(JSON.stringify([saveId,stand.branchId,stand.revision,stand.placeId,stand.sublocationId,stand.gameMinute])).digest('hex');
  const subjects=view.presentNpcs.map(n=>n.id);
  const trigger=view.revision===0?'opening':committed.some(e=>e.type==='combat.resolved'||e.type==='quest.completed')?'world-change':
    committed.some(e=>e.type==='move.arrived'||e.type==='move.bypassed')?'arrival':null;
  return {format:'valley-public-frame-v1' as const,revisionKey,stand,subjects,anchors,
    literature:{place:view.place,time:scene.time.clock,activity:view.activity??null,knownFacts:view.knownFacts.map(f=>f.id),
      events:committed.map(e=>({id:e.id,type:e.type})),knowledgeScope:'player-visible' as const},
    visual:{trigger, weather:scene.light.weather,clearance:scene.clearance, fallback:'native-scene' as const,dispatch:false as const}};
}

// Isolated adapter test. An image can decorate this frame only. Writing a turn
// is outside this interface. Never accept a result from an earlier revision.
export function acceptCompanionStudy(frame:NonNullable<ReturnType<typeof companionFrame>>, candidate:{
  revisionKey:string; subjects:readonly string[]; verified:boolean;
}|null) {
  return !!candidate && frame.visual.trigger!==null && candidate.verified && candidate.revisionKey===frame.revisionKey &&
    candidate.subjects.length===frame.subjects.length && new Set(candidate.subjects).size===candidate.subjects.length &&
    candidate.subjects.every(id=>frame.subjects.includes(id));
}

type Frame = NonNullable<ReturnType<typeof companionFrame>>;
type Study = { revisionKey: string; subjects: readonly string[]; verified: boolean; assetId: string };
type StudyProvider = (frame: Frame, signal: AbortSignal) => Promise<Study | null>;

/** One optional read-only consumer per companion window. Closing or changing
 * the window invalidates its pending work even if a provider ignores abort. */
export function createStudyWindow(provider?: StudyProvider, deadlineMs = 5000) {
  let pending: AbortController | null = null;
  let accepted: Study | null = null;

  function close() {
    pending?.abort();
    pending = null;
    accepted = null;
  }

  async function update(frame: Frame | null) {
    close();
    if (!provider || !frame?.visual.trigger) return;
    const job = new AbortController();
    pending = job;
    const timer = setTimeout(() => job.abort(), deadlineMs);
    const stopped = new Promise<null>(resolve => job.signal.addEventListener('abort', () => resolve(null), { once: true }));
    try {
      const study = await Promise.race([stopped, provider(frame, job.signal)]);
      if (pending === job && !job.signal.aborted && study && acceptCompanionStudy(frame, study)) {
        accepted = { ...study, subjects: [...study.subjects] };
      }
    } catch {
      // Keep the native scene for provider errors, including network cancellation.
    } finally {
      clearTimeout(timer);
      job.abort();
      if (pending === job) pending = null;
    }
  }

  return { update, close, assetFor: (frame: Frame) => acceptCompanionStudy(frame, accepted) ? accepted?.assetId ?? null : null };
}
