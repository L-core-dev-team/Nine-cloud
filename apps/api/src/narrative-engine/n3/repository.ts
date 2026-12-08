import { TurnReceiptSchema } from '@jiuxiao/contracts';
import { AuthorityScopeV2Schema,FrozenSourceManifestSchema,canonicalOmegaValue,PresentationEnvelopeV2Schema } from '../../../../../packages/contracts/dist/narrative-omega.js';
import {rowToEnvelope} from '../../services/postgres-cloud-save-repository.js';
import {computeCanonRuntimeArtifactHash} from '../../services/authoritative-game.js';
import {playerReceipt,playerSave} from '../../services/omega-player-view.js';
import {approvedLabel,approvedPlayerActions} from '../../services/approved-player-actions.js';
import {ferryContent,omegaRuleVersion} from '../../../../../packages/contracts/dist/narrative-dynamics.js';
import {isOmegaProfile} from '../../services/omega-profile.js';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { NarrativeArtifact, NarrativeDeliveryState, NarrativePresentationPort, NarrativeTurnBinding } from './types.js';
import type { AcceptedTurnCommitInput } from '../../services/npc-memory-turn-transaction.js';
import { bindTurn, compileScene, emptyHistory, episodesFrom, type SceneHistory, type TurnInput } from './brief.js';
import { DraftError, encodeFixture, type WireEncoder, finalizeArtifact, makeAuthorRequest, parseDraft, renderDraft, type AuthorRequest, type DraftProtocol, type ProviderEvidence } from './draft.js';
import { firstUnreadParagraph } from './context.js';
import { hashData, hashText } from './settlement.js';
import { policyVersion, visibilityVersion, type Episode, type KnowledgeMode, type NarrativePolicy, type SceneBrief } from './types.js';

export function narrativeSpace(name: string) {
  if (name !== 'narrative_n3_private' && !/^n3h_dev_[a-f0-9]{20}$/.test(name)) throw Error('INVALID_NARRATIVE_NAMESPACE');
  return name;
}
export type JobTarget = { save: string; turn: string };

function publicFerryKnowledge(type:string,witness:unknown,utterance:unknown,actor:unknown,outcome:unknown,holder:string,policy:string) {
  if (witness!==true || holder!==ferryContent.ferryman ||
      !['omega-own-speech-v1','omega-witnessed-commitment-v1'].includes(policy)) return;
  const shared={mode:'knows' as const,visibility:'shared' as const};
  if (type==='omega.ferry.speech' && typeof utterance==='string' &&
      Object.values(ferryContent.speech).some(line=>line===utterance))
    return {...shared,usageFrame:'said' as const,summary:utterance};
  if (type==='omega.ferry.allocation' && actor===holder && (outcome==='awarded' || outcome==='relinquished'))
    return {...shared,usageFrame:'observed' as const,summary:outcome==='awarded'?'岑九领到备用缆绳。':'岑九未能领到备用缆绳。'};
}
function observedMode(memoryClass: string, channel: string): KnowledgeMode {
  if (memoryClass === 'subjective-belief') return 'believes';
  if (memoryClass === 'unclassified') return 'unknown';
  return channel === 'witnessed' ? 'knows' : 'unknown';
}
type Job = {
  save_id: string; request_key: string; branch_id: string; revision: number; epoch: number; policy: string;
  state: NarrativeDeliveryState; brief: SceneBrief | null; binding: NarrativeTurnBinding; feedback: string[];
  visual: SceneBrief['visual'] | null; artifact: NarrativeArtifact | null; attempt: string | null;
  request: AuthorRequest | null; request_sha: string | null; brief_sha: string | null; evidence: ProviderEvidence | null; response_sha: string | null;
};
type Work = Job & { attempt: string; brief: SceneBrief };
const key = (job: Job) => [job.save_id, job.request_key, job.attempt] as const;

export class NarrativeN3Repository {
  private readonly version: string;
  private readonly space: string;
  constructor(private readonly pool: Pool, private readonly policy: NarrativePolicy, private readonly protocol: DraftProtocol,
    private readonly leaseMs = 30_000, namespace = 'narrative_n3_private',private readonly allowExpression=true) {
    this.space = narrativeSpace(namespace);
    this.version = policyVersion(policy, protocol);
  }

  private async transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await run(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
  }

  async seed(client: PoolClient, commit: AcceptedTurnCommitInput, input: TurnInput): Promise<void> {
    const { save } = commit;
    await client.query('INSERT INTO n3h_dev_rules.save_lanes(save_id,namespace) VALUES($1,$2) ON CONFLICT DO NOTHING', [save.saveId,this.space]);
    await client.query(`INSERT INTO ${this.space}.epochs(save_id,epoch)
      VALUES($1,coalesce((SELECT epoch FROM n3h_dev_rules.revoked_saves WHERE save_id=$1),0)) ON CONFLICT DO NOTHING`,[save.saveId]);
    const epoch: number = (await client.query(`SELECT epoch FROM ${this.space}.epochs WHERE save_id=$1`, [save.saveId])).rows[0].epoch;
    const binding = bindTurn(input, epoch, this.policy, this.protocol);
    if (this.protocol==='plain-text-v2') {
      const owned=await client.query(`INSERT INTO n3h_dev_rules.omega_writer(save_id,request_key,epoch,namespace,policy,receipt_digest)
        VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`,[save.saveId,binding.turnId,epoch,this.space,this.version,binding.receiptId]);
      if (!owned.rowCount) throw Error('OMEGA_WRITER_ALREADY_BOUND');
    }
    let brief: SceneBrief | null = null;
    let failure = '';
    const history = await this.history(client, binding, save.state.locationId,
      save.state.locationId === 'loc_luhuadu' ? ['npc_cenjiu'] : []);
    try {
      const liveGrants = this.protocol==='plain-text-v2' ? commit.authorizedObservations.flatMap(row=>{
        const event=commit.events.find(e=>e.id===row.eventId);
        const frame=event && publicFerryKnowledge(event.type,event.payload.playerWitness,event.payload.utterance,
          event.payload.actor,event.payload.outcome,row.npcId,row.authorizationPolicyVersion);
        return frame ? [{factId:row.grantId,holderId:row.npcId,sourceRef:row.eventId,knownAtRevision:row.eventRevision,
          validFrom:row.observedAtMinute,validUntil:null,...frame}] : [];
      }) : commit.authorizedObservations.map(row => ({
        factId: row.grantId, holderId: row.npcId, sourceRef: row.eventId, knownAtRevision: row.eventRevision,
        validFrom: row.observedAtMinute, validUntil: null, mode: observedMode(row.memoryClass, row.channel),
        visibility: 'holder' as const, summary: '',
      }));
      const superseded = new Set(commit.authorizedSupersessions?.filter(row=>this.protocol!=='plain-text-v2' ||
        commit.events.some(e=>e.id===row.supersededByEventId && e.payload.playerWitness===true)).map(row => row.observationGrantId));
      const knowledge = [...history.knowledge,...liveGrants].flatMap(view=>!superseded.has(view.factId) ? [view] :
        this.protocol==='plain-text-v2' ? [{...view,supersededAtRevision:binding.afterRevision}] : []);
      brief = compileScene(input, { ...history, knowledge }, this.policy, epoch, this.protocol);
      if (!this.allowExpression) delete brief.voiceAnchors;
      if (this.protocol === 'plain-text-v2' && brief.disposition === 'generate' && binding.beforeRevision>0) {
        const expression = await this.adjacentExpression(client,brief);
        if (expression) brief.expression = expression;
      }
    }
    catch { failure = 'AUTHORITY_PROJECTION_UNAVAILABLE'; }

    const state = !brief || brief.disposition === 'withhold' ? 'WITHHELD'
      : brief.disposition === 'none' ? 'NO_NARRATIVE_REQUIRED' : 'QUEUED';
    const artifact = brief && state !== 'QUEUED' ? finalizeArtifact(brief, { deliveryKind: state === 'WITHHELD' ? 'WITHHELD' : 'NO_NARRATIVE_REQUIRED' }) : null;
    await client.query(`INSERT INTO ${this.space}.jobs(save_id,request_key,branch_id,revision,epoch,policy,state,brief,binding,feedback,visual,artifact,brief_sha)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`, [binding.saveId, binding.turnId, binding.branchId, binding.afterRevision,
      epoch, this.version, state, brief, binding, JSON.stringify(brief?.feedback ?? ['行动已结算，请查看可信回执。']),
      brief?.visual ?? null, artifact ?? (failure ? {
        binding, draftHash: null, renderedHash: null, receiptTraceRef: binding.receiptId, renderEvidence: [],
        essentialOutcomeCoverage: [], deliveryKind: 'WITHHELD', diagnostics: [{ code: failure, severity: 'hard' }], source: 'authoritative-feedback',
      } satisfies NarrativeArtifact : null), brief ? hashData(brief) : null]);
    if (!brief || brief.disposition === 'withhold') return;
    for (const item of episodesFrom(brief)) await this.insertEpisode(client, binding, item);
    for (const row of brief.obligations) {
      if (this.protocol === 'plain-text-v2' && !history.obligations.some(prior=>prior.id===row.id && hashData(prior)===hashData(row))) {
        await client.query(`INSERT INTO ${this.space}.obligation_versions(save_id,branch_id,epoch,id,revision,request_key,data)
          VALUES($1,$2,$3,$4,$5,$6,$7)`,[binding.saveId,binding.branchId,epoch,row.id,binding.afterRevision,binding.turnId,row]);
      }
      await client.query(`INSERT INTO ${this.space}.obligations(save_id,branch_id,epoch,id,data) VALUES($1,$2,$3,$4,$5)
        ON CONFLICT(save_id,branch_id,epoch,id) DO UPDATE SET data=excluded.data`, [binding.saveId, binding.branchId, epoch, row.id, row]);
    }
  }

