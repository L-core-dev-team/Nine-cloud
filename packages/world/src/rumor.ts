import { createRandomStream } from './random.js';

// The caller supplies the committed participants and their permitted facts.
// Identical meetings always draw from the same day and source-event stream.
export type Knowledge = {
  fact:string; sourceEvent:string; learnedAt:number; via:'witnessed'|'told'|'common'|'inferred';
  confidence:number; belief:'supported'|'uncertain'|'contradicted'; from?:string;
};
export type Listener = {id:string;place:string;canKnow:readonly string[];cannotKnow:readonly string[];memories:readonly Knowledge[]};

export function retellAtMeeting(worldSeed:string,minute:number,speaker:Listener,listener:Listener,fact:string):Knowledge|null {
  if(!Number.isSafeInteger(minute)||minute<0||speaker.id===listener.id||speaker.place!==listener.place ||
    !listener.canKnow.includes(fact)||listener.cannotKnow.includes(fact)||speaker.cannotKnow.includes(fact) ||
    !speaker.canKnow.includes(fact)||listener.memories.some(m=>m.fact===fact))return null;
  const source=speaker.memories.find(m=>m.fact===fact && m.learnedAt<=minute);
  if(!source||!Number.isFinite(source.confidence)||source.confidence<=0||source.confidence>1)return null;
  const day=Math.floor(minute/1440);
  const stream=createRandomStream(worldSeed,'gossip',JSON.stringify([day,speaker.id,listener.id,source.sourceEvent]));
  if(stream.nextFloat()>=.55)return null;
  return {fact,sourceEvent:source.sourceEvent,learnedAt:minute,via:'told',confidence:source.confidence*.8,
    belief:source.belief==='contradicted'?'contradicted':'uncertain',from:speaker.id};
}
