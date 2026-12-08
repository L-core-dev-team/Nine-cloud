import {approvedLabel} from '../../services/approved-player-actions.js';
import {isOmegaProfile} from '../../services/omega-profile.js';
import {commitmentSupersessions} from '../../services/omega-observations.js';
import { advanceWatch } from './watch-rule.js';
import { AsyncLocalStorage } from 'node:async_hooks';
import { ActionIntentSchema, SaveEnvelopeSchema, type ActionIntent } from '@jiuxiao/contracts';
import type { NarrativePresentationPort } from './types.js';
import type { Pool } from 'pg';
import { createPostgresServerTurnRepository } from '../../services/postgres-server-turn.js';
import { ServerTurnService, type ServerTurnRepository, type ServerTurnResult, type ServerTurnRules } from '../../services/server-turn.js';
import type { NarrativeN3Repository } from './repository.js';

type N3Result = ServerTurnResult & { presentation?: NarrativePresentationPort | null };

function visibleAction(action:ActionIntent) {
  const label=(id:string|undefined)=>id ? approvedLabel(id)??'所选目标' : '所选目标';
  switch(action.kind) {
    case 'observe': return (action.payload.method==='study'?'细察':'观察')+label(action.payload.targetId);
    case 'cultivate': return '修炼'+label(action.payload.techniqueId)+'，共'+action.payload.minutes+'刻';
    case 'acquire_item': return '取得'+label(action.payload.itemId)+'，数量'+action.payload.quantity;
    case 'use_item': return '使用'+label(action.payload.itemId)+(action.payload.targetId?'，目标为'+label(action.payload.targetId):'');
    case 'move': return '前往'+label(action.payload.destinationId);
    case 'combat': return '迎战'+label(action.payload.targetId);
    case 'quest': return '办理'+label(action.payload.questId);
    default: return undefined;
  }
}

/** The signed rule service and transaction stay intact. The existing transaction guard
 * installs an outbox record before the receipt INSERT, using a deferred foreign key. */
export function createN3TurnHost(pool: Pool, rules: ServerTurnRules, narrative: NarrativeN3Repository, companions: readonly NarrativeN3Repository[] = [],feedbackOnly=false): { repository: ServerTurnRepository; service: ServerTurnService } {
  const scope = new AsyncLocalStorage<{ requested: boolean; playerExpression?: string; structuredAction?: string }>();
  const postgres = createPostgresServerTurnRepository(pool, true, undefined, async (client, commit) => {
    const settings = scope.getStore();
    if (!settings) throw Error('N3_TURN_SCOPE_REQUIRED');
    const row = (await client.query('SELECT revision,snapshot FROM public.game_saves WHERE id=$1 AND owner_id=$2',
      [commit.save.saveId, commit.ownerId])).rows[0];
    if (row?.revision !== commit.expectedRevision) throw Error('N3_SNAPSHOT_MISMATCH');
    const before = SaveEnvelopeSchema.parse({ ...commit.save, revision: row.revision, state: row.snapshot });
    const input = { before, after: commit.save, receipt: commit.receipt, ...settings };
    const observation = narrative.hardened ? await advanceWatch(client, input) : null;
    for (const lane of [narrative, ...companions]) await lane.seed(client, commit, { ...input, ...(observation ? { watch: observation } : {}) });
  });

  const repository:ServerTurnRepository=isOmegaProfile(rules) ? {
    ...postgres,
    commitAcceptedTurn(commit) {
      const authorizedSupersessions=commitmentSupersessions(commit.save.saveId,commit.events);
      return postgres.commitAcceptedTurn({...commit,authorizedSupersessions});
    },
  } : postgres;

  class N3TurnService extends ServerTurnService {
    override async execute(owner: string, raw: unknown, requestNarrative = false, cancellation?: AbortSignal): Promise<N3Result> {
      const intent = ActionIntentSchema.safeParse(raw);
      const action = intent.success ? intent.data : undefined;
      const words = action?.kind === 'free_text' ? action.payload.text : action?.kind === 'talk' ? action.payload.utterance : undefined;
      const structuredAction=action && visibleAction(action);
      const result = await scope.run({ requested: requestNarrative && !feedbackOnly, ...(structuredAction ? {structuredAction} : {}), ...(words && words.length <= 400 ? { playerExpression: words } : {}) }, () => super.execute(owner, raw, false, cancellation));
      if (result.status !== 'accepted') return result;
      try {
        const view = await narrative.read(owner, result.receipt.saveId, result.receipt.idempotencyKey);
        return { ...result, presentation: view };
      } catch {
        // A transient presentation read must never hide an already committed receipt.
        return { ...result, presentation: null };
      }
    }
  }
  return { repository, service: new N3TurnService(repository, rules) };
}
