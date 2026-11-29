/**
 * Freeze a new, independently prepared holdout before any real generation.
 *
 * The literary candidate under test was written by the same model that reviews it, so the
 * holdout must come from someone who never saw that work. This tool does not create scenes;
 * it refuses to freeze anything that fails the checks below, then emits an immutable manifest
 * binding題面 + configuration + candidate + evaluation criteria.
 *
 * Refused drafts (each has a negative test in holdout-freeze.selftest.mjs):
 *  - wrong scene count / non-sequential scenes / duplicate track ids
 *  - an event type the product never emits
 *  - empty intent or facts, or facts that restate the intent
 *  - a declaration that the author is the implementer or had access to the revised drafts
 *  - a declaration of prior publication while claiming adoption eligibility
 *
 * Usage:
 *   node holdout-freeze.mjs --draft <draft.json> --candidate-sha <sha> \
 *     --model deepseek-flash --model-version DeepSeek-V4.1-Flash-1017 \
 *     [--out <frozen.json>] [--manifest <manifest.json>] [--version v1]
 */
import { createHash } from 'node:crypto';
import { readFile, writeFile, access } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = new URL('../../../', import.meta.url);
export const repoRoot = fileURLToPath(root);
const sha256 = value => createHash('sha256').update(value).digest('hex');
const fail = code => { throw new Error(code); };

export const SCENES_PER_TRACK = 6;
export const MIN_TRACKS = 3;
export const SAMPLES = [1, 2];
export const ARMS = ['baseline', 'jx-v2'];
/** Prepared by people who never saw the revised drafts; these identities may not sign a freeze. */
export const IMPLEMENTER_IDENTITIES = ['glm54', 'glm', 'kimi', 'kimik31pro'];
const identity = value => String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Read the engine's real event vocabulary from source, so the check tracks the engine instead of a copy. */
export async function loadEventTypes(rulesPath = join(repoRoot, 'packages/domain/src/prologue-v1-rules.ts')) {
  const source = await readFile(rulesPath, 'utf8');
  const block = source.match(/PROLOGUE_EVENT_TYPES = new Set\(\[([\s\S]*?)\]\)/)?.[1];
  if (!block) fail('EVENT_TYPES_UNREADABLE');
  const types = [...block.matchAll(/'([a-z_.]+)'/g)].map(match => match[1]);
  if (types.length < 10) fail('EVENT_TYPES_UNREADABLE');
  return new Set(types);
}

