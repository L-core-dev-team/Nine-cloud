import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { providerAdapter } from '../../../packages/domain/dist/provider-narrative.js';
import { literaryProviderAdapter } from '../../../apps/api/dist/narrative-literary/adapter.js';

const root = new URL('../../../', import.meta.url);
const require = createRequire(new URL('apps/api/package.json', root));
const { getEncoding } = require('js-tiktoken');
const fixtureUrl = new URL('frozen-holdout.json', import.meta.url);
const frozenRaw = await readFile(fixtureUrl, 'utf8');
const frozen = JSON.parse(frozenRaw);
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
if (ledger.length !== 72) throw new Error(`LEDGER_SIZE_INVALID:${ledger.length}`);
const ledgerPath = new URL('docs/research/jx-narrative-literary-v2/evidence/experiment-ledger.json', root);
await writeFile(ledgerPath, JSON.stringify({
  schemaVersion: 'jx-literary-live-ledger-v2',
  status: 'LIVE_NOT_RUN',
  frozenHoldoutSha256: createHash('sha256').update(frozenRaw).digest('hex'),
  model: null,
  modelVersion: null,
  reasoning: null,
  temperature: 0.8,
  outputMaxTokens: frozen.outputMaxTokens,
  retryPolicy: '不重试。每次计划生成恰有一次供应商调用；失败记为 INVALID_PROVIDER 并保留，不换题、不换模型、不删差样本、不自动补发。',
  trajectoryPolicy: '同一 (track, sample, arm) 内按场次顺序生成；第 N 场只读取同轨迹第 1..N-1 场的已结算事实（产品记忆通道），不读取另一 arm 或另一 sample 的任何输出。JX_LIVE_CONTEXT_MODE=prose 时额外携带同轨迹前文正文，用于验证尚未接入产品的长局契约。',
  blindPolicy: '盲态 id 在运行时随机生成；映射写入 JX_LIVE_BLIND_KEY_PATH（仓库外），结果与日志不含 arm、track 或 sample 标签。',
  budgetPolicy: '每次调用前按已声明并有来源的价格做上界估算；累计费用或调用次数到线即停。供应商未返回 usage 时停止，不估算冒充。',
  generationCount: ledger.length,
  generations: ledger,
}, null, 2) + '\n');
console.log(JSON.stringify({ status: 'LIVE_NOT_RUN', generations: ledger.length, tokenReport }, null, 2));
