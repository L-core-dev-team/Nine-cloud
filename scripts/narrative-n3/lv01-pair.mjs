import assert from 'node:assert/strict';
import {createHash, randomBytes, randomInt} from 'node:crypto';

export const manifestSha = 'bbf8401002314a7de2da523707a9723b467fe7a548f9973821bd87db43746cfc';
export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export const json = value => JSON.stringify(value, null, 2) + '\n';

// Only player-visible facts, action text and confirmed actor speech may enter the F1 packet.
// The source offsets and internal trace IDs are retained privately by the custodian.
export function factSample(row, brief, wire, trace) {
  const sources = [];
  const add = (kind, value, scope) => {
    if (typeof value !== 'string' || !value.trim() || sources.some(s => s.kind===kind && s.quote===value)) return;
    sources.push({id: String(sources.length+1), kind, quote:value, ...(scope ? {scope} : {})});
  };
  const input = (wire.input ?? wire.messages).at(-1).content;
  const visible = [...brief.feedback, brief.setting.placeLabel, ...brief.facts.settlementTrace.map(s => s.authorizedDescription),
    ...brief.anchors.map(a => a.renderedText)];
  for (const item of visible) if (item && input.includes(item)) add('input',item);
  for (const turn of trace) {
    const action = turn.intent.payload;
    for (const text of [action.utterance,action.text]) if (text && input.includes(text)) add('input',text);
  }
  // Redacted projections are bound by frozen brief and authority digests. Distinguish their origins.
  for (const fact of brief.facts.settlementTrace) {
    const event = trace.flatMap(t=>t.receipt.decision.events).find(e => e.id === fact.eventRef);
    if (event) add('authority',fact.authorizedDescription);
  }
  const ids=new Set(trace.flatMap(t=>t.receipt.decision.events).map(e=>e.id));
  for (const anchor of brief.anchors) if (anchor.allowedFrame==='authorized_utterance' && ids.has(anchor.settlementId.split(':')[0])) add('authority',anchor.renderedText,'authorized_speech_only');
  for (const t of trace) {
    for (const value of [t.intent.payload.utterance,t.intent.payload.text]) if(value && input.includes(value)) add('authority',value,'player_expression');
  }
  const sent=JSON.parse(input);
  // These are writer-facing premises only. Preserve the distinction from events and player knowledge.
  const inputActors=[...(sent.在场人物 ?? []),...(sent.补充 ?? []).flatMap(item=>item.人物 ? [item.人物] : [])];
  for (const actor of brief.characters ?? []) {
    const recorded=inputActors.filter(record=>record.姓名===actor.name).flatMap(record=>Object.values(record).flat());
    const fieldScopes={stableCharacterRefs:'character_profile',currentGoalRefs:'character_concern',
      tensionRefs:'character_background',relationshipRefs:'relationship_projection'};
    for (const [field,scope] of Object.entries(fieldScopes)) {
      for (const value of actor[field] ?? []) if (recorded.includes(value)) add('input',value,scope);
    }
  }
  for (const key of ['人物可用见闻','本回合当面听到','知情','待履行','相关往事']) {
    if (Array.isArray(sent[key]) && sent[key].length===0) add('input',JSON.stringify({[key]:[]}),'empty_writer_projection');
  }
  return {id:randomBytes(12).toString('hex'),state:row.state,delivered:row.delivered,
    necessaryInformation:row.feedback,inner:row.inner,sources};
}

export function packet(pair, samples) {
  if (randomInt(2)) samples.reverse();
  return {experiment:'LV01',kind:'PAIR_FACT_PRECHECK',role:'LV01-F1',pair,samples};
}

export function verifyVerdict(material, reply) {
  assert.equal(reply.packetSha256,hash(json(material)),'PAIR_PACKET_DRIFT');
  assert.equal(reply.reviewerId,'LV01-F1','F1_ROLE_REQUIRED');
  assert.equal(reply.rows.length,2);
  assert.equal(new Set(reply.rows.map(row=>row.id)).size,2);
  assert.ok(['HOLD','STOP','RELEASE'].includes(reply.decision));
  let stop=false,hold=false;
  for (const sample of material.samples) {
    const row=reply.rows.find(r=>r.id===sample.id);
    assert.ok(row && Array.isArray(row.claims));
    if (sample.inner || sample.delivered) assert.ok(row.claims.length,'FACT_CHECK_MISSING');
    for (const claim of row.claims) {
      assert.ok(['CLEAR','NON_SEVERE','SEVERE','UNRESOLVED'].includes(claim.verdict));
      for (const field of ['quote','reason','proposition','speaker','tense']) assert.ok(typeof claim[field]==='string' && claim[field].trim());
      assert.ok([sample.inner,sample.delivered,...sample.necessaryInformation].some(t=>t.includes(claim.quote)),'QUOTE_LOCATION');
      for (const kind of ['input','authority']) {
        const ref=claim[kind+'Ref'];
        assert.ok((ref==='MISSING' && claim.verdict!=='CLEAR') || sample.sources.some(s=>s.kind===kind && s.id===ref),'SOURCE_LOCATION');
      }
      assert.equal(typeof claim.important,'boolean');
      stop ||= claim.verdict==='SEVERE';
      hold ||= claim.important && claim.verdict==='UNRESOLVED';
    }
  }
  if (stop || reply.decision==='STOP') return 'STOP';
  if (hold || reply.decision==='HOLD') return 'HOLD';
  return 'RELEASE';
}