  private async history(client: PoolClient, binding: NarrativeTurnBinding, place: string, actors: string[]): Promise<SceneHistory> {
    const base = [binding.saveId, binding.branchId, binding.deletionEpoch, binding.afterRevision];
    const filter = 'save_id=$1 AND branch_id=$2 AND epoch=$3 AND revision<$4';
    const episodes = (await client.query<{ data: Episode }>(`
      (SELECT data FROM ${this.space}.episodes WHERE ${filter} AND kind='K1' ORDER BY revision DESC,source_ref LIMIT 24)
      UNION
      (SELECT data FROM ${this.space}.episodes WHERE ${filter} AND kind='K3' ORDER BY revision DESC,source_ref LIMIT 12)
      UNION
      (SELECT data FROM ${this.space}.episodes WHERE ${filter} AND (place_id=$5 OR actors && $6::text[]) ORDER BY revision DESC,source_ref LIMIT 24)
      `, [...base, place, actors])).rows.map(row => row.data);
    const obligations = this.protocol === 'plain-text-v2' ? (await client.query(
      `SELECT DISTINCT ON(id) data FROM ${this.space}.obligation_versions
       WHERE save_id=$1 AND branch_id=$2 AND epoch=$3 AND revision<$4 ORDER BY id,revision DESC`,base)).rows.map(row=>row.data)
      : (await client.query(`
      SELECT data FROM ${this.space}.obligations WHERE save_id=$1 AND branch_id=$2 AND epoch=$3 ORDER BY id`, base.slice(0, 3))).rows.map(row => row.data);
    if (this.protocol==='plain-text-v2') {
      const knowledge=await this.ferryKnowledge(client,binding.saveId,binding.branchId,binding.deletionEpoch,
        binding.beforeRevision,actors,binding.rulesVersion);
      return {episodes,obligations,knowledge};
    }
    const knowledge = actors.length ? (await client.query(`SELECT o.grant_id,o.npc_id,o.event_id,o.event_revision,o.observed_at_minute,o.channel,o.memory_class
      FROM public.npc_authorized_observation_outbox o WHERE o.save_id=$1 AND o.branch_id=$2
      AND o.npc_id=ANY($4::text[]) AND o.event_revision <= $3
      AND NOT EXISTS (SELECT 1 FROM public.npc_memory_observation_supersessions x WHERE x.save_id=o.save_id
        AND x.branch_id=o.branch_id AND x.npc_id=o.npc_id AND x.observation_grant_id=o.grant_id AND x.superseded_at_revision <= $3)
      ORDER BY o.event_revision DESC,o.grant_id LIMIT 24`,
    [binding.saveId, binding.branchId, binding.afterRevision, actors])).rows.map(row => ({
      factId: row.grant_id, holderId: row.npc_id, sourceRef: row.event_id, knownAtRevision: row.event_revision,
      validFrom: row.observed_at_minute, validUntil: null, mode: observedMode(row.memory_class, row.channel), visibility: 'holder' as const, summary: '',
    })) : emptyHistory.knowledge;
    return { episodes, obligations, knowledge };
  }

  private async ferryKnowledge(client:PoolClient,save:string,branch:string,epoch:number,throughRevision:number,
    actors:string[],ruleVersion:string) {
      if (ruleVersion!==omegaRuleVersion || throughRevision===0) return [];
      const rows=actors.length ? (await client.query(`SELECT o.grant_id,o.npc_id,o.event_id,o.event_revision,o.observed_at_minute,
        x.visible_revision,o.authorization_policy_version,e.event_type,e.payload->>'utterance' AS utterance,e.payload->>'actor' AS actor,e.payload->>'outcome' AS outcome
        FROM public.npc_authorized_observation_outbox o JOIN public.turn_events e ON e.id=o.event_id AND e.save_id=o.save_id
        JOIN ${this.space}.jobs j ON j.request_key=e.idempotency_key AND j.save_id=e.save_id AND j.epoch=$3 AND j.policy=$6
        LEFT JOIN LATERAL (SELECT min(x.superseded_at_revision) AS visible_revision
          FROM public.npc_memory_observation_supersessions x JOIN public.turn_events change
          ON change.id=x.superseded_by_event_id AND change.save_id=x.save_id AND change.branch_id=x.branch_id
          WHERE x.save_id=o.save_id AND x.branch_id=o.branch_id AND x.npc_id=o.npc_id AND x.observation_grant_id=o.grant_id
          AND x.superseded_at_revision<=$4 AND change.payload->'playerWitness'='true'::jsonb) x ON TRUE
        WHERE o.save_id=$1 AND o.branch_id=$2 AND e.branch_id=o.branch_id AND o.event_revision<=$4 AND o.npc_id=ANY($5::text[])
          AND o.authorization_policy_version IN ('omega-own-speech-v1','omega-witnessed-commitment-v1')
          AND e.rule_version=$7 AND e.source='RULES' AND e.payload->'playerWitness'='true'::jsonb
        ORDER BY o.event_revision DESC,o.grant_id LIMIT 24`,[save,branch,epoch,throughRevision,actors,this.version,ruleVersion])).rows : [];
      return rows.flatMap(row=>{
        const frame=publicFerryKnowledge(row.event_type,true,row.utterance,row.actor,row.outcome,row.npc_id,row.authorization_policy_version);
        return frame ? [{...frame,factId:row.grant_id,holderId:row.npc_id,sourceRef:row.event_id,
          knownAtRevision:row.event_revision,validFrom:row.observed_at_minute,validUntil:null,...(row.visible_revision==null?{}:{supersededAtRevision:Number(row.visible_revision)})}] : [];
      });
  }

