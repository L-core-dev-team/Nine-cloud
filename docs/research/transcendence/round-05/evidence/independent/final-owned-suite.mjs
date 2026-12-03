#!/usr/bin/env node
/** Run from the existing owned-Postgres harness after a concrete code checkpoint.
 * Does not edit/build product files; preserves the six frozen independent probes.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync,mkdirSync,existsSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {dirname,isAbsolute,relative,resolve} from 'node:path';
const [root,out,genesisRoot,visualRoot,expectedHead]=process.argv.slice(2);
for(const path of[root,out,genesisRoot,visualRoot])assert.ok(isAbsolute(path??''),'Absolute paths required');
assert.match(expectedHead??'',/^[a-f0-9]{40}$/,'A fixed main code commit is required');
assert.equal(process.env.NODE_ENV,'test');
const db=new URL(process.env.TEST_DATABASE_URL??'invalid:');
assert.ok(['postgres:','postgresql:'].includes(db.protocol));assert.ok(['localhost','127.0.0.1','[::1]'].includes(db.hostname));
assert.match(db.pathname,/^\/jiuxiao_test(?:_[a-z0-9-]+)?$/i);assert.equal(db.hash+db.search,'');
const git=(path,args)=>execFileSync('git',args,{cwd:path,encoding:'utf8'}).trim();
const hash=value=>createHash('sha256').update(value).digest('hex');
const here=dirname(import.meta.filename),head=git(root,['rev-parse','HEAD']);
assert.equal(head,expectedHead,'The repository HEAD changed after the supplied code checkpoint');
assert.equal(git(root,['diff','HEAD','--name-only','--','apps/api/src','apps/web/src','packages']), '', 'Product source differs from the fixed checkpoint');
assert.equal(git(root,['ls-files','--others','--exclude-standard','--','apps/api/src','apps/web/src','packages']), '', 'Uncommitted product source exists outside the checkpoint');
mkdirSync(out,{recursive:true});assert.equal(existsSync(resolve(out,'suite-manifest.json')),false,'Preserve the prior run; use a new result directory');
const metadata={
 agent:'/root/r05_independent',role:'NONIMPLEMENTING_ADVERSARY',startedAt:new Date().toISOString(),status:'RUNNING',node:process.version,
 main:{head,tree:git(root,['rev-parse','HEAD^{tree}']),worktreeStatus:git(root,['status','--porcelain','--untracked-files=all'])},
 genesis:{head:git(genesisRoot,['rev-parse','HEAD']),tree:git(genesisRoot,['rev-parse','HEAD^{tree}']),entrySha256:hash(readFileSync(resolve(genesisRoot,'packages/runtime-r05/index.mjs')))},
 visual:{head:git(visualRoot,['rev-parse','HEAD']),tree:git(visualRoot,['rev-parse','HEAD^{tree}']),entrySha256:hash(readFileSync(resolve(visualRoot,'packages/runtime-r05/index.mjs')))},
 suiteScriptSha256:hash(readFileSync(import.meta.filename)),components:[],
 limitations:['Owned PostgreSQL, actual rules/services/HTTP, with a declared synthetic owner resolver; this is not the browser/cookie login run.',
  'The hidden-state matrix contains declared schema-valid counterfactuals, not a universal noninterference proof.',
  'The large-text case is a deterministic size fixture; no paid model, production or artistic superiority claim.',
  'The visual case executes real providers over actual HTTP frames; no pixel/image-decoding claim by this agent.',
  'The 17 cases are not added to implementation-authored tests; nested pairs and rejected wire variants are not counted as independent suites.']};
function pathsUnder(directory){const out=[];for(const row of readdirSync(directory,{withFileTypes:true})){const path=resolve(directory,row.name);if(row.isDirectory())out.push(...pathsUnder(path));else if(row.isFile())out.push(path);}return out;}
function runtimeManifest(){
 const folders=['apps/api/src','apps/api/dist','packages/contracts/src','packages/contracts/dist','packages/content/src','packages/content/dist',
  'packages/domain/src','packages/domain/dist','packages/scene/src','packages/scene/dist'];
 const files=folders.flatMap(folder=>pathsUnder(resolve(root,folder))).filter(path=>/\.(?:js|mjs|ts|json)$/.test(path)&&!path.endsWith('.js.map'));
 for(const path of['package.json','pnpm-lock.yaml','apps/api/package.json','packages/contracts/package.json','packages/content/package.json','packages/domain/package.json','packages/scene/package.json'])files.push(resolve(root,path));
 const rows=Object.fromEntries([...new Set(files)].sort().map(path=>[relative(root,path),hash(readFileSync(path))]));
 return {sha256:hash(JSON.stringify(rows)),files:rows};
}
const before=runtimeManifest();writeFileSync(resolve(out,'runtime-files-before.json'),JSON.stringify(before,null,2)+'\n');
metadata.runtimeBefore={sha256:before.sha256,fileCount:Object.keys(before.files).length};
const genesisEntry=resolve(genesisRoot,'packages/runtime-r05/index.mjs'),visualEntry=resolve(visualRoot,'packages/runtime-r05/index.mjs');
const definitions=[
 ['atomic', 'atomic-read-adversaries-v2.mjs', 2, []],
 ['budget', 'experience-budget-adversary.mjs', 1, [genesisEntry]],
 ['cross-runtime', 'cross-runtime-adversaries-v2.mjs', 6, [genesisEntry]],
 ['host-public-boundary', 'host-public-boundary-adversaries.mjs', 2, []],
 ['three-repo-visual', 'three-repo-visual-adversary.mjs', 1, [genesisEntry,visualEntry]],
 ['provider-loader', 'provider-loader-adversaries.mjs', 5, [genesisRoot,visualRoot]],
];
try{
 for(const [name,script,count,extras]of definitions){
  const scriptPath=resolve(here,script),resultPath=resolve(out,name+'.json');
  const sha=hash(readFileSync(scriptPath));
  const args=[scriptPath,root,resultPath,...extras];
  const child=spawnSync(process.execPath,args,{cwd:root,env:process.env,encoding:'utf8',timeout:60000,maxBuffer:2_000_000});
  writeFileSync(resolve(out,name+'.log'),(child.stdout??'')+(child.stderr??''));
  let result;try{result=JSON.parse(readFileSync(resultPath,'utf8'));}catch{}
  const component={name,script,scriptSha256:sha,argv:[process.execPath,...args],expectedCases:count,
   exitCode:child.status,signal:child.signal,error:child.error?.message??null,
   status:child.status===0&&result?.status==='PASS'&&result?.cases?.length===count&&result.cases.every(test=>test.status==='PASS')?'PASS':'FAIL',
   pass:result?.cases?.filter(test=>test.status==='PASS').length??0,fail:result?.cases?.filter(test=>test.status==='FAIL').length??0,
   sourceStable:result?.sourceStable??false,scriptUnchanged:hash(readFileSync(scriptPath))===sha};
  metadata.components.push(component);console.log(JSON.stringify(component));
 }
}catch(error){metadata.setupError={name:error.name,message:error.message};throw error;}finally{
 const after=runtimeManifest();writeFileSync(resolve(out,'runtime-files-after.json'),JSON.stringify(after,null,2)+'\n');
 metadata.runtimeAfter={sha256:after.sha256,fileCount:Object.keys(after.files).length};metadata.runtimeStable=before.sha256===after.sha256;
 metadata.finalHead=git(root,['rev-parse','HEAD']);
 metadata.providersStable=metadata.genesis.entrySha256===hash(readFileSync(genesisEntry))&&metadata.visual.entrySha256===hash(readFileSync(visualEntry));
 metadata.independentCases=metadata.components.reduce((sum,component)=>sum+component.pass,0);
 metadata.status=!metadata.setupError&&metadata.runtimeStable&&metadata.providersStable&&metadata.finalHead===head&&metadata.components.length===6&&metadata.components.every(component=>component.status==='PASS'&&component.scriptUnchanged)?'PASS':'FAIL';
 metadata.completedAt=new Date().toISOString();writeFileSync(resolve(out,'suite-manifest.json'),JSON.stringify(metadata,null,2)+'\n');
 console.log(JSON.stringify({status:metadata.status,independentCases:metadata.independentCases,components:metadata.components.length,runtimeStable:metadata.runtimeStable,providersStable:metadata.providersStable,head}));
 if(metadata.status!=='PASS')process.exitCode=1;
}
