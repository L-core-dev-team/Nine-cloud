import { prepareNarrativeV2Runtime, eraseNarrativeForOwner } from './services/narrative-v2-runtime.js';
import { localCardOptions, verifyLocalCardSchema } from './card-import/local-runtime.js';
import { eraseCardImports } from './card-import/host.js';
import { ensureP1NarrativeHints } from './services/p1-narrative-hints.js';
import { StoryArchive } from './services/story-archive.js';
import {configureAccountQuota} from './services/account-rate-limit.js';
import {loadDataPolicy} from './services/data-policy-node.js';
import {PolicyCloudSaveRepository} from './services/policy-cloud-save-repository.js';
import { serve } from '@hono/node-server';
import { Pool } from 'pg';
import { createApp } from './app.js';
import { loadExperienceProviders } from './services/experience-providers.js';
import { createEmailAuthRuntime } from './services/auth-runtime.js';
import { CloudSaveService } from './services/cloud-save-service.js';
import { PostgresCloudSaveRepository } from './services/postgres-cloud-save-repository.js';
import { sessionToken } from './routes/auth.js';
import { CloudArchiveLifecycle } from './services/cloud-archive-lifecycle.js';
import { ServerTurnService } from './services/server-turn.js';
import { createPostgresServerTurnRepository } from './services/postgres-server-turn.js';
import { prepareTurnRuntime } from './services/turn-runtime.js';
import { loadConfiguredTurnPlugin } from './services/preview-release-runtime.js';
import {loadNarrativeSlots} from './services/provider-narrative.js';
import { AuthoritativeGameService, selectGameRuntime, selectReceiptRuntime } from './services/authoritative-game.js';
import { createPrologueV11ReviewPlugin } from './services/prologue-v11-review-plugin.js';
import { createPrologueV12ReviewPlugin } from './services/prologue-v12-review-plugin.js';
import { createPrologueV13ReviewPlugin } from './services/prologue-v13-review-plugin.js';
import { playerReceipt } from './services/player-world-view.js';
import { connectActionTextRuntime } from './services/gameplay-runtime.js';

const port = Number(process.env.API_PORT ?? 8787);
const hostname = process.env.API_HOST || '127.0.0.1';
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('API_PORT must be an integer between 1 and 65535');
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