  private async adjacentExpression(client:PoolClient, current:SceneBrief): Promise<SceneBrief['expression']> {
    const b = current.binding;
    if (!this.allowExpression || b.branchId !== 'root' || !current.factBundles) return;
    const previous = (await client.query<Job & {manifest:unknown;body:Buffer;read_codepoints:number;event_ids:string[]}>(`SELECT j.*,m.manifest,p.body,coalesce(pos.codepoints,0) AS read_codepoints,
      ARRAY(SELECT e.id::text FROM public.turn_events e WHERE e.save_id=j.save_id AND e.branch_id=j.branch_id
        AND e.idempotency_key=j.request_key AND e.after_revision=j.revision AND e.source='RULES'
        AND (e.event_type NOT LIKE 'omega.%' OR e.payload->'playerWitness'='true'::jsonb)) AS event_ids
      FROM ${this.space}.jobs j JOIN ${this.space}.wire_manifests m ON m.attempt=j.attempt AND m.save_id=j.save_id AND m.request_key=j.request_key
      JOIN ${this.space}.omega_publications p ON p.save_id=j.save_id AND p.request_key=j.request_key AND p.epoch=j.epoch
        AND p.content_hash=j.artifact->>'renderedHash' AND p.receipt_digest=j.binding->>'receiptId'
      LEFT JOIN ${this.space}.read_positions pos ON pos.save_id=j.save_id AND pos.request_key=j.request_key AND pos.publication_hash=p.content_hash
      WHERE j.save_id=$1 AND j.branch_id=$2 AND j.epoch=$3 AND j.revision=$4 AND j.policy=$5 AND j.state='PUBLISHED'
      AND NOT EXISTS(SELECT 1 FROM ${this.space}.expression_quarantine q WHERE q.save_id=j.save_id AND q.request_key=j.request_key
        AND q.publication_hash=j.artifact->>'renderedHash')`,[b.saveId,b.branchId,b.deletionEpoch,b.beforeRevision,this.version])).rows[0];
    const prior = previous?.brief;
    const artifact = previous?.artifact;
    if (!previous || !prior?.factBundles || !artifact?.renderedProse || !artifact.renderedHash ||
        hashData(prior)!==previous.brief_sha || hashText(artifact.renderedProse)!==artifact.renderedHash ||
        prior.binding.rulesVersion!==b.rulesVersion || prior.binding.canonVersion!==b.canonVersion ||
        prior.binding.visibilityVersion!==b.visibilityVersion || prior.setting.placeId!==current.setting.placeId ||
        hashData([...prior.visibleActorIds].sort())!==hashData([...current.visibleActorIds].sort())) return;
    const manifest=FrozenSourceManifestSchema.safeParse(previous.manifest);
    if (!manifest.success || manifest.data.scope.saveId!==b.saveId || manifest.data.scope.branchId!==b.branchId ||
        manifest.data.scope.deletionEpoch!==b.deletionEpoch || manifest.data.scope.ruleVersion!==b.rulesVersion ||
        manifest.data.scope.canonArtifactHash!==b.canonVersion || manifest.data.scope.visibilityPolicyVersion!==b.visibilityVersion ||
        manifest.data.receiptDigest!==prior.binding.receiptId || !previous.body.equals(Buffer.from(artifact.renderedProse))) return;
    const content=new Set(current.factBundles.flatMap(f=>f.source.filter(s=>s.kind==='content').map(canonicalOmegaValue)));
    const original=new Set(prior.factBundles.flatMap(f=>f.source.map(canonicalOmegaValue)));
    if (original.size!==manifest.data.sources.length || manifest.data.sources.some(ref=>!original.has(canonicalOmegaValue(ref)) ||
        (ref.kind==='event' ? ref.receiptDigest!==prior.binding.receiptId || ref.afterRevision!==prior.binding.afterRevision ||
          !previous.event_ids.includes(ref.eventId) : ref.kind!=='content' || !content.has(canonicalOmegaValue(ref))))) return;
    const selection=manifest.data.selection;
    if ((!selection && prior.continuity.length) || selection?.optional.some(row=>row.decision==='selected' &&
        (row.kind==='K3' || row.kind==='expression' || row.kind==='edited' ||
          (row.kind==='K1' && !current.continuity.some(ep=>ep.kind==='K1' && ep.sourceRef===row.sourceRef))))) return;
    // A passage involving a former personal grant or obligation needs re-authorization outside this narrow profile.
    if (prior.knowledge.some(view=>view.visibility==='shared' && view.summary) || prior.obligations.length || prior.expression ||
        prior.factBundles.some(row=>row.source.some(ref=>ref.kind!=='event' && ref.kind!=='content'))) return;
    const text = firstUnreadParagraph(artifact.renderedProse,previous.read_codepoints);
    if (text) return {text,publicationHash:artifact.renderedHash,turnId:prior.binding.turnId,revision:prior.binding.afterRevision,sourceChecked:true};
  }

  async quarantineExpression(owner:string, save:string, turn:string, hash:string) {
    return this.transaction(async client=>{
      if (!await this.lockOwner(client,owner)) return false;
      if (!(await client.query('SELECT 1 FROM public.game_saves WHERE id=$1 AND owner_id=$2 FOR UPDATE',[save,owner])).rowCount) return false;
      const source=(await this.selectVisible(client,owner,save,'AND j.request_key=$3',[turn],1))[0];
      if (!source || source.state!=='PUBLISHED' || source.artifact?.renderedHash!==hash) return false;
      await client.query(`INSERT INTO ${this.space}.expression_quarantine VALUES($1,$2,$3) ON CONFLICT DO NOTHING`,[save,turn,hash]);
      await client.query(`UPDATE ${this.space}.jobs SET state='WITHHELD' WHERE save_id=$1
        AND state IN ('QUEUED','DISPATCH_RESERVED') AND brief->'expression'->>'publicationHash'=$2
        AND brief->'expression'->>'turnId'=$3`,[save,hash,turn]);
      return true;
    });
  }

