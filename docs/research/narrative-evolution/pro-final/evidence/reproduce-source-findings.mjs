// Research probes, not application tests or fixes. Node >= 24; no provider calls.
// Run: node <this-file> <Nine-cloud-git-checkout>
// Reads pinned public git objects. A partial clone may need to fetch missing blobs.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { stripTypeScriptTypes } from 'node:module';
import assert from 'node:assert/strict';

const repo = process.argv[2] ?? process.cwd();
const baseline = '76994714fedaaea683fc3ee64c0cb87ad6293983';
const sources = [];
function gitSource(sha, path) {
  const bytes = execFileSync('git', ['-C', repo, 'show', `${sha}:${path}`], { maxBuffer: 4 * 1024 * 1024 });
  sources.push({ commit: sha, path, sha256: createHash('sha256').update(bytes).digest('hex') });
  return bytes.toString('utf8');
}
async function importTypescript(source) {
  const js = stripTypeScriptTypes(source, { mode: 'transform' });
  return import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
}

const { LiteraryMemory } = await importTypescript(gitSource('e4e8c398d06d06ca45f2b7d05732308260a08af1', 'apps/api/src/narrative-engine/memory.ts'));
const { stepOffstage } = await importTypescript(gitSource('7e44e3f782609a356a1ebb53759a1131be21d17a', 'apps/api/src/narrative-engine/literary-director.ts'));
const { compileAuthoritativePropositions } = await importTypescript(gitSource('e2fa168ccdd39bae79c7e6b23200bdef18b24e29', 'apps/api/src/narrative-engine/r2-semantic.ts'));
const entry = (revision, signals = [], factLabels = ['authorized']) => ({
  commitId: `t${revision}@${revision}`, sceneId: `s${revision}`, turnId: `t${revision}`,
  revision, prose: `合成场景${revision}。`, factLabels, threadIds: [], signals,
});
const signal = (revision, status) => ({
  id: 'promise-1', kind: 'promise', label: '归还工具', status,
  sceneId: `s${revision}`, revision, visibility: 'public',
});
const rollback = new LiteraryMemory();
rollback.commit(entry(1, [signal(1, 'open')]));
rollback.commit(entry(2, [signal(2, 'closed')]));
rollback.rollbackTo(1);
assert.deepEqual(rollback.snapshot().signals, []);
const identity = new LiteraryMemory();
identity.commit(entry(1, [], ['first-fact']));
const duplicate = identity.commit(entry(1, [], ['changed-fact']));
assert.equal(duplicate.status, 'duplicate');
const atomicity = new LiteraryMemory();
assert.throws(() => atomicity.commit(entry(1, [signal(1, 'open'), { ...signal(1, 'open'), id: 'invalid', label: '' }])));
assert.equal(atomicity.snapshot().entries.length, 1);
assert.equal(atomicity.snapshot().signals.length, 1);
const agendas = Array.from({ length: 4 }, (_, i) => ({ id: `a${i}`, npcId: `npc${i}`, goal: '完成工作', startMinute: 0, endMinute: 10, status: 'active' }));
const firstStep = stepOffstage(agendas, 20, 3);
const secondStep = stepOffstage(firstStep.agendas, 21, 3);
assert.deepEqual(firstStep.agendas.map(a => a.status), ['done', 'done', 'done', 'done']);
assert.equal(firstStep.events.length, 3);
assert.equal(secondStep.events.length, 0);
const propositions = compileAuthoritativePropositions({
  cast: [], offstage: [], unknown: [],
  actions: [{ actor: 'player', intentId: 'consume-medicine', status: 'completed', mode: 'do', summary: '服用一粒丹药' }],
  resources: [{ id: 'medicine', label: '丹药', before: 2, delta: -1, after: 1 }],
  narrator: { mustNotState: [] },
});
const falsePayment = propositions.filter(p => p.kind === 'payment_direction');
assert.equal(falsePayment.length, 1);
assert.equal(falsePayment[0].expected, 'give');

// Execute original draft functions. Only imported label/knowledge/hash helpers are
// replaced; all test inputs use empty knowledge/resources. This is not compileScene.
let draftSource = gitSource(baseline, 'apps/api/src/narrative-engine/n3/draft.ts');
draftSource = draftSource.replace(/^import \{ approvedLabel \}[^\n]+\n/m, '')
  .replace(/^import \{ sharedKnowledge \}[^\n]+\n/m, '')
  .replace(/^import \{ hashData, hashText, resourceLabel \}[^\n]+\n/m, '');