if(process.env.NODE_ENV==='production'&&process.env.STORY_ARCHIVE_ENABLED==='true')throw new Error('STORY_ARCHIVE_REQUIRES_SEPARATE_PRODUCTION_APPROVAL');
const t1Enabled = process.env.NARRATIVE_T1_V2_ENABLED === 'true';
if (t1Enabled && (!['test', 'development'].includes(process.env.NODE_ENV ?? '') || process.env.STORY_ARCHIVE_ENABLED === 'true'
    || !process.env.NARRATIVE_WORKER_DATABASE_URL || !process.env.NARRATIVE_RENDERER_VERSION)) {
  throw Error('NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED');
}
const workerUrl = process.env.NARRATIVE_WORKER_DATABASE_URL;
if (t1Enabled) {
  const loopback = (host: string) => ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(host);
  const isolatedDatabase = (value: string) => {
    const target = new URL(value);
    return ['postgres:', 'postgresql:'].includes(target.protocol) && loopback(target.hostname)
      && /^\/jiuxiao_test(?:_[a-z0-9-]+)?$/i.test(target.pathname) && !target.search && !target.hash;
  };
  if (!loopback(hostname) || !isolatedDatabase(databaseUrl) || !isolatedDatabase(workerUrl!)
    || process.env.JIUXIAO_RELEASE_CHANNEL !== 'preview-1' || process.env.JIUXIAO_PROLOGUE_V11_REVIEW === 'true'
    || process.env.JIUXIAO_PROLOGUE_V12_REVIEW === 'true' || process.env.JIUXIAO_PROLOGUE_V13_REVIEW === 'true') {
    throw Error('NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED');
  }
}
const pool = new Pool({ connectionString: databaseUrl, max: 5, connectionTimeoutMillis: 3_000 });
configureAccountQuota(pool);
pool.on('error', () => { console.error('Database connection unavailable.'); });
const cards = localCardOptions(pool, process.env);
// Preserve the liveness endpoint when PostgreSQL is unavailable. The legacy
// host may dispatch other requests only after it proves there is no T1 fence.
async function installedWriterFence(): Promise<boolean | undefined> {
  try {
    const { rows } = await pool.query("SELECT to_regclass('public.narrative_writer_fence') AS relation");
    return rows[0].relation !== null;
  } catch {
    return undefined;
  }
}
let legacyWriterFence = t1Enabled ? undefined : await installedWriterFence();
if (legacyWriterFence === true) throw Error('LEGACY_WRITER_DISABLED_BY_DURABLE_FENCE');
const workerPool = t1Enabled ? new Pool({ connectionString: workerUrl, max: 2, connectionTimeoutMillis: 3000 }) : undefined;
workerPool?.on('error', () => { console.error('Narrative worker database connection unavailable.'); });
const erasureUrl = process.env.ACCOUNT_ERASURE_DATABASE_URL;
if (erasureUrl) {
  if (!['test', 'development'].includes(process.env.NODE_ENV ?? '')) throw Error('LOCAL_ERASURE_HOST_REQUIRED');
  const runtimeTarget = new URL(databaseUrl), deleteTarget = new URL(erasureUrl);
  if (!['postgres:', 'postgresql:'].includes(deleteTarget.protocol) || !['127.0.0.1', '[::1]'].includes(deleteTarget.hostname)
      || deleteTarget.hostname !== runtimeTarget.hostname || (deleteTarget.port || '5432') !== (runtimeTarget.port || '5432')
      || deleteTarget.pathname !== runtimeTarget.pathname || deleteTarget.pathname.length < 2
      || deleteTarget.search || runtimeTarget.search || !deleteTarget.username || deleteTarget.username === runtimeTarget.username) {
    throw Error('LOCAL_ERASURE_DATABASE_IDENTITY_REQUIRED');
  }
}
const erasurePool = erasureUrl ? new Pool({connectionString: erasureUrl, max: 2, connectionTimeoutMillis: 3000}) : undefined;
erasurePool?.on('error', () => { console.error('Erasure connection unavailable.'); });
const emailAuth = createEmailAuthRuntime(pool, process.env, {
  ...(cards ? {beforeDelete: eraseCardImports} : {}), ...(erasurePool ? {erasurePool} : {}),
  ...(t1Enabled ? {erasurePool:erasurePool ?? null,afterProof:eraseNarrativeForOwner} : {}),
});
if (cards) {
  if (!emailAuth) throw new Error('CARD_AUTH_REQUIRED');
  await verifyLocalCardSchema(pool);
}
if(process.env.AUTH_MAIL_PREFLIGHT==='true')await emailAuth?.verifyMail();
const plugin=emailAuth?await loadConfiguredTurnPlugin(process.env):undefined;
const v11Review = process.env.JIUXIAO_PROLOGUE_V11_REVIEW === 'true';
const v12Review = process.env.JIUXIAO_PROLOGUE_V12_REVIEW === 'true';
const v13Review = process.env.JIUXIAO_PROLOGUE_V13_REVIEW === 'true';
if (process.env.JIUXIAO_PROLOGUE_V13_REVIEW !== undefined && !['true', 'false'].includes(process.env.JIUXIAO_PROLOGUE_V13_REVIEW)) {
  throw Error('PROLOGUE_V13_INVALID_REVIEW_FLAG');
}
if (v13Review && (v11Review || v12Review || !['test', 'development'].includes(process.env.NODE_ENV ?? '') || !plugin)) {
  throw Error('PROLOGUE_V13_REQUIRES_REVIEW_RUNTIME');
}
if (v12Review && (v11Review || !['test', 'development'].includes(process.env.NODE_ENV ?? '') || !plugin)) {
  throw new Error('PROLOGUE_V12_REQUIRES_REVIEW_RUNTIME');
}
if (v11Review && (!['test', 'development'].includes(process.env.NODE_ENV ?? '') || !plugin)) {
  throw new Error('PROLOGUE_V11_REQUIRES_REVIEW_RUNTIME');
}
const slots = plugin ? await loadNarrativeSlots(process.env.NARRATIVE_CONFIG_PATH, process.env) : {};
const budget = Number(process.env.NARRATIVE_OUTPUT_BUDGET || 32768);
const originalRuntime = plugin ? await connectActionTextRuntime(prepareTurnRuntime(plugin, slots, budget), plugin) : undefined;
const v11Runtime = (v11Review || v12Review || v13Review) && plugin ? prepareTurnRuntime(createPrologueV11ReviewPlugin(plugin), slots, budget) : undefined;
const v12Runtime = (v12Review || v13Review) && plugin ? prepareTurnRuntime(createPrologueV12ReviewPlugin(plugin), slots, budget) : undefined;
const runtime = v13Review && plugin ? prepareTurnRuntime(createPrologueV13ReviewPlugin(plugin), slots, budget) : v12Runtime ?? v11Runtime ?? originalRuntime;
const compatibility = originalRuntime ? (v13Review && v12Runtime && v11Runtime ? [v12Runtime, v11Runtime, originalRuntime]
  : v12Review && v11Runtime ? [v11Runtime, originalRuntime] : v11Review ? [originalRuntime] : []) : [];
const rulesForSave = runtime ? (save: Parameters<typeof selectGameRuntime>[0]) =>
  selectGameRuntime(save, runtime, compatibility)?.rules : undefined;