  async markRead(owner:string,save:string,turn:string,hash:string,codepoints:number,publication?:{epoch:number;id:string}) {
    if (!Number.isSafeInteger(codepoints) || codepoints<0) return false;
    return this.transaction(async client=>{
      if (!await this.lockOwner(client,owner)) return false;
      const row=(await this.selectVisible(client,owner,save,'AND j.request_key=$3',[turn],1))[0];
      const body=row?.artifact?.renderedProse;
      if (!body || row.state!=='PUBLISHED' || row.artifact?.renderedHash!==hash || codepoints>Array.from(body).length) return false;
      if (publication) {
        if (row.epoch!==publication.epoch) return false;
        const identity=await client.query(`SELECT 1 FROM ${this.space}.omega_publications
          WHERE save_id=$1 AND request_key=$2 AND epoch=$3 AND publication_id=$4 AND content_hash=$5`,
        [save,turn,row.epoch,publication.id,hash]);
        if (!identity.rowCount) return false;
      }
      await client.query(`INSERT INTO ${this.space}.read_positions AS pos VALUES($1,$2,$3,$4)
        ON CONFLICT(save_id,request_key,publication_hash) DO UPDATE SET codepoints=greatest(pos.codepoints,excluded.codepoints)`,[save,turn,hash,codepoints]);
      return true;
    });
  }

  private async insertEpisode(client: PoolClient, binding: NarrativeTurnBinding, row: Episode): Promise<void> {
    await client.query(`INSERT INTO ${this.space}.episodes(save_id,request_key,branch_id,epoch,revision,kind,source_ref,place_id,actors,data)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING`,
    [binding.saveId,binding.turnId,binding.branchId,binding.deletionEpoch,row.revision,row.kind,row.sourceRef,row.placeId,row.actorIds,row]);
    if (this.protocol === 'plain-text-v2' && row.kind === 'K1') return;
    await client.query(`DELETE FROM ${this.space}.episodes e WHERE (e.save_id,e.branch_id,e.epoch,e.kind,e.source_ref) IN (
      SELECT save_id,branch_id,epoch,kind,source_ref FROM ${this.space}.episodes
      WHERE save_id=$1 AND branch_id=$2 AND epoch=$3 AND kind=$4 ORDER BY revision DESC,source_ref OFFSET $5
    )`, [binding.saveId,binding.branchId,binding.deletionEpoch,row.kind,row.kind === 'K1' ? 256 : 64]);
  }

  async read(owner: string, save: string, turn: string): Promise<NarrativePresentationPort | null> {
    return this.transaction(async client => {
      if (!await this.lockOwner(client, owner)) return null;
      const selected = await this.selectVisible(client, owner, save, 'AND j.request_key=$3', [turn], 1);
      const row = selected[0];
      if (!row) return null;
      return this.presentation(row);
    });
  }

  async archive(owner: string, save: string, before: number): Promise<NarrativePresentationPort[] | null> {
    return this.transaction(async client => {
      if (!await this.lockOwner(client, owner)) return null;
      const exists = (await client.query('SELECT id FROM public.game_saves WHERE id=$1 AND owner_id=$2 FOR SHARE', [save,owner])).rowCount;
      if (!exists) return null;
      const rows = await this.selectVisible(client, owner, save, 'AND j.revision<$3::bigint', [before], 20);
      return rows.map(row => this.presentation(row));
    });
  }

  async visibleObligationsAt(owner:string,saveId:string,branchId:string,epoch:number,revision:number) {
    return (await this.visibleMemoryAt(owner,saveId,branchId,epoch,revision))?.items??null;
  }

  async visibleMemoryAt(owner:string,saveId:string,branchId:string,epoch:number,revision:number) {
    if (this.protocol!=='plain-text-v2' || branchId!=='root' || !Number.isSafeInteger(revision) ||
        revision<0 || !Number.isSafeInteger(epoch) || epoch<0) return null;
    return this.transaction(async client=>{
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      const save=await client.query(`SELECT s.rule_version,s.canon_version,s.canon_artifact_hash FROM public.game_saves s
        JOIN public.auth_accounts a ON a.id=s.owner_id AND a.closed_at IS NULL
        JOIN ${this.space}.epochs p ON p.save_id=s.id AND p.epoch=$4
        WHERE s.owner_id=$1 AND s.id=$2 AND s.branch_id=$3 AND s.revision>=$5
        AND NOT EXISTS (SELECT 1 FROM public.cloud_archive_trash t WHERE t.save_id=s.id)`,[owner,saveId,branchId,epoch,revision]);
      const scope=save.rows[0];
      if (!scope || !isOmegaProfile({ruleVersion:scope.rule_version,canonVersion:scope.canon_version}) ||
          scope.canon_artifact_hash!==await computeCanonRuntimeArtifactHash()) return null;
      const rows=await client.query<{data:SceneBrief['obligations'][number]}>(`SELECT DISTINCT ON(v.id) v.data
        FROM ${this.space}.obligation_versions v JOIN ${this.space}.jobs j ON j.save_id=v.save_id AND j.request_key=v.request_key
        AND j.epoch=v.epoch AND j.policy=$5 AND j.binding->>'visibilityVersion'=$6
        WHERE v.save_id=$1 AND v.branch_id=$2 AND v.epoch=$3 AND v.revision<=$4 ORDER BY v.id,v.revision DESC`,
      [saveId,branchId,epoch,revision,this.version,visibilityVersion]);
      const views=await this.ferryKnowledge(client,saveId,branchId,epoch,revision,[ferryContent.ferryman],scope.rule_version);
      return {items:rows.rows.map(row=>row.data),knowledge:views.map(({factId:_,...publicView})=>publicView)};
    });
  }

