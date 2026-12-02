import { createProviderTransport, providerAdapter } from '@jiuxiao/domain/provider-narrative';
import { NarrativeEngine } from '../engine.js';
import { LiteraryMemory, type LiteraryMemorySnapshot } from '../memory.js';
import { projectNarrativeState } from '../project.js';
import { projectForAuditor, projectForNarrator } from '../visibility.js';
import { buildBaselineRoleInput, L4D_STRATA, sha256, type L4dTask } from './l4d-contract.js';
import { createCallRecorder, isTruncatedCall, type L4dCallRecord } from './l4d-recording.js';

export const EXPERIMENT = 'jx-narrative-l4e.0';
export const ARMS = ['N0', 'N1', 'N2'] as const;
export const SLOTS = ['M1', 'M2'] as const;
export const OUTPUT_TOKENS = 2048;
export const SCENES_PER_STRATUM = 14;
const PROMPT_CHARS = 24_000;
const ID = /^[a-z0-9][a-z0-9-]{2,63}$/;
const MOCK_MODEL = { M1: 'l4e-mock-m1', M2: 'l4e-mock-m2' } as const;
export type Arm = typeof ARMS[number];
export type Slot = typeof SLOTS[number];
export type Stage = 'MOCK_ONLY' | 'PILOT' | 'EXPLORE' | 'CONFIRM';
export type Task = L4dTask & {
  /** Prior authored, narrative-visible material. Never a model output from this run. */
  prior?: LiteraryMemorySnapshot;
  /** Shared reading orientation; authority ledger and rubric do not go to literary readers. */
  orientation: string;
};
export type Book = {
  schemaVersion: 'jx-narrative-l4e-taskbook-v1';
  stage: Stage;
  disclosure: 'PUBLIC_SYNTHETIC' | 'PRIVATE';
  authorId: string;
  verifierId: string;
  tasks: readonly Task[];
};
export type Cell = { rowId: string; taskId: string; arm: Arm; slot: Slot };
export type Row = Cell & {
  status: 'READY_FOR_BLIND_REVIEW' | 'DETERMINISTIC_REJECT' | 'NO_USABLE_PROSE' | 'LOCAL_ERROR';
  prose: string;
  trace: unknown;
  findings: readonly { code: string; severity: string }[];
  metrics: unknown;
  promptChars: number;
  call: L4dCallRecord | null;
};

export function validateBook(book: Book) {
  if (book?.schemaVersion !== 'jx-narrative-l4e-taskbook-v1' || !['MOCK_ONLY', 'PILOT', 'EXPLORE', 'CONFIRM'].includes(book.stage)) throw new Error('L4E_BOOK_IDENTITY');
  if (typeof book.authorId !== 'string' || typeof book.verifierId !== 'string' || !ID.test(book.authorId) || !ID.test(book.verifierId) || book.authorId === book.verifierId) throw new Error('L4E_BOOK_ROLES');
  if (book.disclosure !== (book.stage === 'MOCK_ONLY' ? 'PUBLIC_SYNTHETIC' : 'PRIVATE')) throw new Error('L4E_BOOK_DISCLOSURE');
  const expected = book.stage === 'PILOT' ? 3 : book.stage === 'EXPLORE' ? 24 : book.stage === 'CONFIRM' ? SCENES_PER_STRATUM * L4D_STRATA.length : undefined;
  if (!Array.isArray(book.tasks) || !book.tasks.length || (expected !== undefined && book.tasks.length !== expected)) throw new Error('L4E_BOOK_SIZE');
  const names = new Set<string>();
  const scenes = new Set<string>();
  const strata = new Map<string, number>();
  let seeded = 0;
  for (const task of book.tasks as readonly Task[]) {
    if (!ID.test(task.taskId) || names.has(task.taskId) || !L4D_STRATA.includes(task.stratum)) throw new Error('L4E_BOOK_TASK');
    if (typeof task.orientation !== 'string' || !task.orientation.trim() || task.orientation.length > 600 || typeof task.eventType !== 'string' || !task.eventType.trim()) throw new Error('L4E_BOOK_ORIENTATION');
    const state = projectNarrativeState(task.world, task.scene);
    if (scenes.has(state.sceneId) || !state.actions.some(a => a.actor === 'player')) throw new Error('L4E_BOOK_STATE');
    names.add(task.taskId);
    scenes.add(state.sceneId);
    strata.set(task.stratum, (strata.get(task.stratum) ?? 0) + 1);
    if (task.prior) {
      const prior = task.prior;
      if (prior.version !== 1 || !Array.isArray(prior.entries) || !Array.isArray(prior.signals) || prior.agendas?.length
        || !prior.entries.length || prior.entries.length > 12 || prior.signals.length > 80) throw new Error('L4E_BOOK_PRIOR');
      for (const entry of prior.entries) {
        if (!entry.prose?.trim() || !Number.isSafeInteger(entry.revision) || entry.revision >= state.revision || entry.revision < 0
          || entry.sceneId === state.sceneId || entry.turnId === state.turnId || entry.signals?.length) throw new Error('L4E_BOOK_PRIOR_ENTRY');
      }
      const ids = new Set<string>();
      for (const signal of prior.signals) {
        if (!signal.id?.trim() || !signal.label?.trim() || signal.visibility !== 'public' || ids.has(signal.id)
          || !Number.isSafeInteger(signal.revision) || signal.revision! < 0 || signal.revision! >= state.revision) throw new Error('L4E_BOOK_PRIOR_SIGNAL');
        ids.add(signal.id);
      }
      seeded++;
    }
    assertNoKnownSecret(task, task.orientation);
    if (task.prior) assertNoKnownSecret(task, JSON.stringify(task.prior));
  }
  if (book.stage === 'PILOT' && (strata.size !== 3 || !seeded)) throw new Error('L4E_BOOK_PILOT_DISTRIBUTION');
  if (book.stage === 'EXPLORE' && (L4D_STRATA.some(x => strata.get(x) !== 3) || seeded < 6)) throw new Error('L4E_BOOK_EXPLORE_DISTRIBUTION');
  if (book.stage === 'CONFIRM' && (L4D_STRATA.some(x => strata.get(x) !== SCENES_PER_STRATUM) || seeded < 28)) throw new Error('L4E_BOOK_CONFIRM_DISTRIBUTION');
}

