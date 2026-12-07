import { mountNarrativeN3 } from './routes/narrative-n3.js';
import type { NarrativeN3Repository } from './narrative-engine/n3/repository.js';
import { mountNarrativePublications } from './routes/narrative-publications.js';
import type { NarrativePublicationRepository } from './services/narrative-publication-repository.js';
import { cardImportHost, type CardImportHostOptions } from './card-import/host.js';
import type { StoryArchive } from './services/story-archive.js';
import { Hono } from 'hono';
import { mountServerTurnRoutes, type ServerTurnRouteDependencies } from './routes/turns.js';
import { SAVE_SCHEMA_VERSION } from '@jiuxiao/contracts';
import type { CloudSaveService } from './services/cloud-save-service.js';
import { mountCloudSaveRoutes, type CloudSaveRouteAuth } from './routes/saves.js';
import { mountAuth } from './routes/auth.js';
import type { AuthSessionService } from './routes/auth.js';
import { mountSupabasePhoneAuth } from './routes/supabase-auth.js';
import type { SupabaseAuthService } from './services/supabase-auth.js';
import type { CloudArchiveLifecycle } from './services/cloud-archive-lifecycle.js';
import { mountAccount } from './routes/account.js';
import type { AccountLifecycle } from './services/account-lifecycle.js';
import type { AccountExport } from './services/account-export.js';
import {mountGames} from './routes/games.js';
import type {AuthoritativeGameService} from './services/authoritative-game.js';
import type { AuthorizedRecallPageReader } from './services/npc-memory-recall.js';
import type { AccountQuotaLimiter } from './services/account-rate-limit.js';

export type ReadinessDatabase = {
  query: (sql: string) => Promise<unknown>;
};

export function createApp(database?: ReadinessDatabase, cloudSaves?: {
  service: CloudSaveService;
  auth: CloudSaveRouteAuth;
  archive?: CloudArchiveLifecycle;
}, emailAuth?: { service: AuthSessionService; routesService?: AuthSessionService; supabaseAuth?: SupabaseAuthService | undefined; origin: string; cookieSameSite?: 'Strict' | 'None'; trustedProxyAddresses?: readonly string[]; privacyPolicyUrl?: string | null; privacyPolicyVersion?: string | null; lifecycle?: AccountLifecycle; exporter?: AccountExport; accountQuota?: AccountQuotaLimiter; emailCaptcha?: ((token: unknown, remoteIp?: string) => Promise<void>) | undefined }, turns?: ServerTurnRouteDependencies & {storyArchive?:Pick<StoryArchive,'read'>;publication?:NarrativePublicationRepository;narrativeN3?:Pick<NarrativeN3Repository,'read'|'archive'|'invalidate'> & Partial<Pick<NarrativeN3Repository,'publicExperience'|'markRead'|'visibleObligationsAt'>>;readReceipt?:(owner:string,saveId:string,key:string)=>Promise<import('@jiuxiao/contracts').TurnReceipt|null>;games?:AuthoritativeGameService;memoryRecall?:{reader:AuthorizedRecallPageReader}|undefined}, cards?: CardImportHostOptions) {
  if (cards && !emailAuth) throw new Error('CARD_AUTH_REQUIRED');
  const app = new Hono();
  if (emailAuth) mountAuth(app, emailAuth.routesService ?? emailAuth.service, emailAuth.origin, emailAuth.cookieSameSite, emailAuth.trustedProxyAddresses,
    () => ({ ...(emailAuth.supabaseAuth?.providers() ?? { email: true, phone: false }),
      emailCaptcha: Boolean(emailAuth.emailCaptcha), cardImport: Boolean(cards),
      privacyPolicyUrl: emailAuth.privacyPolicyUrl ?? null, privacyPolicyVersion: emailAuth.privacyPolicyVersion ?? null }),
    emailAuth.emailCaptcha);
  if (emailAuth?.supabaseAuth) mountSupabasePhoneAuth(app, emailAuth.supabaseAuth, emailAuth.service, emailAuth.origin, emailAuth.cookieSameSite, emailAuth.trustedProxyAddresses);
  if (emailAuth?.lifecycle && emailAuth.exporter) mountAccount(app, emailAuth.service, emailAuth.lifecycle, emailAuth.exporter, emailAuth.origin, emailAuth.cookieSameSite, emailAuth.accountQuota);

  if (cards && emailAuth) app.route('/api/card-import', cardImportHost(cards, emailAuth.service, emailAuth.origin));

  app.get('/health', c => c.json({ status: 'ok', service: 'jiuxiao-api',
    saveSchemaVersion: SAVE_SCHEMA_VERSION }));

  app.get('/ready', async c => {
    if (!database) {
      return c.json({ status: 'not_ready', service: 'jiuxiao-api', dependency: 'database' }, 503);
    }
    try {
      await database.query('SELECT 1');
      return c.json({ status: 'ready', service: 'jiuxiao-api', dependencies: { database: 'ok' } });
    } catch {
      return c.json({ status: 'not_ready', service: 'jiuxiao-api', dependency: 'database' }, 503);
    }
  });

  // Business save routes exist only when the host supplies a verified session
  // resolver. The production entry point supplies it only when auth is enabled.
  if (cloudSaves) mountCloudSaveRoutes(app, cloudSaves);
  if (turns) mountServerTurnRoutes(app, turns);
  if (turns?.narrativeN3) mountNarrativeN3(app, turns.auth, turns.narrativeN3);
  if (turns?.publication) mountNarrativePublications(app,turns.auth,turns.publication);
  if (turns?.games) mountGames(app,turns.games,turns.auth,turns.service,turns.memoryRecall,turns.storyArchive,turns.readReceipt);

  app.notFound(c => c.json({ code: 'NOT_FOUND', message: '接口不存在。' }, 404));
  return app;
}

export const app = createApp();
