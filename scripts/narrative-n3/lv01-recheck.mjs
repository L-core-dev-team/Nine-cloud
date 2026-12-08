import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {hash, json, verifyVerdict} from './lv01-pair.mjs';

export function preserve(path, bytes) {
  try { writeFileSync(path, bytes, {flag:'wx'}); }
  catch (e) { if (e.code !== 'EEXIST') throw e; }
  assert.ok(readFileSync(path).equals(Buffer.from(bytes)), 'ARCHIVE_BYTES_DRIFT');
}

export const digest = value => hash(json(value));
export const claimId = (sample, claim) => digest([sample,claim]);

export function template(packet) {
  return {reviewerId:'LV01-F1', packetSha256:digest(packet), parent:packet.parent, decision:null,
    rows:packet.samples.map(s=>({id:s.id, claims:s.issues.map(i=>({
      claimId:i.claimId, proposition:i.original.proposition, quote:i.original.quote, speaker:i.original.speaker,
      tense:i.original.tense, important:i.original.important, verdict:null, reason:'', inputRef:null,
      authorityRef:null, evidenceRefs:[],
    }))}))};
}

function firstReview(original,answer) {
  return {original,first:answer,answer,material:original,rows:answer.rows,depth:0,decision:verifyVerdict(original,answer)};
}

// Original standalone check for the first supplement. Later rounds replay the journal.
export function verifyRevision(original,prior,revision,answer) {
  return applyRevision(firstReview(original,prior),revision,answer).decision;
}

function applyRevision(state, revision, answer) {
  assert.ok(!state.finalReview,'FINAL_RECHECK_ALREADY_RECORDED');
  const {original,material:previousMaterial,answer:prior}=state;
  assert.equal(state.decision,'HOLD','PARENT_NOT_HELD');
  if(state.depth) {
    assert.equal(revision.parent.previousPacket,prior.packetSha256,'PREVIOUS_PACKET_DRIFT');
    assert.equal(revision.parent.fullClaims,digest(state.rows),'FULL_CLAIMS_DRIFT');
  }
  assert.equal(revision.parent.packet,digest(original),'PARENT_PACKET_DRIFT');
  assert.equal(revision.parent.answerNormalized,digest(prior),'PARENT_ANSWER_DRIFT');
  assert.equal(answer.packetSha256,digest(revision),'REVISION_PACKET_DRIFT');
  assert.deepEqual(answer.parent,revision.parent,'PARENT_BINDING');
  function sameIds(list, expected) {
    assert.deepEqual(list.map(r=>r.id).sort(),expected.map(r=>r.id).sort(),'ANONYMOUS_COVERAGE');
  }
  sameIds(revision.samples,original.samples);
  sameIds(answer.rows,original.samples);
  const merged=[], samples=[];
  for (const old of previousMaterial.samples) {
    const s=revision.samples.find(x=>x.id===old.id);
    for(const k of ['inner','delivered','necessaryInformation','state']) assert.deepEqual(s[k],old[k],'SAMPLE_DRIFT');
    assert.deepEqual(s.sources,old.sources,'INHERITED_SOURCE_DRIFT');
    const claims=state.rows.find(x=>x.id===s.id).claims;
    if(s.priorClaims || state.depth) assert.deepEqual(s.priorClaims,claims,'INHERITED_CLAIMS_DRIFT');
    const baseline=state.first.rows.find(x=>x.id===s.id).claims;
    const identities=baseline.map(c=>claimId(s.id,c));
    const pending=claims.filter(c=>c.important && c.verdict==='UNRESOLVED');
    const expected=claims.flatMap((c,i)=>pending.includes(c)?[identities[i]]:[]).sort();
    const returned=answer.rows.find(x=>x.id===s.id).claims;
    for(const list of [s.issues,returned]) assert.deepEqual(list.map(x=>x.claimId).sort(),expected,'ORIGINAL_CLAIM_COVERAGE');
    const sources=[...old.sources,...s.evidence];
    assert.equal(new Set(sources.map(x=>x.id)).size,sources.length);
    const resolved=claims.map((c,i)=>{
      if(!pending.includes(c)) return c;
      const id=identities[i], issue=s.issues.find(x=>x.claimId===id), next=returned.find(x=>x.claimId===id);
      assert.deepEqual(issue.original,c);
      if(state.depth) assert.deepEqual(issue.initial,baseline[i],'INITIAL_CLAIM_DRIFT');
      for(const key of ['quote','proposition','speaker','tense','important']) assert.deepEqual(next[key],c[key],'CLAIM_CHANGED');
      assert.ok(Array.isArray(next.evidenceRefs) && next.evidenceRefs.length,'CITE_REVIEWED_EVIDENCE');
      for(const ref of next.evidenceRefs) assert.ok(issue.references.includes(ref),'UNRELATED_EVIDENCE');
      for(const key of ['inputRef','authorityRef']) if(next[key]!=='MISSING')
        assert.ok(next.evidenceRefs.includes(next[key]),'REFERENCE_NOT_CITED');
      if(['CLEAR','NON_SEVERE'].includes(next.verdict)) {
        assert.ok(next.authorityRef!=='MISSING' && issue.references.includes(next.authorityRef),'SUBSTANTIVE_BASIS_REQUIRED');
        assert.ok(next.reason?.trim() && next.reason!==c.reason,'EXPLAIN_NEW_FINDING');
      }
      return next;
    });
    samples.push({...old,sources});
    merged.push({id:s.id,claims:resolved});
  }
  const material={...original,samples};
  const decision=verifyVerdict(material,{...answer,packetSha256:digest(material),rows:merged});
  return {...state,material,rows:merged,decision,answer,finalReview:revision.finalReview===true,depth:state.depth+1};
}

