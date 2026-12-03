import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {computeTranscendenceR03SourceDigest} from './transcendence-r03-source-digest.mjs';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
export const R05_SOURCE_FORMAT='jiuxiao-transcendence-r05-source-v1';
export const R05_ADDITIONAL_SOURCE_FILES=[
  'apps/api/src/app.ts',
  'apps/api/src/services/game-read-snapshot.ts',
  'apps/api/src/services/player-experience.ts',
  'apps/api/src/services/experience-providers.ts',
  'apps/api/src/services/experience-provider-pins.ts',
  'apps/api/src/services/narrative-publication-repository.ts',
  'apps/api/src/services/story-archive.ts',
  'apps/web/src/experience-client.ts',
  'apps/web/src/tianguang/renderer.ts',
  'apps/web/src/tianguang/renderer-gpu.ts',
  'apps/web/src/tianguang/tianguang.css',
  'art/tianguang/manifest.json',
  'apps/web/src/tianguang/IntegratedVisual.tsx',
  'packages/contracts/src/experience.ts',
  'packages/contracts/src/index.ts',
  'scripts/transcendence-r05-source-digest.mjs',
];
export function computeTranscendenceR05SourceDigest(repositoryRoot=root){
  const previous=computeTranscendenceR03SourceDigest(repositoryRoot);
  const paths=[...new Set([...previous.files.map(row=>row.path),...R05_ADDITIONAL_SOURCE_FILES])].sort();
  const files=paths.map(path=>({path,sha256:createHash('sha256').update(readFileSync(resolve(repositoryRoot,path))).digest('hex')}));
  const input=`${R05_SOURCE_FORMAT}\n${previous.sha256}\n${files.map(row=>`${row.path}\0${row.sha256}`).join('\n')}\n`;
  return {format:R05_SOURCE_FORMAT,sha256:`sha256:${createHash('sha256').update(input).digest('hex')}`,
    priorDigest:previous.sha256,legacy:previous.legacy,files};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{
    const actual=computeTranscendenceR05SourceDigest();
    if(process.argv.includes('--check')){
      const identity=readFileSync(resolve(root,'apps/api/src/services/transcendence-r05-identity.ts'),'utf8');
      const expected=/sourceSha256: '(sha256:[0-9a-f]{64})'/.exec(identity)?.[1];
      if(actual.sha256!==expected)throw Error(`R05_SOURCE_MISMATCH expected=${expected} actual=${actual.sha256}`);
    }
    process.stdout.write(JSON.stringify(actual,null,2)+'\n');
  }catch(error){process.stderr.write(String(error)+'\n');process.exitCode=1;}
}
