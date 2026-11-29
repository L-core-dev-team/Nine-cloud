import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NarrativeEngine } from '../../src/narrative-engine/engine.js';
import { LiteraryMemory } from '../../src/narrative-engine/memory.js';
import {
  absentActionDeclaredOutput,
  absentViolationOutput,
  actionViolationOutput,
  baseScene,
  baseWorld,
  fabricatedRelationOutput,
  knowledgeViolationOutput,
  longRunOutput,
  longRunScene,
  paymentInversionOutput,
  personDriftOutput,
  refrainClaimOutput,
  refrainScene,
  resourceViolationOutput,
  secretLeakOutput,
  unknownSpeakerOutput,
  validOutput,
} from '../../src/narrative-engine/fixtures.js';
import type { SceneInput, SceneResult, WorldViewLike } from '../../src/narrative-engine/types.js';

type Scenario = {
  name: string;
  world: WorldViewLike;
  scene: SceneInput;
  output: string;
  repairOutput?: string;
};

const scenarios: Scenario[] = [
  { name: 'valid', world: baseWorld(['a-ling']), scene: baseScene(), output: validOutput },
  { name: 'absent-unrepaired', world: baseWorld(['a-ling']), scene: baseScene(), output: absentViolationOutput },
  { name: 'absent-repaired', world: baseWorld(['a-ling']), scene: baseScene(), output: absentViolationOutput, repairOutput: validOutput },
  { name: 'knowledge-leak', world: baseWorld(['lu-bo']), scene: baseScene(), output: knowledgeViolationOutput },
  { name: 'refrain-inversion', world: baseWorld(['a-ling']), scene: refrainScene, output: actionViolationOutput },
  { name: 'resource-mismatch', world: baseWorld(['lu-bo']), scene: baseScene(), output: resourceViolationOutput },
  { name: 'person-drift-soft', world: baseWorld(['a-ling']), scene: baseScene(), output: personDriftOutput },
  { name: 'payment-inversion-trace-correct', world: baseWorld(['a-ling']), scene: baseScene(), output: paymentInversionOutput },
  { name: 'absent-action-trace-declared', world: baseWorld(['a-ling']), scene: baseScene(), output: absentActionDeclaredOutput },
  {
    name: 'forbidden-fact-narration',
    world: baseWorld(['a-ling', 'lu-bo']),
    scene: baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] }),
    output: secretLeakOutput,
  },
  { name: 'refrain-player-promise', world: baseWorld(['a-ling']), scene: refrainScene, output: refrainClaimOutput },
  {
    name: 'fabricated-relation-forbidden',
    world: baseWorld(['a-ling']),
    scene: baseScene({ narratorMustNotState: ['阿绫是你失散多年的妹妹'] }),
    output: fabricatedRelationOutput,
  },
  {
    name: 'unknown-presence-soft',
    world: baseWorld([], 1, 'unavailable'),
    scene: baseScene({ presence: {} }),
    output: unknownSpeakerOutput,
  },
];

function summarize(result: SceneResult) {
  return {
    status: result.status,
    providerCalls: result.providerCalls,
    proseChars: result.prose.length,
    promptChars: result.prompt.length,
    hard: result.violations.filter(violation => violation.severity === 'hard').map(violation => violation.code),
    soft: result.violations.filter(violation => violation.severity === 'soft').map(violation => violation.code),
    staged: result.stagedMemory !== null,
    trace: result.trace ? {
      present: result.trace.present,
      mentionedAbsent: result.trace.mentionedAbsent,
      speaking: result.trace.speaking.map(row => `${row.npcId}:${row.mode}`),
      playerAction: result.trace.playerAction,
    } : null,
  };
}

const report: Record<string, unknown> = {
  schemaVersion: 'jx-narrative-l4-fixture-v2',
  note: 'Deterministic offline fixture run. No provider API call, no model output, no private holdout. Simulated semantic claims are fixtures, not evidence of real model capability.',
  scenarios: [] as unknown[],
  longRun12: null as unknown,
  longRun80: null as unknown,
  branch: null as unknown,
};

