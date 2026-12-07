import {createHash} from 'node:crypto';
import {canonicalJson} from '@jiuxiao/domain';
import {PROLOGUE_V1_RULEBOOK_CANDIDATE as book} from '@jiuxiao/content/p1-review-candidate';
import type {SaveEnvelope} from '@jiuxiao/contracts';
import {FerryStateSchema,ferryContent,omegaRuleVersion} from '../../../../packages/contracts/dist/narrative-dynamics.js';

export const omegaCanonVersion='omega-ferry-dev:'+createHash('sha256').update(canonicalJson({p1:book.canonVersion,ferryContent})).digest('hex');
export function isOmegaProfile(save:{ruleVersion:string;canonVersion:string}) {
  return save.ruleVersion===omegaRuleVersion && save.canonVersion===omegaCanonVersion;
}

export function ferryPlayerActions(save:SaveEnvelope) {
  if (!isOmegaProfile(save) || save.state.locationId!==ferryContent.place) return [];
  const dynamics=FerryStateSchema.parse(save.state.facts.omegaDynamics);
  return Object.entries(ferryContent.requests).filter(([choice])=>choice==='waive' ?
    dynamics.commitment?.state==='open' : dynamics.request==='undecided' && !dynamics.ropeHolder).map(([choice,phrase])=>({
    id:'omega.ferry.'+choice,kind:'talk' as const,label:phrase,text:'对岑九说：'+phrase,
  }));
}
