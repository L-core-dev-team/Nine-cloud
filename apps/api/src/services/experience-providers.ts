import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import type { PlayerExperience } from '@jiuxiao/contracts';
import { EXPERIENCE_PROVIDER_PINS } from './experience-provider-pins.js';
import { EXPERIENCE_PROVIDER_R06_PINS } from './experience-provider-r06-pins.js';
import type { DecorateExperience } from './player-experience.js';

type Provider = (experience: PlayerExperience, identity: PlayerExperience['identity']) => unknown;
const identityKeys = ['saveId', 'branchId', 'ruleVersion', 'canonVersion', 'canonArtifactHash'] as const;
function freeze(value: unknown): void {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return;
  for (const entry of Object.values(value)) freeze(entry);
  Object.freeze(value);
}
function checkedOutput(value: unknown, core: PlayerExperience, pin: {version:string;budget:number}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('EXPERIENCE_PROVIDER_INVALID');
  const row=value as Record<string, unknown>, identity=row.identity as Record<string,unknown>|undefined;
  if (row.schemaVersion!==1 || row.providerVersion!==pin.version || row.sourceRevision!==core.revision ||
    !identity || !identityKeys.every(key=>identity[key]===core.identity[key])) throw Error('EXPERIENCE_PROVIDER_SCOPE_MISMATCH');
  const encoded=JSON.stringify(value);
  if (Buffer.byteLength(encoded,'utf8')>pin.budget) throw Error('EXPERIENCE_PROVIDER_TOO_LARGE');
  return JSON.parse(encoded) as unknown;
}

/** Actual reviewed cross-repository modules, explicitly enabled outside
 * production. They run after the owned database snapshot closes. This is a
 * trusted-code boundary, not a sandbox for arbitrary third-party JavaScript. */
export async function loadExperienceProviders(env: NodeJS.ProcessEnv): Promise<DecorateExperience|undefined> {
  const r06=!!(env.JIUXIAO_R06_GENESIS_ROOT || env.JIUXIAO_R06_YINGJIE_ROOT);
  if(r06&&(env.JIUXIAO_R05_GENESIS_ROOT||env.JIUXIAO_R05_YINGJIE_ROOT))throw Error('EXPERIENCE_PROVIDER_VERSION_CONFLICT');
  if(r06&&!['test','development'].includes(env.NODE_ENV??''))throw Error('R06_PROVIDERS_REVIEW_RUNTIME_REQUIRED');
  const directories=r06?{genesis:env.JIUXIAO_R06_GENESIS_ROOT,visual:env.JIUXIAO_R06_YINGJIE_ROOT}
    :{genesis:env.JIUXIAO_R05_GENESIS_ROOT, visual:env.JIUXIAO_R05_YINGJIE_ROOT};
  const pins=r06?EXPERIENCE_PROVIDER_R06_PINS:EXPERIENCE_PROVIDER_PINS;
  const prefix=r06?'R06':'R05';
  if (!directories.genesis && !directories.visual) return undefined;
  if (env.NODE_ENV==='production') throw Error('R05_PROVIDERS_NONPRODUCTION_ONLY');
  if (!directories.genesis || !directories.visual) throw Error(`${prefix}_PROVIDERS_BOTH_REQUIRED`);
  const providers={} as Record<keyof typeof directories,Provider>;
  for (const kind of ['genesis','visual'] as const) {
    const directory=directories[kind]!;
    if (!isAbsolute(directory) || /[\r\n\0]/.test(directory)) throw Error(`${prefix}_PROVIDER_LOCAL_ROOT_REQUIRED`);
    const root=await realpath(directory), pin=pins[kind];
    const path=await realpath(resolve(root,pin.file)), inside=relative(root,path);
    if (isAbsolute(inside) || inside==='..' || inside.startsWith('../') || inside.startsWith('..\\')) throw Error(`${prefix}_PROVIDER_PATH_ESCAPE`);
    const bytes=await readFile(path);
    if (createHash('sha256').update(bytes).digest('hex')!==pin.sha256) throw Error(`${prefix}_PROVIDER_SOURCE_MISMATCH`);
    // Import the exact verified bytes, avoiding a read/hash/import TOCTOU on an
    // external checkout. These reviewed entry points have no relative imports.
    const module=await import('data:text/javascript;base64,'+bytes.toString('base64')) as Record<string,unknown>;
    if (module[pin.versionExport]!==pin.version || typeof module[pin.projectExport]!=='function') throw Error(`${prefix}_PROVIDER_EXPORT_MISMATCH`);
    providers[kind]=module[pin.projectExport] as Provider;
  }
  return core=>{
    // Only the already authorized public projection crosses this boundary.
    // Deep immutability prevents either provider changing its peer's input.
    const input=structuredClone(core); freeze(input);
    return {
      genesis:checkedOutput(providers.genesis(input,input.identity),input,pins.genesis),
      visual:checkedOutput(providers.visual(input,input.identity),input,pins.visual),
    };
  };
}