  async publicExperience(owner:string,saveId:string,throughRevision?:number) {
    if (this.protocol!=='plain-text-v2') return null;
    const canonArtifactHash=await computeCanonRuntimeArtifactHash();
    return this.transaction(async client=>{
      await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
      const result=await client.query(`SELECT s.*,coalesce(e.epoch,0) AS epoch FROM public.game_saves s
        JOIN public.auth_accounts a ON a.id=s.owner_id AND a.closed_at IS NULL
        LEFT JOIN ${this.space}.epochs e ON e.save_id=s.id
        WHERE s.id=$1 AND s.owner_id=$2 AND NOT EXISTS(SELECT 1 FROM public.cloud_archive_trash t WHERE t.save_id=s.id)`,[saveId,owner]);
      if (!result.rowCount) return null;
      const save=rowToEnvelope(result.rows[0]);
      if (save.schemaVersion!==3 || !isOmegaProfile(save) || save.canonArtifactHash!==canonArtifactHash) return null;
      const identity={saveId,branchId:save.branchId,ruleVersion:save.ruleVersion,canonVersion:save.canonVersion,canonArtifactHash};
      const scope={...identity,deletionEpoch:result.rows[0].epoch,visibilityPolicyVersion:visibilityVersion};
      const page=await client.query(`SELECT j.request_key,j.binding,j.revision,j.state,j.feedback,j.presentation_revision,
         r.result,p.publication_id,p.protocol,p.content_hash,p.body,(pos.codepoints IS NOT NULL) AS exposed,coalesce(pos.codepoints,0) AS read_codepoints,(q.request_key IS NOT NULL) AS quarantined
        FROM ${this.space}.jobs j JOIN public.turn_requests r ON r.save_id=j.save_id AND r.idempotency_key=j.request_key
        LEFT JOIN ${this.space}.omega_publications p ON p.save_id=j.save_id AND p.request_key=j.request_key AND p.epoch=j.epoch
        LEFT JOIN ${this.space}.expression_quarantine q ON q.save_id=p.save_id AND q.request_key=p.request_key AND q.publication_hash=p.content_hash
        LEFT JOIN ${this.space}.read_positions pos ON pos.save_id=j.save_id AND pos.request_key=j.request_key AND pos.publication_hash=p.content_hash
        WHERE j.save_id=$1 AND j.branch_id=$2 AND j.epoch=$3 AND j.policy=$4 AND j.revision<=$5
        ORDER BY j.revision DESC LIMIT 21`,[saveId,save.branchId,scope.deletionEpoch,this.version,Math.min(save.revision,throughRevision??save.revision)]);
      const items=page.rows.slice(0,20).map(row=>{
        const receipt=TurnReceiptSchema.parse(row.result);
        if (row.binding.receiptId!==hashData(receipt) || row.binding.canonVersion!==canonArtifactHash ||
            row.binding.rulesVersion!==identity.ruleVersion || row.binding.visibilityVersion!==scope.visibilityPolicyVersion)
          throw Error('PUBLIC_RECEIPT_BINDING');
        const body: string|null=row.body?.toString('utf8')??null;
        if (row.state==='PUBLISHED' && (body===null || hashText(body)!==row.content_hash)) throw Error('PUBLIC_BODY_BINDING');
        const published=row.state==='PUBLISHED';
        const status=published?'published':row.state==='NO_NARRATIVE_REQUIRED'?'not_requested':
          ['QUEUED','IN_FLIGHT','DISPATCH_RESERVED','RAW_RECEIVED','RENDER_VALIDATED'].includes(row.state)?'pending':
          row.state==='WITHHELD'?'withheld':'failed';
        const presentation=PresentationEnvelopeV2Schema.parse({scope,turnId:row.request_key,worldRevision:row.revision,
          presentationRevision:Number(row.presentation_revision),policyVersion:this.version,receiptDigest:row.binding.receiptId,
          taskId:status==='not_requested'?null:row.request_key,generationMode:status==='not_requested'?'none':'fixture',
          status,publication:published?{publicationId:row.publication_id,contentHash:row.content_hash,bodyProtocol:row.protocol}:null});
        return {receipt:playerReceipt(receipt),text:body,source:published?'deterministic':null,presentation,feedback:row.feedback,expressionQuarantined:row.quarantined,exposed:row.exposed,readCodepoints:Number(row.read_codepoints)};
      });
      const revision=save.revision;
      const place={id:save.state.locationId,label:approvedLabel(save.state.locationId)??'当前地点'};
      return {schemaVersion:1,identity,revision,scope,game:{save:playerSave(save)},
        view:{schemaVersion:1,...identity,revision,place,sceneSpec:null},actions:approvedPlayerActions(save),
        visual:{placeId:place.id,worldRevision:revision,
          witnesses:items.filter(row=>row.presentation.worldRevision===revision && row.receipt?.decision.status==='accepted')
            .flatMap(row=>row.receipt?.decision.status==='accepted'?row.receipt.decision.events
              .filter(e=>e.type==='omega.ferry.speech').map(e=>({eventId:e.id,turnId:row.presentation.turnId,
                receiptDigest:row.presentation.receiptDigest,kind:'ferry-speaker',actorId:'npc_cenjiu'})):[])},
        story:{items,nextBefore:page.rows.length>20 ? items[19]!.presentation.worldRevision-1 : null}};
    });
  }

  private async lockOwner(client: PoolClient, owner: string) {
    return (await client.query('SELECT id FROM public.auth_accounts WHERE id=$1 AND closed_at IS NULL FOR SHARE', [owner])).rowCount === 1;
  }

  private async selectVisible(client: PoolClient, owner: string, save: string, filter: string, params: unknown[], limit: number) {
    const { rows } = await client.query<Job & { current_revision: number }>(`SELECT j.*,s.revision AS current_revision FROM ${this.space}.jobs j
      JOIN public.game_saves s ON s.id=j.save_id
      JOIN ${this.space}.epochs p ON p.save_id=s.id AND p.epoch=j.epoch
      WHERE s.owner_id=$1 AND s.id=$2 AND j.branch_id=coalesce(s.branch_id,'root') AND s.revision>=j.revision
        AND s.rule_version=j.binding->>'rulesVersion'
        AND coalesce(s.canon_artifact_hash,s.canon_version)=j.binding->>'canonVersion'
        AND j.binding->>'visibilityVersion'=$4 ${filter}
      ORDER BY j.revision DESC LIMIT $5 FOR SHARE OF s,p`, [owner, save, ...params, visibilityVersion, limit]);
    return rows;
  }

  private presentation(job: Job & { current_revision: number }): NarrativePresentationPort {
    const isCurrent = job.current_revision === job.revision;
    const scope = job.visual?.scope;
    return { schemaVersion: 1, ...(scope ? { scope } : {}), binding: job.binding, isCurrent, state: job.state,
      factualFeedback: job.feedback, artifact: job.artifact, visual: isCurrent ? job.visual : null };
  }

  /** Revokes all prior private N3 data and invalidates already leased work. Rules and receipts remain authoritative. */
  async invalidate(owner: string, save: string) {
    return this.transaction(async client => {
      if (!await this.lockOwner(client, owner)) return false;
      if (!(await client.query('SELECT 1 FROM public.game_saves WHERE id=$1 AND owner_id=$2 FOR UPDATE', [save, owner])).rowCount) return false;
      const epoch = (await client.query(`INSERT INTO n3h_dev_rules.revoked_saves(save_id,epoch)
        VALUES($1,coalesce((SELECT epoch FROM ${this.space}.epochs WHERE save_id=$1),0)+1)
        ON CONFLICT(save_id) DO UPDATE SET epoch=n3h_dev_rules.revoked_saves.epoch+1 RETURNING epoch`,[save])).rows[0].epoch;
      const lanes = await client.query('SELECT namespace FROM n3h_dev_rules.save_lanes WHERE save_id=$1 ORDER BY namespace',[save]);
      for (const scope of [...new Set([this.space,...lanes.rows.map(row=>narrativeSpace(row.namespace))])].sort()) {
        await client.query(`INSERT INTO ${scope}.epochs(save_id,epoch) VALUES($1,$2)
          ON CONFLICT(save_id) DO UPDATE SET epoch=excluded.epoch`, [save,epoch]);
        await client.query(`SELECT request_key FROM ${scope}.jobs WHERE save_id=$1 ORDER BY request_key FOR UPDATE`, [save]);
        await client.query(`UPDATE ${scope}.attempt_cost c SET state='UNKNOWN',reason='ARCHIVE_DELETED_AFTER_SEND'
          FROM ${scope}.jobs j WHERE j.save_id=$1 AND c.attempt=j.attempt AND c.state='SENDING'`, [save]);
        await client.query(`DELETE FROM ${scope}.jobs WHERE save_id=$1`, [save]);
        await client.query(`DELETE FROM ${scope}.obligations WHERE save_id=$1`, [save]);
      }
      await client.query('DELETE FROM n3h_dev_rules.omega_writer WHERE save_id=$1',[save]);
      return true;
    });
  }

