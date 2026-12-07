import { simulatedProvider, fixtureProvider, installOfflineSchema, NarrativeN3Worker, offlinePolicy, offlineProtocol } from './narrative-engine/n3/runtime.js';
import { NarrativeN3Repository } from './narrative-engine/n3/repository.js';
import { createN3TurnHost } from './narrative-engine/n3/host.js';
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
import {AuthoritativeGameService} from './services/authoritative-game.js';
import { connectActionTextRuntime } from './services/gameplay-runtime.js';

const port = Number(process.env.API_PORT ?? 8787);
const hostname = process.env.API_HOST || '127.0.0.1';
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('API_PORT must be an integer between 1 and 65535');
}
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');
const n3Policy = offlinePolicy(process.env, hostname, databaseUrl);

if(process.env.NODE_ENV==='production'&&process.env.STORY_ARCHIVE_ENABLED==='true')throw new Error('STORY_ARCHIVE_REQUIRES_SEPARATE_PRODUCTION_APPROVAL');
const pool = new Pool({ connectionString: databaseUrl, max: 5, connectionTimeoutMillis: 3_000 });
configureAccountQuota(pool);
pool.on('error', () => { console.error('Database connection unavailable.'); });
const cards = localCardOptions(pool, process.env);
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
});
if (cards) {
  if (!emailAuth) throw new Error('CARD_AUTH_REQUIRED');
  await verifyLocalCardSchema(pool);
}
if(process.env.AUTH_MAIL_PREFLIGHT==='true')await emailAuth?.verifyMail();
const approvedPlugin=emailAuth?await loadConfiguredTurnPlugin(process.env):undefined;
const plugin=n3Policy && process.env.JIUXIAO_NARRATIVE_N3==='fixture-omega' && approvedPlugin
  ? await (await import('./services/omega-review-plugin.js')).omegaReviewPlugin(approvedPlugin) : approvedPlugin;
const preparedRuntime=plugin?prepareTurnRuntime(plugin,await loadNarrativeSlots(process.env.NARRATIVE_CONFIG_PATH,process.env),Number(process.env.NARRATIVE_OUTPUT_BUDGET||32768)):undefined;
const runtime=preparedRuntime&&plugin?await connectActionTextRuntime(preparedRuntime,plugin):undefined;
const dataPolicy=process.env.NODE_ENV==='production'?loadDataPolicy(process.env.ACCOUNT_DATA_POLICY_PATH):undefined;
const cloudRepository=process.env.NODE_ENV==='production'?new PolicyCloudSaveRepository(pool,dataPolicy):new PostgresCloudSaveRepository(pool,true);
const n3Protocol = n3Policy ? offlineProtocol(process.env) : undefined;
if (n3Policy && (!runtime || !emailAuth)) throw Error('N3_RULES_AND_AUTH_REQUIRED');
if (n3Policy) await installOfflineSchema(pool);
const omegaMode=process.env.JIUXIAO_OMEGA_OPERATION??'normal';
if (!['normal','read-only','feedback-only','no-expression'].includes(omegaMode) ||
    (omegaMode!=='normal' && n3Protocol!=='plain-text-v2')) throw Error('INVALID_OMEGA_OPERATION');
const narrativeN3 = n3Policy && n3Protocol ? new NarrativeN3Repository(pool, n3Policy, n3Protocol,undefined,undefined,omegaMode!=='no-expression') : undefined;
const n3Host = narrativeN3 && runtime ? createN3TurnHost(pool, runtime.rules, narrativeN3,[],omegaMode==='feedback-only') : undefined;
const turnRepository=n3Host?.repository ?? createPostgresServerTurnRepository(pool, true,process.env.NODE_ENV==='production'?()=>dataPolicy:undefined);
const storyArchive=process.env.STORY_ARCHIVE_ENABLED==='true'?new StoryArchive(pool):undefined;
if(storyArchive)await pool.query('SELECT narrative_text FROM story_narratives LIMIT 0');
const narrator=runtime?.narrator;
const fallback=runtime?.narrativeFallback;
const retainedNarrator=storyArchive&&narrator?((...args:Parameters<typeof narrator>)=>storyArchive.retain(args[0],'model',async()=>ensureP1NarrativeHints(await narrator(...args),args[0],args[2]??{npcMemories:[]}))):narrator;
const retainedFallback=storyArchive&&fallback?((...args:Parameters<typeof fallback>)=>storyArchive.retain(args[0],'deterministic',()=>ensureP1NarrativeHints(fallback(...args),args[0],args[1]))):fallback;
const app = createApp({ query: sql => pool.query(sql) }, emailAuth ? {
  service: new CloudSaveService(cloudRepository, true, true),
  archive: new CloudArchiveLifecycle(pool, true),
  auth: { resolveOwnerId: async request => (await emailAuth.service.resolve(sessionToken(request)))?.ownerId || null },
} : undefined, emailAuth, emailAuth ? {
  // No author rules are bundled: absent host plugin remains fail closed.
  service: n3Host?.service ?? new ServerTurnService(turnRepository,runtime?.rules,retainedNarrator,120_000,retainedFallback),
  ...(narrativeN3 ? { narrativeN3 } : {}),
  readReceipt: (owner,saveId,key)=>turnRepository.getReceiptForOwner(owner,saveId,key),
  games: new AuthoritativeGameService(cloudRepository,runtime),
  ...(storyArchive?{storyArchive}:{}),
  auth: { resolveOwnerId: async request => (await emailAuth.service.resolve(sessionToken(request)))?.ownerId || null },
  memoryRecall: turnRepository.recallObservationPage ? { reader: turnRepository.recallObservationPage } : undefined,
} : undefined, cards);

const n3Worker = narrativeN3 && (omegaMode==='normal' || omegaMode==='no-expression') ? new NarrativeN3Worker(narrativeN3, n3Policy?.hardened
  ? simulatedProvider({ kind: 'responses', requestedModel: 'simulated', servedModels: ['simulated'],
    format: n3Protocol === 'plain-text-v2' ? 'plain-text-v2' : n3Protocol === 'plain-text-v1' ? 'plain-text' : 'schema' }) : fixtureProvider) : undefined;
let drain: Promise<number | void> | undefined;
const n3Timer = n3Worker ? setInterval(() => {
  if (!drain) drain = n3Worker.drain().catch(() => { console.error('N3 worker operation failed.'); })
    .finally(() => { drain = undefined; });
}, 100) : undefined;
n3Timer?.unref();
const server = serve({ fetch:request=>{
  const route=new URL(request.url).pathname;
  if (omegaMode==='read-only' && !['GET','HEAD','OPTIONS'].includes(request.method) &&
      route.startsWith('/api/') && !route.startsWith('/api/auth/'))
    return Response.json({code:'OMEGA_READ_ONLY'},{status:503,headers:{'Cache-Control':'no-store'}});
  return app.fetch(request);
}, port, hostname });
console.log(`jiuxiao-api listening on ${hostname}:${port}`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    if (n3Timer) clearInterval(n3Timer);
    server.close(() => {
      void Promise.resolve(drain).then(() => Promise.all([pool.end(), erasurePool?.end()])).then(
        () => process.exit(0),
        () => {
          console.error('Failed to close the database pool cleanly.');
          process.exit(1);
        },
      );
    });
  });
}
