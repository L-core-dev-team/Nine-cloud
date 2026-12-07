import type {DomainEvent} from '@jiuxiao/contracts';
import {stableGrantIdV2,type AuthorizedObservationSupersessionRecord} from '@jiuxiao/domain';
import {FerryStateSchema,ferryContent,omegaRuleVersion} from '../../../../packages/contracts/dist/narrative-dynamics.js';

const policy='omega-witnessed-commitment-v1';

// The holder witnesses his own speech and his own action even when the player has left.
export function commitmentObservation(event:DomainEvent) {
  if (event.ruleVersion!==omegaRuleVersion || event.source!=='RULES' ||
      !(event.type==='omega.ferry.speech' && event.payload.speaker===ferryContent.ferryman ||
        event.type==='omega.ferry.allocation' && event.payload.actor===ferryContent.ferryman)) return;
  const delta=event.payload.stateDelta as {factChanges?:{key:string;before:{value:unknown};after:{value:unknown}}[]}|undefined;
  const change=delta?.factChanges?.find(row=>row.key==='omegaDynamics');
  if (!change) throw Error('FERRY_OBSERVATION_SOURCE_MISSING');
  const before=FerryStateSchema.parse(change.before.value).commitment;
  const after=FerryStateSchema.parse(change.after.value).commitment;
  if (!after || after.grantVersion!==1 || before?.state===after.state) return;
  const summary={open:'我已答应替当事人留绳。',fulfilled:'我已领到答应留用的缆绳。',broken:'我未能为当事人留住缆绳。',waived:'当事人已当面免去留绳之约。'}[after.state];
  const original=before?.state==='open' && before.createdBy===after.createdBy && after.resolution===event.id ? before.createdBy : null;
  if (!original && !(after.state==='open' && after.createdBy===event.id)) throw Error('FERRY_OBSERVATION_CHAIN');
  return {original,grant:{npcId:ferryContent.ferryman,eventId:event.id,channel:'witnessed' as const,
    memoryClass:'current-state' as const,authorizationPolicyVersion:policy,authorizedFields:['summary'],
    authorizedFacts:{summary},visibleSummary:summary}};
}

export function commitmentSupersessions(saveId:string,events:readonly DomainEvent[]):AuthorizedObservationSupersessionRecord[] {
  return events.flatMap(event=>{
    const observation=commitmentObservation(event);
    if (!observation?.original) return [];
    return [{saveId,branchId:'root',npcId:ferryContent.ferryman,
      observationGrantId:stableGrantIdV2(saveId,'root',ferryContent.ferryman,observation.original,policy),
      supersededByEventId:event.id,supersededAtRevision:event.afterRevision,kind:'premise-revised',
      reason:observation.grant.visibleSummary,policyVersion:policy}];
  });
}