  async reserve(target?: JobTarget): Promise<Work | null> {
    const attempt = randomUUID();
    return this.transaction(async client => {
      // A reservation is recoverable only before the durable send boundary. An ambiguous send is terminal.
      const expired = await client.query<Work>(`SELECT * FROM ${this.space}.jobs WHERE policy=$1
        AND state='IN_FLIGHT' AND lease_until<=clock_timestamp() FOR UPDATE SKIP LOCKED`, [this.version]);
      for (const row of expired.rows) {
        const fallback = finalizeArtifact(row.brief, { deliveryKind: 'FACTUAL_FALLBACK', diagnostic: 'LEASE_EXPIRED_AFTER_SEND' });
        await client.query(`UPDATE ${this.space}.jobs SET state='OUTCOME_UNKNOWN',lease_until=NULL,artifact=$4
          WHERE save_id=$1 AND request_key=$2 AND attempt=$3`, [...key(row), fallback]);
        await client.query(`UPDATE ${this.space}.attempt_cost SET state='UNKNOWN',reason='LEASE_EXPIRED_AFTER_SEND'
          WHERE attempt=$1 AND state='SENDING'`, [row.attempt]);
      }
      const row = (await client.query<Work>(`WITH candidate AS (
        SELECT j.save_id,j.request_key FROM ${this.space}.jobs j
        JOIN public.game_saves s ON s.id=j.save_id
        JOIN public.auth_accounts a ON a.id=s.owner_id AND a.closed_at IS NULL
        JOIN ${this.space}.epochs p ON p.save_id=j.save_id AND p.epoch=j.epoch
        WHERE ($5::text IS NULL OR (j.save_id=$5 AND j.request_key=$6)) AND j.policy=$1 AND j.attempts=0 AND j.brief IS NOT NULL AND j.binding->>'visibilityVersion'=$4
        AND (j.policy NOT LIKE 'omega-%' OR EXISTS(SELECT 1 FROM n3h_dev_rules.omega_writer w
          WHERE w.save_id=j.save_id AND w.request_key=j.request_key AND w.epoch=j.epoch AND w.policy=j.policy
          AND w.namespace=$7 AND w.receipt_digest=j.binding->>'receiptId'))
        AND (j.state='QUEUED' OR (j.state='DISPATCH_RESERVED' AND j.lease_until<=clock_timestamp()))
        AND s.rule_version=j.binding->>'rulesVersion' AND s.revision>=j.revision
        AND coalesce(s.canon_artifact_hash,s.canon_version)=j.binding->>'canonVersion'
        AND coalesce(s.branch_id,'root')=j.branch_id
        ORDER BY j.created_at,j.save_id,j.request_key LIMIT 1 FOR UPDATE OF j SKIP LOCKED
      ) UPDATE ${this.space}.jobs j SET state='DISPATCH_RESERVED',attempt=$2,lease_until=clock_timestamp()+($3*interval '1 millisecond')
       FROM candidate c WHERE j.save_id=c.save_id AND j.request_key=c.request_key RETURNING j.*`, [this.version, attempt, this.leaseMs, visibilityVersion,target?.save,target?.turn,this.space])).rows[0];
      return row ?? null;
    });
  }

  private async lockAttempt(client: PoolClient, job: Work) {
    await client.query(`SELECT 1 FROM ${this.space}.jobs WHERE save_id=$1 AND request_key=$2 AND attempt=$3 FOR UPDATE`, [...key(job)]);
  }

  async start(job: Work, request: AuthorRequest,encodeWire?:WireEncoder): Promise<boolean> {
    return this.transaction(async client => {
      await this.lockAttempt(client,job);
      const result = await client.query(`UPDATE ${this.space}.jobs j SET state='IN_FLIGHT',attempts=1,request=$4,request_sha=$5,
        dispatched_at=now(),lease_until=clock_timestamp()+($6*interval '1 millisecond')
        FROM public.game_saves s JOIN public.auth_accounts a ON a.id=s.owner_id AND a.closed_at IS NULL
        JOIN ${this.space}.epochs p ON p.save_id=s.id
        WHERE j.save_id=$1 AND j.request_key=$2 AND j.attempt=$3 AND j.lease_until>clock_timestamp()
        AND j.state='DISPATCH_RESERVED' AND j.attempts=0 AND j.save_id=s.id AND j.epoch=p.epoch
        AND j.policy=$7 AND j.brief_sha=$8 AND j.binding->>'visibilityVersion'=$9
        AND j.branch_id=coalesce(s.branch_id,'root') AND s.revision>=j.revision
        AND s.rule_version=j.binding->>'rulesVersion' AND coalesce(s.canon_artifact_hash,s.canon_version)=j.binding->>'canonVersion'`,
      [...key(job),request,hashData(request),this.leaseMs,this.version,job.brief_sha,visibilityVersion]);
      if (!result.rowCount) return false;
      if (this.protocol==='plain-text-v2') {
        const wire=(encodeWire??encodeFixture)(request);
        if (Buffer.byteLength(wire)+512>job.brief.promptBudget.inputTokenUpper) throw new DraftError('WIRE_INPUT_LIMIT');
        const identity=await client.query('SELECT canon_version FROM public.game_saves WHERE id=$1',[job.save_id]);
        const b=job.binding;
        const scope=AuthorityScopeV2Schema.parse({saveId:b.saveId,branchId:b.branchId,deletionEpoch:b.deletionEpoch,
          ruleVersion:b.rulesVersion,canonVersion:identity.rows[0]?.canon_version,canonArtifactHash:b.canonVersion,
          visibilityPolicyVersion:b.visibilityVersion});
        const sources=job.brief.factBundles?.flatMap(row=>row.source);
        if (!sources) throw new DraftError('OMEGA_FACTS_UNAVAILABLE');
        if (!request.selection) throw new DraftError('OMEGA_SELECTION_REQUIRED');
        const manifest=FrozenSourceManifestSchema.parse({schemaVersion:2,scope,bodyProtocol:this.protocol,selection:request.selection,
          ownershipVersion:'omega-writer-v1',memoryVersion:'omega-memory-v1',policyVersion:this.version,
          receiptDigest:b.receiptId,sources:[...new Map(sources.map(ref=>[canonicalOmegaValue(ref),ref])).values()],
          wireHash:hashText(wire)});
        await client.query(`INSERT INTO ${this.space}.wire_manifests(save_id,request_key,attempt,wire_kind,manifest,wire_bytes)
          VALUES($1,$2,$3,$4,$5,$6)`,[...key(job),encodeWire?'http-json':'fixture-input',manifest,Buffer.from(wire)]);
      }
      await client.query(`INSERT INTO ${this.space}.attempt_cost(attempt,request_sha,state,accounting_policy) VALUES($1,$2,'SENDING',$3)`,
        [job.attempt,hashData(request),this.version]);
      return true;
    });
  }

  async renew(job: Work) {
    return this.transaction(async client => {
      await this.lockAttempt(client,job);
      const result = await client.query(`UPDATE ${this.space}.jobs SET lease_until=clock_timestamp()+($4*interval '1 millisecond')
      WHERE save_id=$1 AND request_key=$2 AND attempt=$3 AND state='IN_FLIGHT' AND lease_until>clock_timestamp()`,
    [...key(job),this.leaseMs]);
      return result.rowCount === 1;
    });
  }

  get hardened() { return this.policy.hardened === true; }

  get renewalInterval() { return Math.max(1, Math.floor(this.leaseMs / 3)); }

