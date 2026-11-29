import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NarrativeEngine } from '../../src/narrative-engine/engine.js';
import {
  absentViolationOutput,
  actionViolationOutput,
  baseScene,
  baseWorld,
  knowledgeViolationOutput,
  longRunOutput,
  longRunScene,
  personDriftOutput,
  refrainScene,
  resourceViolationOutput,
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
];

function summarize(result: SceneResult) {
  return {
    status: result.status,
    providerCalls: result.providerCalls,
    proseChars: result.prose.length,
    promptChars: result.prompt.length,
    hard: result.violations.filter(violation => violation.severity === 'hard').map(violation => violation.code),
    soft: result.violations.filter(violation => violation.severity === 'soft').map(violation => violation.code),
    trace: result.trace ? {
      present: result.trace.present,
      mentionedAbsent: result.trace.mentionedAbsent,
      speaking: result.trace.speaking.map(row => `${row.npcId}:${row.mode}`),
      playerAction: result.trace.playerAction,
    } : null,
  };
}

const report: Record<string, unknown> = {
  schemaVersion: 'jx-narrative-l4-fixture-v1',
  note: 'Deterministic offline fixture run. No provider API call, no model output, no private holdout.',
  scenarios: [] as unknown[],
  longRun: null as unknown,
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
    ...summarize(result),
  });
}

const longProviderSizes: number[] = [];
const longEngine = new NarrativeEngine({
  provider: async input => {
    longProviderSizes.push(input.prompt.length);
    const index = Number(input.state.sceneId.replace('scene_long_', ''));
    return { text: longRunOutput(index), outputTokens: 10 };
  },
});
const longResults: string[] = [];
for (let index = 1; index <= 12; index++) {
  const result = await longEngine.write(longRunScene(index));
  longResults.push(result.status);
}
const memory = longEngine.memory.context([]);
report.longRun = {
  scenes: 12,
  statuses: longResults,
  memorySize: longEngine.memory.size,
  recentScenes: memory.recent.length,
  digestChars: memory.olderDigest.join('').length,
  maxPromptChars: Math.max(...longProviderSizes),
  minPromptChars: Math.min(...longProviderSizes),
};

const here = dirname(fileURLToPath(import.meta.url));
const outputPath = resolve(here, '../../../../docs/research/jx-narrative-l4/evidence/fixture-run.json');
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({ outputPath: relative(process.cwd(), outputPath), scenarios: scenarios.length, longRun: report.longRun }, null, 2));