/** Hash only the adoption-line section: appending other sections later must not invalidate a freeze. */
export function adoptionLineSha(evaluationText) {
  const section = evaluationText.split(/^## /m).find(part => part.startsWith('四、预设采用线'));
  if (!section) fail('ADOPTION_LINE_MISSING');
  return sha256(section.replace(/\s+/g, ' ').trim());
}

/** Validate a draft. Returns errors rather than throwing, so the CLI can show every problem at once. */
export function validateDraft(draft, eventTypes) {
  const errors = [];
  if (!draft || typeof draft !== 'object') return ['DRAFT_NOT_OBJECT'];
  if (!Array.isArray(draft.tracks) || draft.tracks.length < MIN_TRACKS) errors.push('TRACK_COUNT');
  const seenTracks = new Set();
  for (const [index, track] of (draft.tracks ?? []).entries()) {
    const where = `track[${index}]`;
    if (typeof track?.trackId !== 'string' || !/^[a-z0-9-]+$/.test(track.trackId)) { errors.push(`${where}.trackId`); continue; }
    if (seenTracks.has(track.trackId)) errors.push(`${where}.duplicateId`);
    seenTracks.add(track.trackId);
    if (!Array.isArray(track.scenes) || track.scenes.length !== SCENES_PER_TRACK) { errors.push(`${where}.sceneCount`); continue; }
    track.scenes.forEach((scene, offset) => {
      const at = `${where}.scene[${offset}]`;
      if (scene?.scene !== offset + 1) errors.push(`${at}.order`);
      if (typeof scene?.playerIntent !== 'string' || scene.playerIntent.trim().length < 8) errors.push(`${at}.intent`);
      if (!eventTypes.has(scene?.event)) errors.push(`${at}.event:${scene?.event}`);
      if (!Array.isArray(scene?.facts) || scene.facts.length < 1) errors.push(`${at}.facts`);
      else {
        if (scene.facts.some(fact => typeof fact !== 'string' || !fact.trim())) errors.push(`${at}.facts.blank`);
        if (new Set(scene.facts).size !== scene.facts.length) errors.push(`${at}.facts.duplicate`);
        if (scene.facts.some(fact => fact.trim() === scene.playerIntent?.trim())) errors.push(`${at}.facts.restatesIntent`);
      }
    });
  }
  const declaration = draft.independence;
  if (!declaration || typeof declaration !== 'object') errors.push('INDEPENDENCE_MISSING');
  else {
    const by = identity(declaration.preparedBy);
    if (!by) errors.push('INDEPENDENCE_PREPARED_BY');
    if (IMPLEMENTER_IDENTITIES.some(self => by === self || by.startsWith(self))) errors.push('INDEPENDENCE_SELF_AUTHORED');
    if (!Array.isArray(declaration.preparedWithout) || declaration.preparedWithout.length === 0) errors.push('INDEPENDENCE_PREPARED_WITHOUT');
    else if (!declaration.preparedWithout.some(item => /reading-draft-v2|original-calibration-v2|runtime-guidance|literary-manual/i.test(String(item)))) errors.push('INDEPENDENCE_ACCESS_UNDECLARED');
    if (declaration.previouslyPublic === true) errors.push('INDEPENDENCE_ALREADY_PUBLIC');
  }
  if (!['PRIVATE', 'PUBLIC'].includes(draft.disclosure)) errors.push('DISCLOSURE_MISSING');
  else if (draft.disclosure === 'PUBLIC' && draft.adoptionEligible === true) errors.push('PUBLIC_CANNOT_BE_ADOPTION_GRADE');
  return errors;
}

export function configOf(options) {
  const config = {
    protocol: options.protocol ?? 'openai-chat',
    baseUrl: options.baseUrl ?? 'https://api.deepseek.com',
    model: options.model, modelVersion: options.modelVersion,
    reasoning: options.reasoning ?? 'off',
    reasoningBudgetTokens: options.reasoning === 'high' || options.reasoning === 'max' ? Number(options.reasoningBudgetTokens) : 0,
    temperature: Number(options.temperature ?? 0.8),
    outputMaxTokens: Number(options.outputMaxTokens ?? 700),
    contextMode: options.contextMode ?? 'authorized-state',
  };
  for (const key of ['model', 'modelVersion']) if (!config[key]) fail(`FREEZE_CONFIG_MISSING:${key}`);
  if (!Number.isFinite(config.temperature) || config.temperature < 0 || config.temperature > 2) fail('FREEZE_CONFIG_INVALID:temperature');
  if (!Number.isInteger(config.outputMaxTokens) || config.outputMaxTokens < 1) fail('FREEZE_CONFIG_INVALID:outputMaxTokens');
  return config;
}

/** Build the frozen artifacts. Pure: the caller writes them. */
export function buildFrozen({ draft, config, candidateSha, eventTypes, evaluationText, frozenAt, version = 'v1' }) {
  const errors = validateDraft(draft, eventTypes);
  if (errors.length) { const error = new Error(`HOLDOUT_INVALID:${errors.join(',')}`); error.errors = errors; throw error; }
  if (!/^[0-9a-f]{7,40}$/.test(candidateSha ?? '')) fail('FREEZE_CANDIDATE_SHA_INVALID');
  const adoptionEligible = draft.disclosure === 'PRIVATE' && draft.adoptionEligible !== false;
  const frozen = {
    schemaVersion: 'jx-literary-holdout-v3',
    holdoutId: `${draft.holdoutId ?? 'holdout'}-${version}`,
    disclosure: draft.disclosure,
    adoptionEligible,
    independence: draft.independence,
    outputMaxTokens: config.outputMaxTokens,
    tracks: draft.tracks.map(track => ({
      trackId: track.trackId,
      scenes: track.scenes.map(scene => ({ scene: scene.scene, playerIntent: scene.playerIntent, event: scene.event, facts: [...scene.facts] })),
    })),
  };
  const holdoutText = JSON.stringify(frozen, null, 2) + '\n';
  const manifest = {
    schemaVersion: 'jx-literary-freeze-manifest-v1',
    version,
    frozenAt,
    holdoutId: frozen.holdoutId,
    holdoutSha256: sha256(holdoutText),
    candidateSha,
    disclosure: frozen.disclosure,
    adoptionEligible,
    config,
    evaluation: { file: 'evaluation-v2.md', path: 'docs/research/jx-narrative-literary-v2/evaluation-v2.md', adoptionLineSha256: adoptionLineSha(evaluationText) },
    plan: {
      tracks: frozen.tracks.length, scenesPerTrack: SCENES_PER_TRACK,
      samples: SAMPLES, arms: ARMS,
      generationCount: frozen.tracks.length * SCENES_PER_TRACK * SAMPLES.length * ARMS.length,
      pilot: { pair: `${frozen.tracks[0].trackId}/1`, calls: SCENES_PER_TRACK * ARMS.length },
    },
    topicCoverage: frozen.tracks.map(track => track.trackId),
  };
  return { frozen, frozenText: holdoutText, manifest, manifestText: JSON.stringify(manifest, null, 2) + '\n' };
}

/** Refuse to overwrite a different freeze: a holdout is frozen once, a new one gets a new version. */
export async function writeFrozen({ outPath, manifestPath, frozenText, manifestText }) {
  const exists = await access(manifestPath).then(() => true, () => false);
  if (exists) {
    const current = JSON.parse(await readFile(manifestPath, 'utf8'));
    const next = JSON.parse(manifestText);
    if (current.holdoutSha256 !== next.holdoutSha256 || current.candidateSha !== next.candidateSha || JSON.stringify(current.config) !== JSON.stringify(next.config)) fail('HOLDOUT_ALREADY_FROZEN');
    return { written: false, reason: 'IDENTICAL_FREEZE_EXISTS' };
  }
  await writeFile(outPath, frozenText);
  await writeFile(manifestPath, manifestText);
  return { written: true };
}

/** Recompute what the runner must check: holdout bytes, adoption line, plan size. */
export function verifyFreeze({ frozenText, manifest, evaluationText }) {
  const drift = [];
  if (sha256(frozenText) !== manifest.holdoutSha256) drift.push('HOLDOUT_SHA');
  if (adoptionLineSha(evaluationText) !== manifest.evaluation.adoptionLineSha256) drift.push('ADOPTION_LINE');
  const frozen = JSON.parse(frozenText);
  const expected = manifest.plan.generationCount;
  const actual = frozen.tracks.length * SCENES_PER_TRACK * SAMPLES.length * ARMS.length;
  if (actual !== expected) drift.push('PLAN_SIZE');
  return drift;
}

async function main() {
  const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
  const draftPath = arg('draft'); if (!draftPath) fail('FREEZE_DRAFT_REQUIRED');
  const version = arg('version', 'v1');
  const outPath = resolve(arg('out', join(repoRoot, `docs/research/jx-narrative-literary-v2/evidence/holdout-${version}-frozen.json`)));
  const manifestPath = resolve(arg('manifest', join(repoRoot, `docs/research/jx-narrative-literary-v2/evidence/holdout-${version}-manifest.json`)));
  const draft = JSON.parse(await readFile(draftPath, 'utf8'));
  const evaluationText = await readFile(join(repoRoot, 'docs/research/jx-narrative-literary-v2/evaluation-v2.md'), 'utf8');
  const eventTypes = await loadEventTypes();
  const config = configOf({
    model: arg('model'), modelVersion: arg('model-version'), protocol: arg('protocol'),
    baseUrl: arg('base-url'), reasoning: arg('reasoning'), reasoningBudgetTokens: arg('reasoning-budget-tokens'),
    temperature: arg('temperature'), outputMaxTokens: arg('output-max-tokens'), contextMode: arg('context-mode'),
  });
  // A private題面 committed to this repository would no longer be private; only its hash may be committed.
  const relOut = relative(repoRoot, outPath);
  const insideRepo = relOut === '' || (!relOut.startsWith('..') && !isAbsolute(relOut));
  if (draft.disclosure === 'PRIVATE' && insideRepo) fail('HOLDOUT_PRIVATE_INSIDE_REPOSITORY');
  const { frozenText, manifest, manifestText } = buildFrozen({
    draft, config, candidateSha: arg('candidate-sha'), eventTypes, evaluationText,
    frozenAt: new Date().toISOString(), version,
  });
  const toRepoPath = path => relative(repoRoot, path).replace(/\\/g, '/');
  manifest.holdoutStorage = insideRepo ? 'REPOSITORY' : 'EXTERNAL';
  if (insideRepo) manifest.holdoutPath = toRepoPath(outPath);
  manifest.evaluation.path = toRepoPath(resolve(repoRoot, 'docs/research/jx-narrative-literary-v2/evaluation-v2.md'));
  const finalManifestText = JSON.stringify(manifest, null, 2) + '\n';
  const { written, reason } = await writeFrozen({ outPath, manifestPath, frozenText, manifestText: finalManifestText });
  console.log(JSON.stringify({ status: written ? 'HOLDOUT_FROZEN' : `HOLDOUT_FROZEN_UNCHANGED:${reason}`, version, out: outPath, manifest: manifestPath, holdoutSha256: manifest.holdoutSha256, adoptionEligible: manifest.adoptionEligible, generationCount: manifest.plan.generationCount, pilot: manifest.plan.pilot }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error?.message ?? String(error)); process.exit(1); });
}
