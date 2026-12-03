import { readFileSync } from 'node:fs';
import { parseSceneOutput } from '../../apps/api/dist/narrative-engine/parse.js';
import { projectNarrativeState } from '../../apps/api/dist/narrative-engine/project.js';
import { compileSceneIntent, sceneDirectorStateFromState } from '../../apps/api/dist/narrative-engine/l4c3-literary-system.js';
const { tasks, failed } = JSON.parse(readFileSync(0, 'utf8'));
const director = tasks.map(({ world, scene }) => {
  const state = projectNarrativeState(world, scene);
  const input = sceneDirectorStateFromState(state);
  const result = compileSceneIntent(input);
  return { sceneType: scene.sceneType, selected: result.recommendedBeat, priorBeatCount: input.recentBeats?.length ?? 0,
    signalCount: input.memorySignals?.length ?? 0,
    scores: Object.fromEntries(result.alternatives.map(item => [item.beat, item.score])) };
});
const diagnosed = failed.map(({ cell, text, statuses }) => ({
  cell, statuses, legacyError: parseSceneOutput(text).traceError, diagnosis: 'LEGACY_TRACE_SCHEMA_INVALID',
}));
process.stdout.write(JSON.stringify({ director, diagnosed }));
