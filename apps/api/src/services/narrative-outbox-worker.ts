import type { TurnReceipt } from '@jiuxiao/contracts';
import type { NarrativeContext } from './narrative-scheduler.js';
import { ensureP1NarrativeHints } from './p1-narrative-hints.js';
import { playerReceipt } from './player-world-view.js';
import { NarrativePublicationRepository, type Publication } from './narrative-publication-repository.js';

export type DeterministicRenderer = (receipt: TurnReceipt, context: NarrativeContext, signal?: AbortSignal) => string | Promise<string>;
function isTransientDatabaseError(error: unknown) {
  if (typeof error !== 'object' || error === null || !('code' in error) || typeof error.code !== 'string') return false;
  return error.code.startsWith('08') || [
    '40001', '40P01', '57P01', '57P02', '57P03', 'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE',
  ].includes(error.code);
}
/** Internal worker only. No public retry endpoint, no model, no new action key or rule execution. */
export class NarrativeOutboxWorker {
  constructor(private readonly repository: NarrativePublicationRepository,
    private readonly renderers: ReadonlyMap<string, DeterministicRenderer>, private readonly executionMs = 120_000) {}
  async drain(limit=20) {
    const tasks=await this.repository.queued(limit);
    const outcomes:('published'|'pending'|'failed')[]=[];
    for(const task of tasks) {
      try {outcomes.push(await this.run(task.ownerId,task.saveId,task.requestKey)?'published':'pending');}
      catch {outcomes.push('failed');} // Safe status only: no body or private context in logs.
    }
    return outcomes;
  }
  async run(owner: string, save: string, key: string): Promise<Publication | null> {
    const prior = await this.repository.presentation(owner, save, key);
    if (!prior || prior.publication === 'legacy-body-unavailable') return null;
    if (prior.source) return prior.source;
    const lease = await this.repository.claim(owner, save, key);
    if (!lease) return (await this.repository.presentation(owner, save, key))?.source ?? null;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const abort=new AbortController();
    let retry = false;
    try {
      const render = this.renderers.get(lease.context.rendererVersion);
      if (!render) throw Error('NARRATIVE_RENDERER_VERSION_UNAVAILABLE');
      if (lease.context.hints.memorySnapshotVersion !== 1 || !Array.isArray(lease.context.hints.npcMemories))
        throw Error('NARRATIVE_MEMORY_SNAPSHOT_REQUIRED');
      const { memorySnapshotVersion: _version, memoryPolicyIdentity: _policy, ...context } = lease.context.hints;
      const receipt = playerReceipt(lease.context.receipt);
      retry = true;
      const rendered = await Promise.race([
        Promise.resolve().then(()=>render(structuredClone(receipt), structuredClone(context),abort.signal)),
        new Promise<never>((_,reject)=>{timer=setTimeout(()=>{abort.abort();reject(Error('NARRATIVE_EXECUTION_TIMEOUT'));},this.executionMs);}),
      ]);
      retry = false;
      return await this.repository.publish(lease, ensureP1NarrativeHints(rendered, receipt, context));
    } catch (error) {
      abort.abort();
      await this.repository.fail(lease, retry || isTransientDatabaseError(error));
      throw error;
    }
    finally { if(timer)clearTimeout(timer); }
  }
}