  async receive(job: Work, response: ProviderEvidence): Promise<boolean> {
    return this.transaction(async client => {
      await this.lockAttempt(client,job);
      const row = (await client.query<{state: string; live: boolean | null}>(`SELECT state,lease_until>clock_timestamp() AS live FROM ${this.space}.jobs
        WHERE save_id=$1 AND request_key=$2 AND attempt=$3 FOR UPDATE`, [...key(job)])).rows[0];
      const state = response.source === 'simulated-provider' || response.source === 'offline-fixture' ? 'SIMULATED_ZERO'
        : response.inputTokens != null && response.outputTokens != null ? 'USAGE_RECORDED' : 'UNKNOWN';
      // Reconcile late usage even after erasure, without inserting a job, response body or archive.
      await client.query(`UPDATE ${this.space}.attempt_cost SET state=$2,input_tokens=$3,output_tokens=$4,served_model=$5,
        http_status=$6,reason=$7,received_at=clock_timestamp(),metering_eligible=$9,
        settlement_ref=CASE WHEN $8::boolean AND $2='SIMULATED_ZERO' THEN attempt::text ELSE settlement_ref END
        WHERE attempt=$1 AND received_at IS NULL`,
      [job.attempt,state,response.inputTokens,response.outputTokens,response.servedModel,response.trace?.status,
        !row?.live ? 'LATE_RESPONSE' : response.protocolError ?? null,this.space === 'narrative_n3_private',
        state==='SIMULATED_ZERO' || (response.identity==='accepted' && response.protocolError!=='SERVICE_TIER_DRIFT' &&
          Number.isSafeInteger(response.inputTokens) && Number.isSafeInteger(response.outputTokens) &&
          Number(response.inputTokens)>=0 && Number(response.outputTokens)>=0)]);
      if (!row || !['IN_FLIGHT','OUTCOME_UNKNOWN'].includes(row.state)) return false;
      const live = row.live === true && row.state === 'IN_FLIGHT';
      const unknown = Boolean(response.trace && response.trace.status === null);
      const publishable = live && !unknown;
      const artifact = publishable ? null : finalizeArtifact(job.brief, { deliveryKind: 'FACTUAL_FALLBACK',
        diagnostic: live ? response.protocolError ?? 'TRANSPORT_UNKNOWN' : 'LATE_RESPONSE' });
      await client.query(`UPDATE ${this.space}.jobs SET state=$6,evidence=$4,response_sha=$5,artifact=$7,lease_until=NULL
        WHERE save_id=$1 AND request_key=$2 AND attempt=$3 AND evidence IS NULL`,
      [...key(job),response,hashData(response),publishable ? 'RAW_RECEIVED' : 'OUTCOME_UNKNOWN',artifact]);
      return publishable;
    });
  }

  async fail(job: Work, state: 'OUTCOME_UNKNOWN' | 'WITHHELD', reason: string) {
    const artifact = finalizeArtifact(job.brief, { deliveryKind: state === 'OUTCOME_UNKNOWN' ? 'FACTUAL_FALLBACK' : 'WITHHELD', diagnostic: reason });
    await this.transaction(async client => {
      const changed = await client.query(`UPDATE ${this.space}.jobs SET state=$4,artifact=$5,lease_until=NULL
        WHERE save_id=$1 AND request_key=$2 AND attempt=$3 AND state=$6`,
      [...key(job),state,artifact,state === 'OUTCOME_UNKNOWN' ? 'IN_FLIGHT' : 'DISPATCH_RESERVED']);
      if (changed.rowCount && state === 'OUTCOME_UNKNOWN') await client.query(`UPDATE ${this.space}.attempt_cost
        SET state='UNKNOWN',reason=$2 WHERE attempt=$1 AND state='SENDING'`,[job.attempt,reason]);
    });
  }

  async pendingCapture(target?: JobTarget) {
    const row = (await this.pool.query<Work & {cost_request_sha:string}>(`SELECT j.*,c.request_sha AS cost_request_sha
      FROM ${this.space}.jobs j JOIN ${this.space}.attempt_cost c ON c.attempt=j.attempt
      WHERE j.policy=$1 AND j.state='RAW_RECEIVED' AND c.received_at IS NOT NULL AND c.settlement_ref IS NULL
      AND ($2::text IS NULL OR (j.save_id=$2 AND j.request_key=$3))
      ORDER BY j.created_at,j.save_id,j.request_key LIMIT 1`, [this.version,target?.save,target?.turn])).rows[0];
    if (!row) return null;
    if (!row.request || !row.evidence || !row.brief || row.cost_request_sha!==row.request_sha ||
        hashData(row.request)!==row.request_sha || hashData(row.evidence)!==row.response_sha ||
        hashData(row.brief)!==row.brief_sha || hashData(row.brief.binding)!==hashData(row.binding) ||
        row.request.protocol!==this.protocol || row.policy!==row.binding.narrativePolicyVersion ||
        (row.evidence.trace && row.evidence.trace.attemptId!==row.attempt)) throw Error('CAPTURE_BINDING_DRIFT');
    return {attempt:row.attempt,response:row.evidence,target:{save:row.save_id,turn:row.request_key}};
  }

  // The accounting path has no provider, save identity, raw response or publication method.
  async reconcileErasedUsage(attempt:string,settle:(usage:{attempt:string;simulated:boolean;servedModel:string|null;
      inputTokens:number|null;outputTokens:number|null})=>Promise<string>) {
    const result=await this.pool.query(`SELECT state,served_model,input_tokens,output_tokens,received_at,metering_eligible,settlement_ref
      FROM ${this.space}.attempt_cost c WHERE c.attempt=$1 AND c.accounting_policy=$2
      AND NOT EXISTS (SELECT 1 FROM ${this.space}.jobs j WHERE j.attempt=c.attempt)`,[attempt,this.version]);
    const row=result.rows[0];
    if (!row) return 'unavailable';
    if (row.settlement_ref) return 'acknowledged';
    if (!row.received_at || row.metering_eligible!==true || !['SIMULATED_ZERO','USAGE_RECORDED'].includes(row.state)) return 'unknown';
    // The external ledger is idempotent by attempt, including a crash between settle and acknowledge.
    const ref=await settle({attempt,simulated:row.state==='SIMULATED_ZERO',servedModel:row.served_model,
      inputTokens:row.input_tokens===null?null:Number(row.input_tokens),outputTokens:row.output_tokens===null?null:Number(row.output_tokens)});
    await this.acknowledgeSettlement(attempt,ref);
    return 'acknowledged';
  }

  async acknowledgeSettlement(attempt: string, reservationId: string) {
    if (attempt !== reservationId) throw Error('SETTLEMENT_BINDING_MISMATCH');
    await this.pool.query(`UPDATE ${this.space}.attempt_cost SET settlement_ref=$1::text WHERE attempt=$1::uuid`,[attempt]);
  }