export function assertNoKnownSecret(task: Task, text: string) {
  const state = projectNarrativeState(task.world, task.scene);
  const known = [...state.narrator.mustNotState, ...(state.narrator.withheldFactIds ?? [])];
  for (const npc of [...state.cast, ...state.offstage, ...state.unknown]) {
    if (npc.visibleToNarrator === false) known.push(npc.id, npc.name, ...npc.aliases);
    for (const k of npc.knowledge) {
      // A public fact ID can also have a private *knowledge relation*; do not ban the public ID.
      if (k.visibility === 'hidden') {
        if (k.promptHint) known.push(k.promptHint);
        if (k.source) known.push(k.source);
      }
    }
  }
  if (known.some(word => word.trim().length >= 2 && text.includes(word))) throw new Error('L4E_LITERAL_DISCLOSURE_PREFLIGHT');
}

export function planBook(book: Book, seed: string): Cell[] {
  validateBook(book);
  if (!/^[0-9a-f]{64}$/.test(seed)) throw new Error('L4E_GENERATION_SEED');
  const rank = (scope: string, x: string) => sha256(`${EXPERIMENT}|generation|${seed}|${scope}|${x}`);
  return [...book.tasks].sort((a, b) => rank('task', a.taskId).localeCompare(rank('task', b.taskId))).flatMap(task =>
    SLOTS.flatMap(slot => ARMS.map(arm => ({ rowId: `${task.taskId}|${slot}|${arm}`, taskId: task.taskId, arm, slot })))
      .sort((a, b) => rank('cell', a.rowId).localeCompare(rank('cell', b.rowId))));
}

export function experimentEngine(task: Task, arm: 'N1' | 'N2', provider: ConstructorParameters<typeof NarrativeEngine>[0]['provider']) {
  const memory = new LiteraryMemory();
  if (task.prior) memory.restore(task.prior);
  return new NarrativeEngine({ memory, provider, autoCommit: false, maxOutputTokens: OUTPUT_TOKENS,
    maxPromptChars: PROMPT_CHARS, maxProviderCalls: 1, requireTrace: true, strictPerson: false, strictSystemTokens: false,
    strictActionCues: true, strictActionDirection: true,
    ...(arm === 'N2' ? { director: true, memoryRecall: { budget: 24 }, literaryAudit: true } : {}),
  });
}

export function factAuthority(task: Task) {
  // This is data projection only, not the R2 reviewer. Remove operational IDs and style labels.
  const { sceneId: _s, turnId: _t, sceneType: _k, schemaVersion: _v, projectionVersion: _p, ...authority } =
    projectForAuditor(projectNarrativeState(task.world, task.scene));
  return authority;
}

function productInput(task: Task) {
  const state = projectForNarrator(projectNarrativeState(task.world, task.scene));
  const npcMemories = task.productContext?.npcMemories ?? state.cast.map(npc => ({
    npcId: npc.id,
    observations: npc.knowledge.map(k => ({ summary: k.hint ?? `${k.factId}=${k.mode}`, accessibility: 1 })),
  }));
  return buildBaselineRoleInput({ ...task, productContext: { ...task.productContext, npcMemories } }, OUTPUT_TOKENS);
}

