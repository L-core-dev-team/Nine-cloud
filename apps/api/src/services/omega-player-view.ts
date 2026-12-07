import type { SaveEnvelope, TurnReceipt } from '@jiuxiao/contracts';
import {omegaRuleVersion,ferryContent} from '../../../../packages/contracts/dist/narrative-dynamics.js';
import {isOmegaProfile} from './omega-profile.js';

/** Read routes may return an authority save only for legacy profiles with their own contract. */
export function playerSave(save:SaveEnvelope) {
  if (!isOmegaProfile(save)) return save;
  const {state}=save;
  return {...save,state:{playerId:state.playerId,locationId:state.locationId,elapsedMinutes:state.elapsedMinutes,
    facts:{gameMinute:state.facts.gameMinute,inventory:state.facts.inventory}}};
}

export function playerReceipt(receipt:TurnReceipt | null) {
  if (!receipt || !('rulesVersion' in receipt) || receipt.rulesVersion!==omegaRuleVersion || receipt.decision.status!=='accepted') return receipt;
  const events=receipt.decision.events.flatMap(event=>{
    const {id,saveId,branchId,beforeRevision,afterRevision,source,occurredAt,ruleVersion,type,payload}=event;
    const fields={id,saveId,branchId,beforeRevision,afterRevision,source,occurredAt,ruleVersion,type};
    if (!type.startsWith('omega.')) return [{...fields,payload:{}}];
    if (payload.playerWitness!==true) return [];
    if (type==='omega.ferry.speech' && Object.values(ferryContent.speech).some(text=>text===payload.utterance))
      return [{...fields,payload:{speaker:ferryContent.ferryman,utterance:payload.utterance}}];
    if (type==='omega.ferry.allocation') return [{...fields,payload:{actor:payload.actor,outcome:payload.outcome}}];
    return [];
  });
  return {...receipt,decision:{...receipt.decision,events}};
}
