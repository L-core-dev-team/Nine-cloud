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
const blindMap = {};
for (const track of frozen.tracks) {
  for (const item of track.scenes) {
    for (const sample of [1, 2]) {
      const blindId = createHash('sha256').update(`jx-v2-blind-v1|${track.trackId}|${item.scene}|${sample}`).digest('hex').slice(0, 16);
      const pairId = `${track.trackId}-s${item.scene}-r${sample}`;
      for (const arm of ['baseline', 'jx-v2']) {
        const generationId = `${blindId}-${arm === 'baseline' ? 'x' : 'y'}`;
        ledger.push({ generationId, pairId, trackId: track.trackId, scene: item.scene, sample, arm, status: 'LIVE_NOT_RUN', input: item, output: null, retry: 0 });
        blindMap[generationId] = { arm, trackId: track.trackId, scene: item.scene, sample };
      }
    }
  }
}
if (ledger.length !== 72) throw new Error(`LEDGER_SIZE_INVALID:${ledger.length}`);
const ledgerPath = new URL('docs/research/jx-narrative-literary-v2/evidence/experiment-ledger.json', root);
await writeFile(ledgerPath, JSON.stringify({
  schemaVersion: 'jx-literary-live-ledger-v1',
  status: 'LIVE_NOT_RUN',
  frozenHoldoutSha256: createHash('sha256').update(frozenRaw).digest('hex'),
  model: null,
  modelVersion: null,
  reasoning: null,
  temperature: 0.8,
  outputMaxTokens: frozen.outputMaxTokens,
  retryPolicy: '每次生成至多对同一请求重试一次；仍失败则整对标记 INVALID，不替换题面，不删差样本。',
  generationCount: ledger.length,
  generations: ledger,
}, null, 2) + '\n');
await writeFile(new URL('docs/research/jx-narrative-literary-v2/evidence/blind-mapping.json', root), JSON.stringify(blindMap, null, 2) + '\n');
console.log(JSON.stringify({ status: 'LIVE_NOT_RUN', generations: ledger.length, tokenReport }, null, 2));