/** Mock-only public entry. No external config, transport injection, env access or live entry point. */
export async function mockCell(book: Book, cell: Cell, fixture: (arm: Arm, prompt: string) => string): Promise<Row> {
  if (book.stage !== 'MOCK_ONLY' || book.disclosure !== 'PUBLIC_SYNTHETIC') throw new Error('L4E_LIVE_DISABLED');
  if (!ARMS.includes(cell.arm) || !SLOTS.includes(cell.slot) || cell.rowId !== `${cell.taskId}|${cell.slot}|${cell.arm}`) throw new Error('L4E_BAD_MOCK_CELL');
  validateBook(book);
  const task = book.tasks.find(t => t.taskId === cell.taskId);
  if (!task) throw new Error('L4E_UNKNOWN_TASK');
  const model = MOCK_MODEL[cell.slot];
  const isResponses = cell.slot === 'M1';
  const baseConfig = { baseUrl: 'https://l4e.invalid/v1', model, keyEnv: 'NARRATIVE_KEY_L4E_MOCK' } as const;
  // Exercise the two proposed wire contracts without using a real endpoint or identity.
  const config = isResponses ? { ...baseConfig, protocol: 'openai-responses', reasoning: 'none' } as const
    : { ...baseConfig, protocol: 'openai-chat', thinking: 'disabled', temperature: 0.8 } as const;
  const env = { NARRATIVE_KEY_L4E_MOCK: 'synthetic-not-a-credential' };
  const price = { inputCnyPerMTok: 0, outputCnyPerMTok: 0, verifiedOn: 'fixture', sourceUrl: 'https://l4e.invalid/' };
  let promptChars = 0;
  let blocked = false;
  const fakeFetch: typeof fetch = async (url, init) => {
    if (String(url) !== `https://l4e.invalid/v1/${isResponses ? 'responses' : 'chat/completions'}` || typeof init?.body !== 'string') throw new Error('L4E_MOCK_TRANSPORT_ONLY');
    const req = JSON.parse(init.body);
    if (req.model !== model || req.stream !== false || req.response_format || (isResponses
      ? req.max_output_tokens !== OUTPUT_TOKENS || req.store !== false || req.reasoning?.effort !== 'none' || req.temperature !== undefined
      : req.max_tokens !== OUTPUT_TOKENS || req.thinking?.type !== 'disabled' || req.temperature !== 0.8)) throw new Error('L4E_MOCK_CONFIG_DRIFT');
    const prompt: string = isResponses ? req.input : req.messages[0].content;
    promptChars = prompt.length;
    try {
      if (promptChars > PROMPT_CHARS) throw new Error('L4E_PROMPT_LIMIT');
      assertNoKnownSecret(task, prompt);
    } catch (error) {
      blocked = true;
      throw error;
    }
    const content = fixture(cell.arm, prompt);
    const response = isResponses
      ? { model, status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: content }] }],
        usage: { input_tokens: 100, output_tokens: 80 } }
      : { model, choices: [{ message: { content }, finish_reason: 'stop' }], usage: { prompt_tokens: 100, completion_tokens: 80 } };
    return new Response(JSON.stringify(response), { status: 200 });
  };
  const recorder = createCallRecorder({ fetchImpl: fakeFetch, maxCalls: 1, maxCostCny: 0, price });
  recorder.beginPhase('l4e-mock-initial', price, 'mock', 'generation');
  let prose = '';
  let trace: unknown = null;
  let findings: Row['findings'] = [];
  let metrics: unknown = null;
  let status: Row['status'] = 'READY_FOR_BLIND_REVIEW';
  try {
    if (cell.arm === 'N0') {
      const input = productInput(task);
      assertNoKnownSecret(task, JSON.stringify(input));
      prose = (await providerAdapter(config, env, recorder.fetch)(input, new AbortController().signal)).text;
    } else {
      const transport = createProviderTransport(config, env, recorder.fetch);
      const engine = experimentEngine(task, cell.arm, ({ prompt, maxOutputTokens, signal }) =>
        transport({ mode: 'legacy', prompt, maxOutputTokens }, signal ?? new AbortController().signal));
      const result = await engine.write({ world: task.world, scene: task.scene });
      prose = result.prose;
      trace = result.trace;
      metrics = result.metrics;
      findings = result.violations.map(({ code, severity }) => ({ code, severity }));
      if (result.status === 'rejected') status = 'DETERMINISTIC_REJECT';
    }
    const call = recorder.last();
    if (call && (call.status !== 'SENT_OK' || call.servedModel !== model || call.costCny !== 0 || isTruncatedCall(call))) throw new Error('L4E_MOCK_RECEIPT');
    if (!prose.trim()) status = 'NO_USABLE_PROSE';
  } catch {
    const call = recorder.last();
    status = !blocked && call?.status === 'SENT_OK' && (call.assistantText ?? '').trim() === '' ? 'NO_USABLE_PROSE' : 'LOCAL_ERROR';
  }
  return { ...cell, status, prose, trace, findings, metrics, promptChars, call: recorder.last() };
}
