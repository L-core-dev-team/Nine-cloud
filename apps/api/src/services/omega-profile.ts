import {createHash} from 'node:crypto';
import {canonicalJson} from '@jiuxiao/domain';
import {PROLOGUE_V1_RULEBOOK_CANDIDATE as book} from '@jiuxiao/content/p1-review-candidate';
import {ferryContent,omegaRuleVersion} from '../../../../packages/contracts/dist/narrative-dynamics.js';

export const omegaCanonVersion='omega-ferry-dev:'+createHash('sha256').update(canonicalJson({p1:book.canonVersion,ferryContent})).digest('hex');
export function isOmegaProfile(save:{ruleVersion:string;canonVersion:string}) {
  return save.ruleVersion===omegaRuleVersion && save.canonVersion===omegaCanonVersion;
}
