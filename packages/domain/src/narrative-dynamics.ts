import { PrologueV1FactsSchema, type ActionIntent, type DomainEvent, type SaveEnvelope, type WorldState } from '@jiuxiao/contracts';
import { FerryStateSchema, ferryContent as ferry, omegaRuleVersion, type FerryActor, type FerryState } from '../../contracts/dist/narrative-dynamics.js';
import { bindRuleEvents, type RuleInvocationContext } from './rules.js';
import { applyStateDelta } from './state-delta.js';

export function projectOmegaToP1State(state:WorldState): WorldState {
  const {omegaDynamics,creationRequestHash:_,...facts}=state.facts;
  FerryStateSchema.parse(omegaDynamics);
  return {...state,facts:PrologueV1FactsSchema.parse(facts)};
}

export function initialFerryState(minute:number):FerryState {
  return FerryStateSchema.parse({version:1,dueMinute:minute+15,eligibleRevision:1,ropeHolder:null,
    intentions:[{actorId:ferry.ferryman,goal:'reserve-for-ferry',state:'active',reasonEvent:null},
      {actorId:ferry.keeper,goal:'secure-quay',state:'active',reasonEvent:null}],request:'undecided',commitment:null});
}

/** Only the applicant's own commitment and the public queue determine priority. */
export function chooseNpcIntent(state:FerryState,minute:number):FerryActor[] {
  const canKeepPromise=state.commitment?.state==='open' && minute<=state.commitment.dueMinute+30;
  const order=canKeepPromise ? [ferry.ferryman,ferry.keeper] : [ferry.keeper,ferry.ferryman];
  return order.filter(actor=>state.intentions.some(i=>i.actorId===actor && i.state==='active'));
}

export function resolveNpcIntent(state:FerryState,actor:FerryActor,eventId:string) {
  const intention=state.intentions.find(i=>i.actorId===actor);
  if (!intention || intention.state!=='active') throw Error('INTENTION_NOT_ACTIVE');
  const awarded=state.ropeHolder===null;
  if (awarded) state.ropeHolder=actor;
  intention.state=awarded?'fulfilled':'abandoned';
  intention.reasonEvent=eventId;
  if (actor===ferry.ferryman && state.commitment?.state==='open') {
    state.commitment.state=awarded?'fulfilled':'broken';
    state.commitment.resolution=eventId;
  }
  return awarded?'awarded':'relinquished';
}

export function advanceDynamicsAtTurnEnd(intent:ActionIntent,save:SaveEnvelope,afterPlayer:WorldState,
  playerEvents:readonly DomainEvent[],context:RuleInvocationContext):DomainEvent[] {
  if (save.ruleVersion!==omegaRuleVersion || !playerEvents.length) throw Error('OMEGA_PROFILE_REQUIRED');
  const beforeMinute=PrologueV1FactsSchema.parse(projectOmegaToP1State(save.state).facts).gameMinute;
  const minute=PrologueV1FactsSchema.parse(projectOmegaToP1State(afterPlayer).facts).gameMinute;
  let dynamics=FerryStateSchema.parse(afterPlayer.facts.omegaDynamics);
  const events:DomainEvent[]=[];
  const local=afterPlayer.locationId===ferry.place;
  const emit=(type:string,change:(next:FerryState,id:string)=>Record<string,unknown>)=>{
    const id=context.eventIds[playerEvents.length+events.length];
    if (!id || playerEvents.length+events.length>=32) throw Error('OMEGA_EVENT_CAPACITY');
    const next=structuredClone(dynamics);
    const detail=change(next,id);
    const payload={...detail,minute,playerWitness:local,stateDelta:{timeChange:0,locationChange:null,
      factChanges:[{key:'omegaDynamics',before:{present:true,value:dynamics},after:{present:true,value:FerryStateSchema.parse(next)}}]}};
    events.push(...bindRuleEvents([{type,payload}],intent,save,{...context,eventIds:[id]}));
    dynamics=next;
  };
  if (local && intent.kind==='talk' && intent.payload.npcId===ferry.ferryman &&
      playerEvents.some(event=>event.type==='talk.occurred' && event.payload.npcId===ferry.ferryman)) {
    const phrase=intent.payload.utterance;
    const choice=phrase===ferry.requests.accept?'accept':phrase===ferry.requests.refuse?'refuse':phrase===ferry.requests.waive?'waive':null;
    if (choice && (choice==='waive'?dynamics.commitment?.state==='open':dynamics.request==='undecided' && !dynamics.ropeHolder)) {
      emit('omega.ferry.speech',(next,id)=>{
        next.request=choice==='accept'?'accepted':choice==='refuse'?'declined':'waived';
        if (choice==='accept') {
          next.eligibleRevision=save.revision+2;
          next.commitment={state:'open',grantVersion:1,beneficiary:save.state.playerId,createdBy:id,dueMinute:next.dueMinute,resolution:null};
        }
        if (choice==='waive' && next.commitment) { next.commitment.state='waived'; next.commitment.resolution=id; }
        return {choice,speaker:ferry.ferryman,audience:[save.state.playerId],utterance:ferry.speech[choice],cause:playerEvents[0]!.id};
      });
    }
  }
  if (minute>beforeMinute && minute>=dynamics.dueMinute && save.revision+1>=dynamics.eligibleRevision) {
    for (const actor of chooseNpcIntent(dynamics,minute)) {
      emit('omega.ferry.allocation',(next,id)=>({actor,outcome:resolveNpcIntent(next,actor,id),dueMinute:next.dueMinute,cause:playerEvents[0]!.id}));
    }
  }
  return events;
}

export function reduceFerryEvent(state:WorldState,event:DomainEvent):WorldState {
  if (event.source!=='RULES' || event.ruleVersion!==omegaRuleVersion ||
      !['omega.ferry.speech','omega.ferry.allocation'].includes(event.type)) throw Error('UNREGISTERED_DYNAMICS_EVENT');
  const delta=event.payload.stateDelta as Parameters<typeof applyStateDelta>[1];
  if (delta?.timeChange!==0 || delta.locationChange!==null || delta.factChanges.length!==1 ||
      delta.factChanges[0]?.key!=='omegaDynamics') throw Error('INVALID_DYNAMICS_DELTA');
  const next=applyStateDelta(state,delta);
  FerryStateSchema.parse(next.facts.omegaDynamics);
  return next;
}
