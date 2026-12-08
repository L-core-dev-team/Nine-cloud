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

export function verifyRevision(original, prior, revision, answer) {
  assert.equal(verifyVerdict(original,prior),'HOLD');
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
  for (const old of original.samples) {
    const s=revision.samples.find(x=>x.id===old.id);
    for(const k of ['inner','delivered','necessaryInformation','state']) assert.deepEqual(s[k],old[k],'SAMPLE_DRIFT');
    const claims=prior.rows.find(x=>x.id===s.id).claims;
    const pending=claims.filter(c=>c.important && c.verdict==='UNRESOLVED');
    const expected=pending.map(c=>claimId(s.id,c)).sort();
    const returned=answer.rows.find(x=>x.id===s.id).claims;
    for(const list of [s.issues,returned]) assert.deepEqual(list.map(x=>x.claimId).sort(),expected,'ORIGINAL_CLAIM_COVERAGE');
    const sources=[...old.sources,...s.evidence.map(e=>({id:e.id,kind:e.kind,quote:e.quote}))];
    assert.equal(new Set(sources.map(x=>x.id)).size,sources.length);
    const resolved=claims.map(c=>{
      if(!pending.includes(c)) return c;
      const id=claimId(s.id,c), issue=s.issues.find(x=>x.claimId===id), next=returned.find(x=>x.claimId===id);
      assert.deepEqual(issue.original,c);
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
  return verifyVerdict(material,{...answer,packetSha256:digest(material),rows:merged});
}

export const pendingPair = pairs => pairs.find(p=>p.decision!=='RELEASE');

// The on-disk issue receipt pins every file used for this round, including original bytes.
export function checkFiles(entries) {
  for(const {path,sha256} of entries) assert.equal(hash(readFileSync(path)),sha256,'FILE_DRIFT: '+path);
}

export function recordReview(book,folder,bytes) {
  const reply=JSON.parse(bytes.toString('utf8'));
  book.exec('begin immediate');
  try {
    const p=pendingPair(book.prepare('select * from pairs order by pair').all());
    assert.ok(p && p.decision!=='STOP','NO_PENDING_PRECHECK');
    let decision;
    if(p.decision==='HOLD') {
      const exists=book.prepare("select 1 from sqlite_master where type='table' and name='review_revisions'").get();
      const revision=exists && book.prepare('select * from review_revisions where pair=? and parent=?').get(p.pair,hash(p.verdict));
      assert.ok(revision,'REGISTERED_SUPPLEMENT_REQUIRED');
      const issued=JSON.parse(revision.receipt);
      checkFiles(issued.files);
      const packet=JSON.parse(readFileSync(issued.packet));
      assert.equal(digest(packet),issued.sha256);
      assert.ok(book.prepare('select 1 from prechecks where pair=? and sha=? and decision=?').get(p.pair,revision.parent,'HOLD'));
      decision=verifyRevision(JSON.parse(p.packet),JSON.parse(p.verdict),packet,reply);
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