const helpers = `const approvedLabel = x => x; const sharedKnowledge = () => [];
const hashData = () => 'unused'; const hashText = () => 'unused'; const resourceLabel = x => x.resourceId;\n`;
const { renderDraft, makeAuthorRequest } = await importTypescript(helpers + draftSource);
const syntheticQuote = '“这是用于研究的合成台词。”';
const quoteResult = renderDraft({ prose: `[[Q:q1]]\n他又说：${syntheticQuote}` }, [{
  ref: 'q1', settlementId: 'event:0', factRef: 'event:dialogue', form: 'quotedUtterance',
  renderedText: syntheticQuote, required: false, allowedFrame: 'authorized_utterance', speakerId: 'synthetic-npc',
}]);
assert.equal(quoteResult.prose.split(syntheticQuote).length - 1, 2);
const minimal = {
  binding: { narrativePolicyVersion: 'n3-h-research' },
  setting: { placeLabel: '合成场景', gameMinute: 345, visibleAnchors: [] },
  facts: { resources: [], settlementTrace: [{ materiality: 'essential', authorizedDescription: '当前行动已结算', outcome: 'completed', volition: 'chosen' }] },
  visibleActorIds: [], feedback: [], knowledge: [], obligations: [], anchors: [],
  baseHistory: [], characters: [], opportunities: [], continuity: [],
  direction: { primaryFunctions: ['relation'], aestheticAxes: ['人物各自的关切'], pacing: 'adaptive', craftCue: '一项可选写法' },
  promptBudget: { inputTokenUpper: 8192, outputTokenLimit: 2048 },
};
const directorOnly = makeAuthorRequest(minimal, 'plain-text-v1');
const pressured = makeAuthorRequest({ ...minimal,
  promptBudget: { ...minimal.promptBudget, inputTokenUpper: directorOnly.budget.inputBound + 1 },
  characters: [{ name: '合成人物', stableCharacterRefs: ['不可缺省的身份限定'.repeat(20)], currentGoalRefs: [], tensionRefs: [], relationshipRefs: [], voiceCue: '' }],
}, 'plain-text-v1');
const context = JSON.parse(pressured.data);
assert.ok(context.补充.some(x => x.导演));
assert.equal(context.补充.some(x => x.人物), false);
assert.equal(context.场景.时刻, 345);

// Original worker class, stateful repository double: no real PostgreSQL,
// transport, or accounting. The double models the actual reserve/finish filters.
const workerSource = gitSource(baseline, 'apps/api/src/narrative-engine/n3/runtime.ts');
const klass = workerSource.slice(workerSource.indexOf('export class NarrativeN3Worker'), workerSource.indexOf('export const fixtureProvider'));
assert.ok(klass.startsWith('export class NarrativeN3Worker'));
const { NarrativeN3Worker } = await importTypescript('class DraftError extends Error {}\nconst safeCause = () => "TEST_UNKNOWN";\n' + klass);
let state = 'QUEUED', settlement = null, providerCalls = 0, settleCalls = 0, captured = null;
const job = { attempt: 'research-attempt' };
const repository = {
  renewalInterval: 1000,
  async finishOne() { if (state === 'RAW_RECEIVED' && settlement) { state = 'PUBLISHED'; return true; } return false; },
  async reserve() { return state === 'QUEUED' ? job : null; },
  prepare() { return { protocol: 'plain-text-v1', data: 'synthetic', system: 'synthetic', maxOutputTokens: 10 }; },
  async start() { state = 'IN_FLIGHT'; return true; }, async renew() { return true; },
  async receive(_, response) { captured = response; state = 'RAW_RECEIVED'; return true; },
  async acknowledgeSettlement(_, ref) { settlement = ref; }, async fail(_, status) { state = status; },
};
const provider = async () => { providerCalls++; return { content: 'synthetic', finish: 'stop', raw: {}, source: 'official-provider' }; };
const settle = async () => { settleCalls++; throw Error('SYNTHETIC_LEDGER_INTERRUPTION'); };
await assert.rejects(new NarrativeN3Worker(repository, provider, 1000, settle).drain(1), /SYNTHETIC_LEDGER_INTERRUPTION/);
assert.ok(captured);
const restarted = new NarrativeN3Worker(repository, provider, 1000, async () => { settleCalls++; return job.attempt; });
const processed = await restarted.drain(1);
assert.equal(processed, 0); assert.equal(providerCalls, 1); assert.equal(settleCalls, 1); assert.equal(state, 'RAW_RECEIVED');

console.log(JSON.stringify({
  schemaVersion: 1, node: process.version, baseline, sources,
  limitations: [
    'Synthetic inputs; no private literary originals, paid providers, production, or PostgreSQL.',
    'Historical prototype defects are not claims that N3-H invokes those prototypes.',
    'Worker probe uses actual class plus repository double; experiment runner has a separate recovery branch.',
    'Quote probe demonstrates a structural mechanism, not a replay of private G0 draft 2B.',
    'Prompt probe tests actual optional order, not actual G0 context exhaustion.',
  ],
  historical: {
    overwrittenSignalRestoredAfterRollback: rollback.snapshot().signals.length > 0,
    changedFactSameCommitResult: duplicate.status,
    partialEntriesAfterRejectedCommit: atomicity.snapshot().entries.length,
    partialSignalsAfterRejectedCommit: atomicity.snapshot().signals.length,
    offstageDoneCount: firstStep.agendas.filter(a => a.status === 'done').length,
    offstageEmittedCount: firstStep.events.length, offstageNextEventCount: secondStep.events.length,
    paymentInferredFromConsumption: { expected: falsePayment[0].expected, severity: falsePayment[0].severity },
  },
  n3h: {
    quoteOccurrencesAfterRender: 2, quoteStructuralValidationPassed: true,
    promptRetainsDirectorButDropsCharacter: true, promptClockIsRawMinute: context.场景.时刻,
    capturedSettlementRecovery: { state, providerCalls, settleCalls, restartedProcessed: processed },
  },
}, null, 2));
