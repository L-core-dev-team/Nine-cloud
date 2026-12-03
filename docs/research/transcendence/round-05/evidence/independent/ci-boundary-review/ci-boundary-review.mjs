import assert from 'node:assert/strict';
import {spawnSync, execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync} from 'node:fs';
import {resolve, dirname, isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';

const [root, out, pgBin] = process.argv.slice(2);
assert.ok([root,out,pgBin].every(path => isAbsolute(path ?? '')));
assert.notEqual(process.env.NODE_ENV, 'production');
mkdirSync(out);
const here = dirname(import.meta.filename);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const paths = ['tests/e2e/t1-admission.mjs','scripts/build/t1-authority-ci.mjs','.github/workflows/ci.yml',
  'apps/api/dist/index.js','apps/api/dist/services/transcendence-r03-identity.js',
  'apps/api/dist/services/transcendence-r05-identity.js',
  'docs/research/transcendence/round-05/evidence/backend/ci-boundary/t1-owned-boundary.mjs'];
const snapshot = () => Object.fromEntries(paths.map(path => [path, hash(readFileSync(resolve(root,path)))]));
const before = snapshot();
const git = (...args) => execFileSync('git', args, {cwd: root, encoding: 'utf8'}).trim();
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(PATH|HOME|TMPDIR|TMP|TEMP|LD_LIBRARY_PATH)$/i.test(key)));
const result = {format:'r05-independent-ci-boundary-review-v1', agent:'/root/r05_independent',
  startedAt:new Date().toISOString(), status:'RUNNING', mainHead:git('rev-parse','HEAD'),
  mainTree:git('rev-parse','HEAD^{tree}'), initialStatus:git('status','--porcelain=v1'), sourceBefore:before,
  limitations:['Real owned PostgreSQL and real API processes; this is not a historical preview browser positive run.',
    'No production or paid-model execution. The R03 mode is exercised as a wrong-scope refusal against the R05 host; old R03-host positive compatibility is not rerun.',
    'The default components-only mode is intentionally not counted as a boundary pass.'], cases:[]};
const ownedPath = paths.at(-1);
const ownedText = readFileSync(resolve(root,ownedPath),'utf8');
const needle = "await run(process.execPath, ['scripts/build/t1-authority-ci.mjs'], {";
assert.equal(ownedText.split(needle).length, 2);
const observedText = ownedText.replace(needle,
  "await run(process.execPath, ['--import', " + JSON.stringify(resolve(here,'observe-t1-host-processes.mjs')) + ", 'scripts/build/t1-authority-ci.mjs'], {");
const observedPath = resolve(out,'owned-fixture-observed.mjs');
writeFileSync(observedPath, observedText);
result.instrumentation = {originalFixtureSha256:before[ownedPath], observedFixtureSha256:hash(observedText),
  observerSha256:hash(readFileSync(resolve(here,'observe-t1-host-processes.mjs'))),
  change:'Only add --import of a pass-through spawn observer to the existing owned-fixture CLI invocation.'};
