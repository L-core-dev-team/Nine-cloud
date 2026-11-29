import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { providerAdapter } from '../../../packages/domain/dist/provider-narrative.js';
import { literaryProviderAdapter } from '../../../apps/api/dist/narrative-literary/adapter.js';

const root = new URL('../../../', import.meta.url);
const repoRoot = fileURLToPath(root);
const require = createRequire(new URL('apps/api/package.json', root));
const { getEncoding } = require('js-tiktoken');
const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const toRepoPath = path => relative(repoRoot, resolve(path)).replace(/\\/g, '/');

/**
 * A manifest from holdout-freeze.mjs supplies the题面, the frozen configuration and the adoption
 * line hash. Without one, this script reproduces the legacy plan, which must be read as a
 * non-adoption pilot: that holdout is already public.
 */
const manifestPath = arg('manifest');
const manifest = manifestPath ? JSON.parse(await readFile(resolve(manifestPath), 'utf8')) : null;
let frozenUrl;
if (manifest) {
  const explicit = arg('holdout') ?? process.env.JX_LIVE_HOLDOUT_PATH ?? null;
  const target = manifest.holdoutPath ? resolve(repoRoot, manifest.holdoutPath) : explicit ? resolve(explicit) : null;
  if (!target) throw new Error('HOLDOUT_PATH_REQUIRED');
  frozenUrl = target;
} else frozenUrl = new URL('frozen-holdout.json', import.meta.url);
const frozenRaw = await readFile(frozenUrl, 'utf8');
const frozen = JSON.parse(frozenRaw);
if (manifest && createHash('sha256').update(frozenRaw).digest('hex') !== manifest.holdoutSha256) throw new Error('HOLDOUT_SHA_MISMATCH');
const evaluationPath = arg('evaluation', 'docs/research/jx-narrative-literary-v2/evaluation-v2.md');
const evaluationText = await readFile(resolve(repoRoot, evaluationPath), 'utf8');
const adoptionSection = evaluationText.split(/^## /m).find(part => part.startsWith('四、预设采用线'));
if (!adoptionSection) throw new Error('ADOPTION_LINE_MISSING');
const evaluationSha256 = createHash('sha256').update(adoptionSection.replace(/\s+/g, ' ').trim()).digest('hex');
if (manifest && evaluationSha256 !== manifest.evaluation.adoptionLineSha256) throw new Error('ADOPTION_LINE_CHANGED');
const frozenCfg = manifest?.config ?? { protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash', modelVersion: 'DeepSeek-V4.1-Flash-1017', reasoning: 'off', reasoningBudgetTokens: 0, temperature: 0.8, outputMaxTokens: frozen.outputMaxTokens, contextMode: 'authorized-state' };
const scene = frozen.tracks[0].scenes[1];
const input = {
  role: 'story',
  receipt: { decision: { status: 'accepted', events: [{ id: 'fixture-event', type: scene.event, payload: { facts: scene.facts } }] } },
  candidates: { director: '只作表达建议，不得覆盖已结算事实。' },
  context: { npcMemories: [{ npcId: 'npc_linpo', observations: [{ summary: '碗在借出前已有缺口', accessibility: 1 }] }], playerConditionLines: [], npcUtterances: [] },
  maxOutputTokens: frozen.outputMaxTokens,
};
const config = { protocol: 'openai-chat', baseUrl: 'https://provider.example.invalid', model: 'offline-fixture', keyEnv: 'NARRATIVE_KEY_STORY' };

async function capture(adapterFactory, profile) {
  let requestBody;
  const fetcher = async (_url, init) => {
    requestBody = init.body;
    return Response.json({ choices: [{ message: { content: '离线夹具正文' } }], usage: { completion_tokens: 2 } });
  };
  const adapter = adapterFactory(config, { NARRATIVE_KEY_STORY: 'offline-only', NARRATIVE_LITERARY_PROFILE: profile }, fetcher);
  await adapter(input, new AbortController().signal);
  const body = JSON.parse(requestBody);
  return { body, prompt: body.messages[0].content };
}

const baseline = await capture(providerAdapter, 'off');
const defaultOff = await capture(literaryProviderAdapter, 'off');
const candidate = await capture(literaryProviderAdapter, 'jx-v2');
const tokenCounts = {};
for (const name of ['cl100k_base', 'o200k_base']) {
  const encoding = getEncoding(name);
  tokenCounts[name] = { baseline: encoding.encode(baseline.prompt).length, candidate: encoding.encode(candidate.prompt).length };
  tokenCounts[name].delta = tokenCounts[name].candidate - tokenCounts[name].baseline;
  encoding.free?.();
}
const tokenReport = {
  status: 'OFFLINE_MEASURED',
  fixture: `${frozen.tracks[0].trackId}/scene-${scene.scene}`,
  tokenizerNotice: '本地编码器只比较输入预算，不代表任何特定供应商的最终计费 token。',
  baselineChars: baseline.prompt.length,
  candidateChars: candidate.prompt.length,
  charDelta: candidate.prompt.length - baseline.prompt.length,
  tokens: tokenCounts,
  defaultOffByteIdentical: JSON.stringify(defaultOff.body) === JSON.stringify(baseline.body),
  outputContractUnchanged: baseline.body.max_tokens === candidate.body.max_tokens && baseline.body.stream === candidate.body.stream,
};
await writeFile(new URL('docs/research/jx-narrative-literary-v2/evidence/token-report.json', root), JSON.stringify(tokenReport, null, 2) + '\n');

const ledger = [];
for (const track of frozen.tracks) {
  for (const item of track.scenes) {
    for (const sample of [1, 2]) {
      const pairId = `${track.trackId}-s${item.scene}-r${sample}`;
      for (const arm of ['baseline', 'jx-v2']) {
        ledger.push({ generationId: `${pairId}-${arm}`, pairId, trackId: track.trackId, sample, arm, scene: item.scene, status: 'LIVE_NOT_RUN', input: item, output: null, attempts: 0 });
      }
    }
  }
}
const expected = frozen.tracks.length * 6 * 2 * 2;
if (ledger.length !== expected) throw new Error(`LEDGER_SIZE_INVALID:${ledger.length}`);
if (manifest && ledger.length !== manifest.plan.generationCount) throw new Error(`LEDGER_PLAN_MISMATCH:${ledger.length}`);
const ledgerPath = resolve(arg('out', fileURLToPath(new URL('docs/research/jx-narrative-literary-v2/evidence/experiment-ledger.json', root))));
await writeFile(ledgerPath, JSON.stringify({
  schemaVersion: 'jx-literary-live-ledger-v3',
  status: 'LIVE_NOT_RUN',
  frozenHoldoutSha256: createHash('sha256').update(frozenRaw).digest('hex'),
  holdoutPath: manifest ? (manifest.holdoutStorage === 'EXTERNAL' ? null : manifest.holdoutPath) : 'scripts/experiments/jx-literary-v2/frozen-holdout.json',
  holdoutId: frozen.holdoutId ?? 'frozen-holdout-v2',
  holdoutStorage: manifest?.holdoutStorage ?? 'REPOSITORY',
  disclosure: manifest ? manifest.disclosure : 'PUBLIC',
  adoptionEligible: manifest ? manifest.adoptionEligible : false,
  frozenManifestSha256: manifest ? createHash('sha256').update(JSON.stringify(manifest)).digest('hex') : null,
  candidateSha: manifest?.candidateSha ?? null,
  evaluationPath,
  evaluationSha256,
  frozenConfig: frozenCfg,
  model: frozenCfg.model,
  modelVersion: frozenCfg.modelVersion,
  reasoning: frozenCfg.reasoning,
  reasoningBudgetTokens: config.reasoningBudgetTokens,
  contextMode: frozenCfg.contextMode,
  temperature: frozenCfg.temperature,
  outputMaxTokens: frozen.outputMaxTokens,
  timeoutMs: 180000,
  orderPolicy: 'pair-major：同一 (track, sample) 的六场按场序交错跑完 baseline 与 jx-v2 各一场（共 12 次），再进入下一对。顺序由账本哈希确定，续跑重放同一序列。',
  retryPolicy: '零重试，零补发。计划内每次生成恰有一次供应商调用；调用发出后若无可用响应（网络错误、超时、HTTP 错误、响应被拒），记为 OUTCOME_UNKNOWN 并立即停机，绝不重发。只有在作者显式给出该 blindId 的 JX_LIVE_ACCEPT_UNKNOWN 时才可继续，并把该场记为 ACCEPTED_UNKNOWN（正文为空）。',
  trajectoryPolicy: '同一 (track, sample, arm) 内按场次顺序生成；第 N 场只读取同轨迹第 1..N-1 场已结算的事件与事实（authorized-state，产品真实可传通道），不读取另一 arm 或另一 sample 的任何输出。JX_LIVE_CONTEXT_MODE=prose 是反事实通道（产品当前没有逐字前文记忆），仅用于验证未来长局契约，须与 authorized-state 分开报告。',
  blindPolicy: '盲态 id 在运行时随机生成；映射写入 JX_LIVE_BLIND_KEY_PATH，按解析后的绝对路径校验必须位于仓库之外；日志、账本与轨迹不含 arm、track 或 sample 标签。',
  budgetPolicy: '每次调用前，从传输层将实际发送的请求体（含文学指导段与 thinking 参数）计算 token 上界，加上输出上界（max_tokens + 推理预算）做费用上界；累计费用与累计调用次数跨续跑累计，到线即停。输入一律按缓存未命中价计，是故意的高估。供应商未返回 usage 时停止，不估算冒充。',
  generationCount: ledger.length,
  generations: ledger,
}, null, 2) + '\n');
console.log(JSON.stringify({ status: 'LIVE_NOT_RUN', generations: ledger.length, tokenReport }, null, 2));
