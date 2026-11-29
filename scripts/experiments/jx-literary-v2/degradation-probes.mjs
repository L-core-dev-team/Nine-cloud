import { writeFile } from 'node:fs/promises';
import { providerAdapter } from '../../../packages/domain/dist/provider-narrative.js';
import { ensureP1NarrativeHints } from '../../../apps/api/dist/services/p1-narrative-hints.js';
import { literaryMemoryProjection, recentMemoryProjection } from '../../../apps/api/dist/narrative-literary/continuity.js';

const root = new URL('../../../', import.meta.url);
let baselineBody;
const baseline = providerAdapter({ protocol: 'openai-chat', baseUrl: 'https://provider.example.invalid', model: 'offline-fixture', keyEnv: 'NARRATIVE_KEY_STORY' }, { NARRATIVE_KEY_STORY: 'offline-only' }, async (_url, init) => {
  baselineBody = JSON.parse(init.body);
  return Response.json({ choices: [{ message: { content: 'offline' } }] });
});
await baseline({ role: 'story', receipt: { decision: { status: 'accepted', events: [] } }, candidates: {}, context: { npcMemories: [] }, maxOutputTokens: 100 }, new AbortController().signal);
const baselinePrompt = JSON.parse(baselineBody.messages[0].content);

const receipt = { decision: { status: 'accepted', events: [{ type: 'talk.occurred', payload: { npcId: 'npc_cenjiu' } }] } };
const modelText = '岑玖的目光在他肩上停了一下：“伤得重吗？”';
const repaired = ensureP1NarrativeHints(modelText, receipt, { npcMemories: [], npcUtterances: [{ npcId: 'npc_cenjiu', line: '肩上怎么了' }] });

const events = Array.from({ length: 10 }, (_, index) => ({
  id: index + 1,
  afterLocationId: 'muddy_ford',
  entry: { kind: 'journal_entry', body: { receipt: { decision: { events: [{ type: index === 1 ? 'resource.consumed' : 'world.observed', payload: { quantity: index === 1 ? -2 : 0 } }] } } } },
}));
const baselineAtTen = recentMemoryProjection(events, 'muddy_ford').map(item => item.id);
const candidateAtTen = literaryMemoryProjection(events, 'muddy_ford').map(item => item.id);
await writeFile(new URL('docs/research/jx-narrative-literary-v2/evidence/degradation-probes.json', root), JSON.stringify({
  status: 'OFFLINE_REPRODUCED_NO_MODEL_CALL',
  guidanceVacuum: { promptKeys: Object.keys(baselinePrompt), hasLiteraryGuidance: 'literary_guidance' in baselinePrompt },
  postprocessingOrphanLine: { modelText, outputText: repaired, appendedOrphanLine: repaired === `${modelText}\n肩上怎么了`, semanticDuplicationPresent: repaired !== modelText },
  twelveSceneInputLoss: { baselineAtTen, candidateAtTen, sceneTwoPresentInBaseline: baselineAtTen.includes(2), sceneTwoPresentInCandidate: candidateAtTen.includes(2) },
}, null, 2) + '\n');
console.log('OFFLINE_REPRODUCED_NO_MODEL_CALL');