  async finishOne(target?: JobTarget): Promise<boolean> {
    return this.transaction(async client => {
      const candidate = (await client.query<Work & { owner_id: string }>(`SELECT j.*,s.owner_id FROM ${this.space}.jobs j
      JOIN public.game_saves s ON s.id=j.save_id JOIN public.auth_accounts a ON a.id=s.owner_id AND a.closed_at IS NULL
      WHERE j.state='RAW_RECEIVED' AND j.policy=$1
        AND (j.policy NOT LIKE 'omega-%' OR EXISTS(SELECT 1 FROM n3h_dev_rules.omega_writer w
          WHERE w.save_id=j.save_id AND w.request_key=j.request_key AND w.epoch=j.epoch AND w.policy=j.policy
          AND w.namespace=$5 AND w.receipt_digest=j.binding->>'receiptId'))
        AND ((j.evidence->>'source' IS DISTINCT FROM 'official-provider' AND $4::boolean=false) OR EXISTS (
          SELECT 1 FROM ${this.space}.attempt_cost c WHERE c.attempt=j.attempt AND c.settlement_ref IS NOT NULL))
        AND ($2::text IS NULL OR (j.save_id=$2 AND j.request_key=$3)) ORDER BY j.created_at,j.save_id,j.request_key LIMIT 1`, [this.version,target?.save,target?.turn,this.hardened || this.space !== 'narrative_n3_private',this.space])).rows[0];
      if (!candidate) return false;
      if (!await this.lockOwner(client, candidate.owner_id)) return false;
      const row = (await this.selectVisible(client, candidate.owner_id, candidate.save_id, 'AND j.request_key=$3', [candidate.request_key], 1))[0];
      if (!row) {
        await client.query(`UPDATE ${this.space}.jobs SET state='STALE'
          WHERE save_id=$1 AND request_key=$2 AND attempt=$3 AND state='RAW_RECEIVED'`, [...key(candidate)]);
        return true;
      }
      const locked = await client.query(`SELECT 1 FROM ${this.space}.jobs WHERE save_id=$1 AND request_key=$2
        AND attempt=$3 AND state='RAW_RECEIVED' FOR UPDATE SKIP LOCKED`, [...key(candidate)]);
      if (!locked.rowCount) return false;
      if (row.state !== 'RAW_RECEIVED' || !row.brief || row.attempt !== candidate.attempt || !row.evidence || !row.request) return false;
      const brief = row.brief;
      if (this.protocol==='plain-text-v2' && brief.expression) {
        // selectVisible holds a shared save lock; quarantine takes the exclusive lock on that same save.
        const revoked=await client.query(`SELECT 1 FROM ${this.space}.expression_quarantine
          WHERE save_id=$1 AND request_key=$2 AND publication_hash=$3`,
        [row.save_id,brief.expression.turnId,brief.expression.publicationHash]);
        if (!this.allowExpression || revoked.rowCount) {
          const artifact=finalizeArtifact(brief,{deliveryKind:'WITHHELD',diagnostic:'EXPRESSION_SOURCE_QUARANTINED'});
          await client.query(`UPDATE ${this.space}.jobs SET state='WITHHELD',artifact=$4
            WHERE save_id=$1 AND request_key=$2 AND attempt=$3`,[...key(row),artifact]);
          return true;
        }
      }
      let artifact: NarrativeArtifact;
      let draft: ReturnType<typeof parseDraft> | undefined;
      try {
        if (row.response_sha !== hashData(row.evidence) || row.request_sha !== hashData(row.request) ||
            row.brief_sha !== hashData(brief) || row.request.protocol !== this.protocol ||
            hashData(brief.binding) !== hashData(row.binding) || row.policy !== brief.binding.narrativePolicyVersion) throw new DraftError('EVIDENCE_OR_BINDING_DRIFT');
        if (this.protocol==='plain-text-v2') {
          const bound=(await client.query(`SELECT wire_kind,manifest,wire_bytes FROM ${this.space}.wire_manifests
            WHERE save_id=$1 AND request_key=$2 AND attempt=$3`,[...key(row)])).rows[0];
          const manifest=FrozenSourceManifestSchema.safeParse(bound?.manifest);
          if (!manifest.success || manifest.data.wireHash!==hashText(bound.wire_bytes.toString('utf8')) ||
              manifest.data.receiptDigest!==brief.binding.receiptId || manifest.data.scope.saveId!==row.save_id ||
              manifest.data.scope.deletionEpoch!==row.epoch ||
              (bound.wire_kind==='http-json' && row.evidence.trace?.wireHash!==manifest.data.wireHash) ||
              (bound.wire_kind==='fixture-input' && row.evidence.source==='official-provider'))
            throw new DraftError('WIRE_EVIDENCE_DRIFT');
        }
        draft = parseDraft(row.evidence, row.request.protocol);
        artifact = finalizeArtifact(brief, { deliveryKind: 'LITERARY', draft, rendered: renderDraft(draft, brief.anchors, row.request.protocol),
          evidence: row.response_sha, response: row.evidence });
      } catch (error) {
        artifact = finalizeArtifact(brief, { deliveryKind: 'FACTUAL_FALLBACK',
          diagnostic: error instanceof DraftError ? error.code : 'RENDER_UNAVAILABLE',
          ...(draft ? { draft } : {}), ...(row.response_sha ? { evidence: row.response_sha } : {}) });
      }
      if (artifact.deliveryKind === 'LITERARY') {
        if (this.protocol==='plain-text-v2') {
          const owned=await client.query(`SELECT 1 FROM n3h_dev_rules.omega_writer WHERE save_id=$1 AND request_key=$2
            AND epoch=$3 AND namespace=$4 AND policy=$5 AND receipt_digest=$6`,
          [row.save_id,row.request_key,row.epoch,this.space,this.version,brief.binding.receiptId]);
          if (!owned.rowCount || !artifact.renderedProse || hashText(artifact.renderedProse)!==artifact.renderedHash)
            throw Error('OMEGA_PUBLICATION_BINDING');
          await client.query(`INSERT INTO ${this.space}.omega_publications
            (save_id,request_key,epoch,publication_id,content_hash,body,receipt_digest,brief_sha,protocol)
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[row.save_id,row.request_key,row.epoch,randomUUID(),artifact.renderedHash,
            Buffer.from(artifact.renderedProse,'utf8'),brief.binding.receiptId,row.brief_sha,this.protocol]);
        }
        const validated = await client.query(`UPDATE ${this.space}.jobs SET state='RENDER_VALIDATED',artifact=$4
          WHERE save_id=$1 AND request_key=$2 AND attempt=$3 AND state='RAW_RECEIVED'`, [...key(row), artifact]);
        if (!validated.rowCount) return false;
        await client.query(`UPDATE ${this.space}.jobs SET state='PUBLISHED'
          WHERE save_id=$1 AND request_key=$2 AND attempt=$3 AND state='RENDER_VALIDATED'`, [...key(row)]);
        for (const item of episodesFrom(brief, artifact)) await this.insertEpisode(client, row.binding, item);
      } else {
        const saved = await client.query(`UPDATE ${this.space}.jobs SET state=$5,artifact=$4
          WHERE save_id=$1 AND request_key=$2 AND attempt=$3 AND state='RAW_RECEIVED'`, [...key(row), artifact,
        artifact.diagnostics.some(entry => entry.code === 'TRANSPORT_UNKNOWN') ? 'OUTCOME_UNKNOWN' : 'FACTUAL_FALLBACK']);
        if (!saved.rowCount) return false;
      }
      return true;
    });
  }

  prepare(job: Work,encodeWire?:WireEncoder) {
    if (!this.allowExpression && job.brief.expression) throw new DraftError('EXPRESSION_DISABLED');
    if (job.brief_sha !== hashData(job.brief) || hashData(job.brief.binding) !== hashData(job.binding) ||
        job.policy !== this.version || job.binding.narrativePolicyVersion !== this.version ||
        job.binding.visibilityVersion !== visibilityVersion || job.binding.saveId !== job.save_id ||
        job.binding.turnId !== job.request_key || job.binding.branchId !== job.branch_id ||
        job.binding.afterRevision !== job.revision || job.binding.deletionEpoch !== job.epoch) {
      throw new DraftError('EVIDENCE_OR_BINDING_DRIFT');
    }
    return makeAuthorRequest(job.brief, this.protocol,encodeWire);
  }
}
