import { createHash } from 'node:crypto';
import type { WorldState } from '@jiuxiao/contracts';
import { createPrologueV1EventReducer, createPrologueV1RuleModule, evaluate, canonicalJson, type VersionedRuleModule } from '@jiuxiao/domain';
import { PROLOGUE_V1_RULEBOOK_CANDIDATE as p1 } from '@jiuxiao/content/p1-review-candidate';
import { FerryStateSchema, ferryContent, omegaRuleVersion } from '../../../../packages/contracts/dist/narrative-dynamics.js';
import { advanceDynamicsAtTurnEnd, initialFerryState, projectOmegaToP1State, reduceFerryEvent } from '../../../../packages/domain/dist/narrative-dynamics.js';
import type { ServerTurnRules } from './server-turn.js';
import type { TurnPlugin } from './turn-runtime.js';

import {commitmentObservation} from './omega-observations.js';
import {omegaCanonVersion} from './omega-profile.js';
const book={...p1,ruleVersion:omegaRuleVersion,canonVersion:omegaCanonVersion};

export async function omegaReviewPlugin(base:TurnPlugin):Promise<TurnPlugin> {
  if (!base.rules || !base.resolveFreeText || !base.actionSuggestions || base.rules.ruleVersion!==p1.ruleVersion ||
      base.rules.canonVersion!==p1.canonVersion) throw Error('OMEGA_APPROVED_BASE_REQUIRED');
  const settings=await import(new URL('../../../../packages/content/dist/rules/prologue-v1.constants.js',import.meta.url).href);
  const dependencies={rulebook:book,mechanics:settings.PROLOGUE_V1,messages:settings.PROLOGUE_V1_ERROR_MESSAGES};
  const baseModule=createPrologueV1RuleModule(dependencies);
  const baseReduce=createPrologueV1EventReducer(dependencies);
  const reduce:ServerTurnRules['reduce']=(state,event)=>{
    if (event.type.startsWith('omega.')) return reduceFerryEvent(state,event);
    const next=baseReduce(projectOmegaToP1State(state),event);
    const facts:WorldState['facts']={...next.facts,omegaDynamics:state.facts.omegaDynamics};
    if (typeof state.facts.creationRequestHash==='string') facts.creationRequestHash=state.facts.creationRequestHash;
    return {...next,facts};
  };
  const module:VersionedRuleModule={ruleVersion:omegaRuleVersion,canonVersion:omegaCanonVersion,decide(intent,save,ctx){
    const player=baseModule.decide(intent,{...save,state:projectOmegaToP1State(save.state)},ctx);
    if (player.status!=='accepted') return player;
    const after=player.events.reduce(reduce,save.state);
    const npc=advanceDynamicsAtTurnEnd(intent,save,after,player.events,ctx);
    return {...player,events:[...player.events,...npc]};
  }};
  const rules:ServerTurnRules={...base.rules,ruleVersion:omegaRuleVersion,canonVersion:omegaCanonVersion,reduce,
    grantsForEvent(event){
      const observation=commitmentObservation(event);
      if (observation) return [observation.grant];
      if (event.type!=='omega.ferry.speech') return base.grantsForEvent(event);
      const speech=event.payload;
      if (speech.playerWitness!==true || speech.speaker!==ferryContent.ferryman ||
          !Object.values(ferryContent.speech).includes(speech.utterance as typeof ferryContent.speech.accept)) throw Error('UNBOUND_FERRY_SPEECH');
      const summary='岑九向当事人说：“'+speech.utterance+'”';
      return [{npcId:ferryContent.ferryman,eventId:event.id,channel:'witnessed',
        authorizationPolicyVersion:'omega-own-speech-v1',authorizedFields:['summary'],authorizedFacts:{summary},visibleSummary:summary}];
    },
    decide(intent,save){
      const eventIds=Array.from({length:32},(_,i)=>{
        const digest=createHash('sha256').update(canonicalJson([omegaRuleVersion,save.saveId,intent.idempotencyKey,i])).digest('hex');
        return [digest.slice(0,8),digest.slice(8,12),'8'+digest.slice(13,16),'8'+digest.slice(17,20),digest.slice(20,32)].join('-');
      });
      return evaluate(intent,save,{module,eventIds,occurredAt:new Date().toISOString()});
    },
  };
  return {rules,grantsForEvent:rules.grantsForEvent,policyForNpc:rules.policyForNpc,...(base.narrativeFallback ? {narrativeFallback:base.narrativeFallback}:{}),
    initialState(input){
      const state=base.initialState(input);
      return {...state,facts:{...state.facts,omegaDynamics:initialFerryState(Number(state.facts.gameMinute))}};
    },
    resolveFreeText:(intent,save,decide)=>base.resolveFreeText!(intent,{...save,state:projectOmegaToP1State(save.state)},(action)=>decide(action,save)),
    actionSuggestions(save){
      const actions=base.actionSuggestions!({...save,state:projectOmegaToP1State(save.state)});
      if (save.state.locationId!==ferryContent.place) return actions;
      const dynamics=FerryStateSchema.parse(save.state.facts.omegaDynamics);
      const available=Object.entries(ferryContent.requests).filter(([id])=>id==='waive' ?
        dynamics.commitment?.state==='open' : dynamics.request==='undecided' && !dynamics.ropeHolder);
      return [...available.map(([id,phrase])=>({
        id:'omega.ferry.'+id,kind:'talk' as const,label:phrase,text:'对岑九说：'+phrase,
      })),...actions];
    },
  };
}
