#!/usr/bin/env node
/** Independent loader boundary checks using actual compiled loader/providers.
 * Filesystem barriers return actual bytes; product code is never replaced.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import fs from 'node:fs';
import {mkdtemp,mkdir,writeFile,unlink,symlink} from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {isAbsolute,resolve,dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const [root,output,genesisRoot,visualRoot]=process.argv.slice(2);
for(const path of[root,output,genesisRoot,visualRoot])assert.ok(isAbsolute(path??''));
assert.equal(process.env.NODE_ENV,'test');
const load=path=>import(pathToFileURL(resolve(root,path)).href);
const {loadExperienceProviders}=await load('apps/api/dist/services/experience-providers.js');
const {EXPERIENCE_PROVIDER_PINS:pins}=await load('apps/api/dist/services/experience-provider-pins.js');
const sources={genesis:readFileSync(resolve(genesisRoot,pins.genesis.file)),visual:readFileSync(resolve(visualRoot,pins.visual.file))};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const tracked=['apps/api/src/services/experience-providers.ts','apps/api/src/services/experience-provider-pins.ts'];
const fingerprint=()=>Object.fromEntries(tracked.flatMap(path=>[path,path.replace('/src/','/dist/').replace(/\.ts$/,'.js')]).map(path=>[path,hash(readFileSync(resolve(root,path)))]));
const core=JSON.parse(readFileSync(resolve(dirname(output),'fixture-r2-blocked-experience.json'),'utf8'));delete core.integrations;
const report={agent:'/root/r05_independent',role:'NONIMPLEMENTING_ADVERSARY',level:'ACTUAL_COMPILED_LOADER_WITH_REAL_FILES_AND_DECLARED_FILESYSTEM_SCHEDULE_BARRIER',
 startedAt:new Date().toISOString(),head:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
 testSha256:hash(readFileSync(import.meta.filename)),providerHashes:Object.fromEntries(Object.entries(sources).map(([key,value])=>[key,hash(value)])),sourceBefore:fingerprint(),cases:[],
 limitations:['Uses a previously independently captured synthetic-account public frame; no browser/cookie authentication or production startup claim.',
 'The race changes an owned temporary module file after actual readFile completes but before its verified bytes are imported.',
 'Tests a trusted pinned-module loader, not sandboxing of arbitrary third-party JavaScript.']};
async function scenario(name,run){const e={name,status:'RUNNING'};report.cases.push(e);try{await run(e);e.status='PASS';}catch(error){e.status='FAIL';e.failure={name:error.name,message:error.message};}console.log(JSON.stringify(e));}
async function stage(label){const base=await mkdtemp(join(dirname(output),'loader-'+label+'-'));const roots={genesis:join(base,'genesis'),visual:join(base,'visual')};
 for(const kind of['genesis','visual']){const path=resolve(roots[kind],pins[kind].file);await mkdir(dirname(path),{recursive:true});await writeFile(path,sources[kind]);}
 return {base,roots,env:{NODE_ENV:'test',JIUXIAO_R05_GENESIS_ROOT:roots.genesis,JIUXIAO_R05_YINGJIE_ROOT:roots.visual}};}
try{
 for(const kind of['genesis','visual'])assert.equal(hash(sources[kind]),pins[kind].sha256,'Provider bytes do not match the real compiled pin');
 await scenario('L1 disabled, partial, relative and production configuration boundaries are explicit',async e=>{
  assert.equal(await loadExperienceProviders({NODE_ENV:'test'}),undefined);
  await assert.rejects(()=>loadExperienceProviders({NODE_ENV:'test',JIUXIAO_R05_GENESIS_ROOT:genesisRoot}),/R05_PROVIDERS_BOTH_REQUIRED/);
  await assert.rejects(()=>loadExperienceProviders({NODE_ENV:'test',JIUXIAO_R05_GENESIS_ROOT:'relative-path',JIUXIAO_R05_YINGJIE_ROOT:visualRoot}),/R05_PROVIDER_LOCAL_ROOT_REQUIRED/);
  await assert.rejects(()=>loadExperienceProviders({NODE_ENV:'production',JIUXIAO_R05_GENESIS_ROOT:genesisRoot,JIUXIAO_R05_YINGJIE_ROOT:visualRoot}),/R05_PROVIDERS_NONPRODUCTION_ONLY/);
  e.observed=['disabled returns undefined','partial rejects','relative rejects','production rejects'];
 });
 await scenario('L2 both reviewed repositories really load and return a detached bounded same-scope projection',async e=>{
  const before=JSON.stringify(core),decorate=await loadExperienceProviders({NODE_ENV:'test',JIUXIAO_R05_GENESIS_ROOT:genesisRoot,JIUXIAO_R05_YINGJIE_ROOT:visualRoot});
  const result=decorate(core);assert.equal(JSON.stringify(core),before);
  for(const kind of['genesis','visual']){assert.equal(result[kind].sourceRevision,core.revision);assert.deepEqual(result[kind].identity,core.identity);
   assert.equal(result[kind].providerVersion,pins[kind].version);assert.ok(Buffer.byteLength(JSON.stringify(result[kind]))<=pins[kind].budget);}
  assert.equal(result.visual.eligible,true);e.observed={revision:core.revision,genesisBytes:Buffer.byteLength(JSON.stringify(result.genesis)),visualBytes:Buffer.byteLength(JSON.stringify(result.visual)),inputUnchanged:true};
 });
 await scenario('L3 changed source is rejected before even a harmless module side effect can execute',async e=>{
  const f=await stage('tamper'),path=resolve(f.roots.genesis,pins.genesis.file);
  await writeFile(path,Buffer.concat([sources.genesis,Buffer.from('\nglobalThis.__r05IndependentPoisonExecuted=true;\n')]));
  delete globalThis.__r05IndependentPoisonExecuted;
  await assert.rejects(()=>loadExperienceProviders(f.env),/R05_PROVIDER_SOURCE_MISMATCH/);
  assert.equal(globalThis.__r05IndependentPoisonExecuted,undefined);e.moduleExecuted=false;
 });
 await scenario('L4 a byte-identical module symlink outside its configured repository is refused',async e=>{
  const f=await stage('symlink'),path=resolve(f.roots.genesis,pins.genesis.file);
  await unlink(path);await symlink(resolve(genesisRoot,pins.genesis.file),path);
  await assert.rejects(()=>loadExperienceProviders(f.env),/R05_PROVIDER_PATH_ESCAPE/);e.observed='R05_PROVIDER_PATH_ESCAPE';
 });
 await scenario('L5 actual post-read file replacement cannot change executed code; a later fresh load notices replacement',async e=>{
  const f=await stage('race'),path=resolve(f.roots.genesis,pins.genesis.file),originalRead=fs.promises.readFile;let triggered=false;
  const poisoned=Buffer.concat([sources.genesis,Buffer.from('\nglobalThis.__r05IndependentPoisonExecuted=true;\n')]);
  delete globalThis.__r05IndependentPoisonExecuted;
  fs.promises.readFile=async function(input,...args){const bytes=await originalRead.call(this,input,...args);
   if(!triggered&&String(input)===path){triggered=true;await writeFile(path,poisoned);}return bytes;};
  syncBuiltinESMExports();let decorate;
  try{decorate=await loadExperienceProviders(f.env);}finally{fs.promises.readFile=originalRead;syncBuiltinESMExports();}
  assert.equal(triggered,true,'Filesystem scheduling hook was not exercised');
  assert.equal(hash(readFileSync(path)),hash(poisoned));assert.equal(globalThis.__r05IndependentPoisonExecuted,undefined);
  const result=decorate(core);assert.equal(result.visual.eligible,true);assert.equal(result.genesis.sourceRevision,2);
  await assert.rejects(()=>loadExperienceProviders(f.env),/R05_PROVIDER_SOURCE_MISMATCH/);
  e.observed={actualFileRead:true,replacedBeforeImport:true,uncheckedCodeExecuted:false,verifiedProviderStillWorks:true,freshLoad:'R05_PROVIDER_SOURCE_MISMATCH'};
 });
}catch(error){report.setupError={name:error.name,message:error.message};throw error;}finally{
 report.sourceAfter=fingerprint();report.sourceStable=JSON.stringify(report.sourceBefore)===JSON.stringify(report.sourceAfter);
 report.status=report.setupError?'SETUP_FAILED':report.sourceStable&&report.cases.length===5&&report.cases.every(e=>e.status==='PASS')?'PASS':'FAIL';report.completedAt=new Date().toISOString();
 writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,pass:report.cases.filter(e=>e.status==='PASS').length,fail:report.cases.filter(e=>e.status==='FAIL').length,sourceStable:report.sourceStable}));
 if(report.status!=='PASS')process.exitCode=1;
}