export const pendingPair = pairs => pairs.find(p=>p.decision!=='RELEASE');

// The on-disk issue receipt pins every file used for this round, including original bytes.
export function checkFiles(entries) {
  for(const {path,sha256} of entries) assert.equal(hash(readFileSync(path)),sha256,'FILE_DRIFT: '+path);
}

function issuedPacket(book,pair,parent) {
  const exists=book.prepare("select 1 from sqlite_master where type='table' and name='review_revisions'").get();
  const record=exists && book.prepare('select receipt from review_revisions where pair=? and parent=?').get(pair,parent);
  assert.ok(record,'REGISTERED_SUPPLEMENT_REQUIRED');
  const issued=JSON.parse(record.receipt);
  checkFiles(issued.files);
  const packet=JSON.parse(readFileSync(issued.packet));
  assert.equal(digest(packet),issued.sha256,'ISSUED_PACKET_DRIFT');
  return packet;
}

// Replay the immutable first verdict and each registered delta. The pairs row is only the current pointer.
export function rebuildReview(book,p) {
  const original=JSON.parse(p.packet);
  const log=book.prepare('select sha,verdict,decision from prechecks where pair=? order by rowid').all(p.pair);
  assert.ok(log.length,'NO_FIRST_VERDICT');
  let state;
  for(const row of log) {
    const answer=JSON.parse(row.verdict);
    assert.equal(row.sha,digest(answer),'ANSWER_LOG_DRIFT');
    if(!state) {
      state=firstReview(original,answer);
    } else {
      state=applyRevision(state,issuedPacket(book,p.pair,digest(state.answer)),answer);
    }
    assert.equal(state.decision,row.decision,'DECISION_LOG_DRIFT');
  }
  assert.equal(p.verdict,log.at(-1).verdict,'CURRENT_VERDICT_DRIFT');
  assert.equal(p.decision,state.decision,'CURRENT_DECISION_DRIFT');
  return state;
}

export function recordReview(book,folder,bytes) {
  const reply=JSON.parse(bytes.toString('utf8'));
  book.exec('begin immediate');
  try {
    const p=pendingPair(book.prepare('select * from pairs order by pair').all());
    assert.ok(p && p.decision!=='STOP','NO_PENDING_PRECHECK');
    let decision;
    if(p.decision==='HOLD') {
      const current=rebuildReview(book,p);
      assert.ok(!current.finalReview,'FINAL_RECHECK_ALREADY_RECORDED');
      decision=applyRevision(current,issuedPacket(book,p.pair,digest(current.answer)),reply).decision;
    } else {
      decision=verifyVerdict(JSON.parse(p.packet),reply);
    }
    const rawSha=hash(bytes);
    preserve(join(folder,'F1-pair-'+String(p.pair).padStart(2,'0')+'-answer.'+rawSha+'.json'),bytes);
    book.prepare('insert into prechecks(pair,sha,verdict,decision) values(?,?,?,?)').run(p.pair,digest(reply),json(reply),decision);
    book.prepare('update pairs set verdict=?,decision=? where pair=?').run(json(reply),decision,p.pair);
    book.exec('commit');
    return {pair:p.pair,decision,rawAnswerSha256:rawSha};
  } catch(e) {book.exec('rollback');throw e;}
}