function runOwned(mode) {
  const folder = resolve(out,mode);
  const args = [observedPath,root,folder,mode];
  const child = spawnSync(process.execPath,args,{cwd:root,
    env:{...env,NODE_ENV:'test',JIUXIAO_TEST_PG_BIN:pgBin},encoding:'utf8',timeout:180000,maxBuffer:4_000_000});
  writeFileSync(resolve(out,mode+'-invocation.log'),(child.stdout??'')+(child.stderr??''));
  return {child,folder,report:JSON.parse(readFileSync(resolve(folder,'result.json'),'utf8')),
    observation:JSON.parse(readFileSync(resolve(folder,'host-observation.json'),'utf8')),command:[process.execPath,...args]};
}
try {
  const identity = (await import(pathToFileURL(resolve(root,'apps/api/dist/services/transcendence-r05-identity.js')).href)).TRANSCENDENCE_R05_ENGINEERING_IDENTITY;
  const positive = runOwned('r05-boundary');
  assert.equal(positive.child.status,0); assert.equal(positive.report.status,'PASS');
  assert.equal(positive.report.cleanup.ownedClusterRemoved,true);
  assert.equal(existsSync(positive.report.cleanup.directory),false);
  const evidence = JSON.parse(readFileSync(resolve(positive.folder,'admission/r05-admission-boundary.json'),'utf8'));
  assert.equal(evidence.scope,'R05_T1_ADMISSION_BOUNDARY'); assert.equal(evidence.mode,'r05-boundary');
  for (const [key,value] of Object.entries(identity)) assert.equal(evidence.source.engineeringCandidate[key],value);
  assert.equal(evidence.preFenceControl.status,'PASS'); assert.equal(evidence.preFenceControl.revision,1);
  assert.equal(evidence.preFenceControl.retainedNarrative,'received'); assert.equal(evidence.modelCalls,0);
  assert.deepEqual(evidence.negative,[
    {label:'ordinary engineering review with T1',diagnostic:'NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED'},
    {label:'v1.2 with T1',diagnostic:'NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED'},
    {label:'historical host approval on the R05 tree',diagnostic:'PREVIEW_RULE_SEMANTIC_MISMATCH'},
  ]);
  assert.equal(evidence.rejectedHostRowCounts.unchanged,true);
  assert.deepEqual(evidence.rejectedHostRowCounts.before,evidence.rejectedHostRowCounts.after);
  assert.ok(evidence.rejectedHostRowCounts.before.saves>0&&evidence.rejectedHostRowCounts.before.receipts>0);
  assert.equal(evidence.rejectedHostRowCounts.after.ownership,0);
  assert.equal(evidence.rejectedHostRowCounts.after.generations,0);
  assert.equal(evidence.historicalPreviewBrowser.status,'NOT_RUN_ON_R05');
  assert.equal(existsSync(resolve(positive.folder,'admission/normal-admission.json')),false);
  assert.equal(existsSync(resolve(positive.folder,'admission/r03-admission-boundary.json')),false);
  const hosts=positive.observation.records;
  assert.equal(hosts.length,4);
  assert.equal(hosts[0].loadedCandidate.scope,identity.scope);
  assert.deepEqual(hosts.slice(1).map(row=>row.diagnostic),evidence.negative.map(row=>row.diagnostic));
  assert.ok(hosts.slice(1).every(row=>row.exitCode===1));
  assert.equal(hosts[1].flags.JIUXIAO_RELEASE_CHANNEL,'');
  assert.equal(hosts[2].flags.JIUXIAO_PROLOGUE_V12_REVIEW,'true');
  assert.equal(hosts[3].flags.JIUXIAO_RELEASE_CHANNEL,'preview-1');
  result.cases.push({name:'R05 real guest/action/story then three actual rejected hosts',status:'PASS',
    command:positive.command,actualApiProcesses:hosts.length,hostRefusals:3,rowCounts:evidence.rejectedHostRowCounts.after,
    cleanupVerified:true,historicalPreviewBrowser:'NOT_RUN_ON_R05'});

  const mismatch=runOwned('r03-boundary');
  assert.equal(mismatch.child.status,1); assert.equal(mismatch.report.status,'FAIL');
  assert.equal(mismatch.report.cleanup.ownedClusterRemoved,true);
  assert.equal(existsSync(mismatch.report.cleanup.directory),false);
  const errorText=(mismatch.child.stdout??'')+(mismatch.child.stderr??'');
  assert.match(errorText,/ERR_ASSERTION/);assert.match(errorText,/transcendence-r05-unified-runtime/);
  assert.match(errorText,/transcendence-r03-integrated-runtime/);assert.match(errorText,/beforeInstall/);
  assert.equal(existsSync(resolve(mismatch.folder,'admission/r03-admission-boundary.json')),false);
  assert.equal(existsSync(resolve(mismatch.folder,'admission/r05-admission-boundary.json')),false);
  assert.equal(mismatch.observation.records.length,1);
  assert.equal(mismatch.observation.records[0].loadedCandidate.scope,identity.scope);
  result.cases.push({name:'Explicit R03 mode cannot silently accept the R05 host',status:'PASS',
    command:mismatch.command,fixtureActualStatus:'FAIL',fixtureExitCode:1,reason:'Expected strict beforeInstall scope mismatch',cleanupVerified:true});

  const cli = resolve(root,'scripts/build/t1-authority-ci.mjs');
  const guards=[
    ['r03+r05',{T1_ADMISSION_R03_BOUNDARY:'true',T1_ADMISSION_R05_BOUNDARY:'true'},'T1_ADMISSION_MODES_EXCLUSIVE'],
    ['browser+r05',{T1_ADMISSION_BROWSER:'true',T1_ADMISSION_R05_BOUNDARY:'true'},'T1_ADMISSION_MODES_EXCLUSIVE'],
    ['browser+r03',{T1_ADMISSION_BROWSER:'true',T1_ADMISSION_R03_BOUNDARY:'true'},'T1_ADMISSION_MODES_EXCLUSIVE'],
    ['r05-production',{NODE_ENV:'production',T1_ADMISSION_R05_BOUNDARY:'true'},'T1_R05_TEST_CONTEXT_REQUIRED'],
    ['r03-production',{NODE_ENV:'production',T1_ADMISSION_R03_BOUNDARY:'true'},'T1_R03_TEST_CONTEXT_REQUIRED'],
    ['mistyped-new-flag',{T1_ADMISSION_R05_BOUNDARY:'TRUE'},'T1_R05_ADMISSION_FLAG_INVALID'],
  ];
  const checks=[];
  for(const [name,flags,diagnostic] of guards){
    const child=spawnSync(process.execPath,[cli],{cwd:root,env:{...env,NODE_ENV:'test',
      TEST_DATABASE_URL:'postgresql://postgres@127.0.0.1:1/jiuxiao_test',T1_DEDICATED_LOCAL_CLUSTER:'true',...flags},
      encoding:'utf8',timeout:5000,maxBuffer:100_000});
    assert.equal(child.status,1); assert.match(child.stderr,new RegExp('Error: '+diagnostic));
    assert.doesNotMatch(child.stderr,/ECONNREFUSED/);
    checks.push({name,status:'PASS',diagnostic,exitCode:child.status});
  }
  result.cases.push({name:'Actual CLI mode and production guards',status:'PASS',checks});

  const {openAdmissionCheck}=await import(pathToFileURL(resolve(root,'tests/e2e/t1-admission.mjs')).href);
  const guardDir=resolve(out,'must-not-be-created');
  await assert.rejects(openAdmissionCheck(root,guardDir,null,guardDir,root,'r04-boundary'),/Unknown T1 admission mode/);
  await assert.rejects(openAdmissionCheck(root,guardDir,null,guardDir,root+'-other','r05-boundary'),/R05 boundary controls must exercise this same source tree/);
  await assert.rejects(openAdmissionCheck(root,guardDir,null,guardDir,root+'-other','r03-boundary'),/R03 boundary controls must exercise this same source tree/);
  assert.equal(existsSync(guardDir),false);
  result.cases.push({name:'Actual helper rejects unknown mode and cross-tree roots before opening resources',status:'PASS',checks:3});

  assert.equal(result.cases.length,4);
  result.status='PASS';
}catch(error){result.status='FAIL';result.error={name:error.name,message:error.message};throw error;}
finally{
  result.sourceAfter=snapshot();result.sourcesStable=JSON.stringify(before)===JSON.stringify(result.sourceAfter);
  if(!result.sourcesStable)result.status='FAIL';
  result.finalHead=git('rev-parse','HEAD');result.completedAt=new Date().toISOString();
  writeFileSync(resolve(out,'review.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({status:result.status,independentGroups:result.cases.length,sourcesStable:result.sourcesStable}));
  if(result.status!=='PASS')process.exitCode=1;
}