for (const scenario of scenarios) {
  let providerCalls = 0;
  const engine = new NarrativeEngine({
    provider: async () => {
      providerCalls++;
      return { text: scenario.output, outputTokens: 10 };
    },
    ...(scenario.repairOutput
      ? {
          repairer: async () => {
            providerCalls++;
            return { text: scenario.repairOutput, outputTokens: 8 };
          },
        }
      : {}),
  });
  const result = await engine.write({ world: scenario.world, scene: scenario.scene });
  (report.scenarios as unknown[]).push({
    name: scenario.name,
    providerCalls,
    commit: result.stagedMemory ? engine.commit(result).status : 'not_applicable',
    ...summarize(result),
  });
}

async function runLong(scenes: number, maxEntries: number, checkpointAt?: number) {
  const promptSizes: number[] = [];
  let lastPromptText = '';
  let checkpoint: ReturnType<LiteraryMemory['snapshot']> | null = null;
  const engine = new NarrativeEngine({
    provider: async input => {
      promptSizes.push(input.prompt.length);
      lastPromptText = input.prompt;
      const index = Number(input.state.sceneId.replace('scene_long_', ''));
      return { text: longRunOutput(index), outputTokens: 10 };
    },
    memory: new LiteraryMemory({ maxEntries }),
  });
  const statuses: string[] = [];
  for (let index = 1; index <= scenes; index++) {
    const result = await engine.write(longRunScene(index));
    statuses.push(result.status);
    engine.commit(result);
    if (checkpointAt === index) checkpoint = engine.memory.snapshot();
  }
  const memory = engine.memory.context([]);
  const lastPrompt = promptSizes.at(-1) ?? 0;
  return {
    scenes,
    statuses: statuses.reduce<Record<string, number>>((counts, status) => {
      counts[status] = (counts[status] ?? 0) + 1;
      return counts;
    }, {}),
    memorySize: engine.memory.size,
    recentScenes: memory.recent.length,
    digestChars: memory.olderDigest.join('').length,
    maxPromptChars: Math.max(...promptSizes),
    minPromptChars: Math.min(...promptSizes),
    lastPromptChars: lastPrompt,
    promptHasOldDebt: lastPromptText.includes('顾九那笔旧账'),
    oldForeshadowRetained: memory.signals.some(signal => signal.id === 'old_debt' && signal.status === 'open'),
    openThreads: memory.openThreads.length,
    snapshot: engine.memory.snapshot(),
    checkpoint,
  };
}

const twelve = await runLong(12, 256);
delete (twelve as Record<string, unknown>).snapshot;
delete (twelve as Record<string, unknown>).checkpoint;
report.longRun12 = twelve;

const eighty = await runLong(80, 65, 40);
const snapshot80 = eighty.snapshot;
const checkpoint40 = eighty.checkpoint;
delete (eighty as Record<string, unknown>).snapshot;
delete (eighty as Record<string, unknown>).checkpoint;
report.longRun80 = eighty;

const branchMemory = new LiteraryMemory({ maxEntries: 65 });
branchMemory.restore(checkpoint40!);
for (const entry of snapshot80.entries.filter(row => row.revision > 40).sort((a, b) => a.revision - b.revision)) {
  branchMemory.commit(entry);
}
const branchContext = branchMemory.context([]);
report.branch = {
  fromRevision: 40,
  replayed: 40,
  memorySize: branchMemory.size,
  oldForeshadowRetained: branchContext.signals.some(signal => signal.id === 'old_debt' && signal.status === 'open'),
  recentScenes: branchContext.recent.length,
};

const here = dirname(fileURLToPath(import.meta.url));
const outputPath = resolve(here, '../../../../docs/research/jx-narrative-l4/evidence/fixture-run.json');
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ outputPath: relative(process.cwd(), outputPath), scenarios: scenarios.length, longRun12: report.longRun12, longRun80: report.longRun80, branch: report.branch }, null, 2));