const fallback: ReturnType<typeof prepareTurnRuntime>['narrativeFallback'] = runtime?.narrativeFallback ? (receipt, context) => {
  const selected = selectReceiptRuntime(receipt, runtime, compatibility);
  if (!selected?.narrativeFallback) throw new Error('NARRATIVE_RECEIPT_RULES_UNAVAILABLE');
  return selected.narrativeFallback(receipt, context);
} : undefined;
const dataPolicy=process.env.NODE_ENV==='production'?loadDataPolicy(process.env.ACCOUNT_DATA_POLICY_PATH):undefined;
const cloudRepository=process.env.NODE_ENV==='production'?new PolicyCloudSaveRepository(pool,dataPolicy):new PostgresCloudSaveRepository(pool,true);
if (t1Enabled && (!runtime?.rules || !runtime.narrativeFallback || !emailAuth)) {
  throw Error('NARRATIVE_AUTHORIZED_RULES_REQUIRED');
}
const v2 = workerPool && fallback ? await prepareNarrativeV2Runtime({
  pool, workerPool, rendererVersion: process.env.NARRATIVE_RENDERER_VERSION!, render: fallback,
  limits: { maxUtf16: Number(process.env.NARRATIVE_MAX_UTF16), maxUtf8: Number(process.env.NARRATIVE_MAX_UTF8) },
}) : undefined;
const turnRepository = createPostgresServerTurnRepository(pool, true,
  process.env.NODE_ENV === 'production' ? () => dataPolicy : undefined, v2?.port);
const storyArchive=process.env.STORY_ARCHIVE_ENABLED==='true'?new StoryArchive(pool):undefined;
const decorateExperience=await loadExperienceProviders(process.env);
if(storyArchive)await pool.query('SELECT narrative_text FROM story_narratives LIMIT 0');
type Tail<Items extends readonly unknown[]> = Items extends readonly [unknown, ...infer Rest] ? Rest : never;
const narrator = runtime && ((receipt: Parameters<typeof runtime.narrator>[0],
  ...args: Tail<Parameters<typeof runtime.narrator>>) => {
    const selected = selectReceiptRuntime(receipt, runtime, compatibility);
    if (!selected) throw new Error('NARRATIVE_RECEIPT_RULES_UNAVAILABLE');
    return selected.narrator(playerReceipt(receipt), ...args);
  });
const retainedNarrator=storyArchive&&narrator?((...args:Parameters<typeof narrator>)=>storyArchive.retain(args[0],'model',async()=>ensureP1NarrativeHints(await narrator(...args),args[0],args[2]??{npcMemories:[]}))):narrator;
const retainedFallback=storyArchive&&fallback?((...args:Parameters<typeof fallback>)=>storyArchive.retain(args[0],'deterministic',()=>ensureP1NarrativeHints(fallback(...args),args[0],args[1]))):fallback;
const app = createApp({ query: sql => pool.query(sql) }, emailAuth ? {
  service: new CloudSaveService(cloudRepository, true, true),
  archive: new CloudArchiveLifecycle(pool, true),
  auth: { resolveOwnerId: async request => (await emailAuth.service.resolve(sessionToken(request)))?.ownerId || null },
} : undefined, emailAuth, emailAuth ? {
  // No author rules are bundled: absent host plugin remains fail closed.
  service: new ServerTurnService(turnRepository,rulesForSave,retainedNarrator,120_000,retainedFallback,v2?.port),
  readReceipt: (owner,saveId,key)=>turnRepository.getReceiptForOwner(owner,saveId,key),
  games: new AuthoritativeGameService(cloudRepository,runtime,compatibility),
  ...(v2 ? {publication:v2.publication,storyArchive:{read:v2.publication.story.bind(v2.publication),readInSnapshot:v2.publication.readStoryInSnapshot.bind(v2.publication)}} : storyArchive ? {storyArchive} : {}),
  ...(decorateExperience ? {decorateExperience} : {}),
  auth: { resolveOwnerId: async request => (await emailAuth.service.resolve(sessionToken(request)))?.ownerId || null },
  memoryRecall: turnRepository.recallObservationPage ? { reader: turnRepository.recallObservationPage } : undefined,
} : undefined, cards);

let draining:Promise<unknown>|undefined;
const dispatch = v2 ? setInterval(()=>{
  if (!draining) draining=v2.worker.drain().catch(()=>{console.error('Narrative worker unavailable.');})
    .finally(()=>{draining=undefined;});
},500) : undefined;
const unavailableApp = createApp();
const server = serve({ fetch: async (request, env) => {
  if (!t1Enabled && legacyWriterFence !== false) {
    const path = new URL(request.url).pathname;
    if (path === '/health') return unavailableApp.fetch(request, env);
    if (legacyWriterFence === undefined) {
      const proof = await installedWriterFence();
      legacyWriterFence ??= proof;
    }
    if (legacyWriterFence !== false) {
      if (path === '/ready') return unavailableApp.fetch(request, env);
      return Response.json({ code: 'SERVICE_UNAVAILABLE', message: '服务暂不可用。' }, { status: 503 });
    }
  }
  return app.fetch(request, env);
}, port, hostname });
console.log(`jiuxiao-api listening on ${hostname}:${port}`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    clearInterval(dispatch);
    server.close(() => {
      void Promise.resolve(draining).then(() => Promise.all([workerPool?.end(), erasurePool?.end(), pool.end()])).then(
        () => process.exit(0),
        () => {
          console.error('Failed to close the database pool cleanly.');
          process.exit(1);
        },
      );
    });
  });
}
