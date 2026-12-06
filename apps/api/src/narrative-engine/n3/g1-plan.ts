import { Buffer } from 'node:buffer';
import { createHmac } from 'node:crypto';
import {
  LITERARY_DIMENSIONS, FACT_CLASSES, FRAMES, sealReviews, type FactPacket, type LiteraryPacket,
} from '../experiment/l4e-review.js';
import { compileScene, type SceneHistory, type TurnInput } from './brief.js';
import { makeAuthorRequest, parseDraft, renderDraft, type ProviderEvidence } from './draft.js';
import { makeWireRequest, type WireProfile } from './provider-wire.js';
import { hashData } from './settlement.js';
import { n1rPolicy, n3Policy } from './types.js';

export const topics = ['daily', 'relation', 'letter', 'crisis', 'discovery', 'cultivation', 'reward', 'history'] as const;
export const g1Rubric = Object.freeze({
  literary: LITERARY_DIMENSIONS, fact: FACT_CLASSES, frame: FRAMES, scale: [1, 5], literaryReaders: 2, factReaders: 2,
  primary: { minN3Delivered: 15, minDeliveryRateDifference: -.05, minN3Mean: 4, minPairedGain: .30,
    minWinningCases: 5, minJointFavorable: 12, requireJointAboveN1R: true, maxSevere: 0, maxUnknown: 0 },
  planned: { cases: 8, routes: 2, models: 2, firstDrafts: 32, retries: 0, cnyCap: 1 },
});
export type G1Topic = typeof topics[number];
export type G1Case = { id: string; topic: G1Topic; input: TurnInput; history: SceneHistory; orientation: string };
export type G1Model = { id: 'M1' | 'M2'; wire: WireProfile; cnyPerMillion: { inputUpper: number; output: number } };

const hex = /^[0-9a-f]{64}$/u;
const secretHash = (salt: string, text: string) => createHmac('sha256', Buffer.from(salt, 'hex')).update(text).digest('hex');

function splitRequest(data: string) {
  const { 补充 = [], ...common } = JSON.parse(data) as Record<string, unknown>;
  return { common, optional: 补充 };
}

/** Compile and compare wire objects; this module has neither credentials nor a transport. */
export function compileG1(cases: readonly G1Case[], models: readonly G1Model[], salt: string) {
  if (!hex.test(salt) || cases.length !== 8 || new Set(cases.map(row => row.id)).size !== 8 ||
      topics.some(topic => cases.filter(row => row.topic === topic).length !== 1) ||
      cases.some(row => !/^[a-z0-9-]{1,64}$/.test(row.id) || !row.orientation.trim()) ||
      models.length !== 2 || new Set(models.map(model => model.id)).size !== 2 ||
      new Set(models.map(model => model.wire.requestedModel)).size !== 2 ||
      models.some(model => !['M1', 'M2'].includes(model.id) || !model.wire.requestedModel || !model.wire.servedModels.length ||
        Object.values(model.cnyPerMillion).some(rate => !Number.isFinite(rate) || rate <= 0))) throw Error('G1_PLAN_INVALID');

  const cells = cases.flatMap(task => models.flatMap(model => {
    const protocol = model.wire.format === 'plain-text' ? 'plain-text-v1' : 'json-prose-v1';
    const pair = [n1rPolicy, n3Policy].map(policy => {
      const brief = compileScene(task.input, task.history, policy, 0, protocol);
      if (brief.disposition !== 'generate') throw Error('G1_NO_NARRATIVE_TASK:' + task.id);
      const request = makeAuthorRequest(brief, protocol);
      const { common, optional } = splitRequest(request.data);
      const wire = makeWireRequest(model.wire, request);
      const { inputTokenUpper, outputTokenLimit } = brief.promptBudget;
      // Byte-level tokenization can split to bytes. Include the complete wire form
      // and a framing cushion. Provider-specific token overhead remains an admission input.
      const estimatedInputUpper = Buffer.byteLength(JSON.stringify(wire)) + 512;
      if (estimatedInputUpper > inputTokenUpper) throw Error('G1_WIRE_INPUT_BOUND:' + task.id);
      const estimateCny = (inputTokenUpper * model.cnyPerMillion.inputUpper + outputTokenLimit * model.cnyPerMillion.output) / 1e6;
      return { id: [task.id, model.id, policy.id].join('|'), taskId: task.id, topic: task.topic, route: policy.id,
        model: model.id, sourceInputSha: hashData(task.input), historySha: hashData(task.history), commonSha: hashData(common),
        common, optional, brief, request, wire, wireSha: hashData(wire), estimatedInputUpper, inputTokenUpper, outputTokenLimit, estimateCny };
    });
    const [left, right] = pair;
    if (left!.commonSha !== right!.commonSha || left!.request.system !== right!.request.system ||
        hashData(left!.brief.anchors) !== hashData(right!.brief.anchors) ||
        left!.inputTokenUpper !== right!.inputTokenUpper || left!.outputTokenLimit !== right!.outputTokenLimit)
      throw Error('G1_PAIR_BASE_DRIFT:' + task.id);
    return pair;
  }));
  const worstCny = cells.reduce((sum, cell) => sum + cell.estimateCny, 0);
  return { cells: cells.sort((a, b) => secretHash(salt, a.id).localeCompare(secretHash(salt, b.id))),
    worstCny, withinProposedCap: worstCny <= g1Rubric.planned.cnyCap };
}
export type G1Cell = ReturnType<typeof compileG1>['cells'][number];

export function captureG1(cell: G1Cell, response: ProviderEvidence | null) {
  const binding = cell.brief.binding;
  let first = '';
  if (typeof response?.content === 'string') {
    first = response.content;
    if (cell.request.protocol === 'json-prose-v1') {
      try {
        const decoded = JSON.parse(first) as { prose?: unknown } | null;
        if (typeof decoded?.prose === 'string' && (!first.trim() || decoded.prose.trim())) first = decoded.prose;
      } catch { /* The full invalid response stays preserved for the custodian. */ }
    }
  }
  let delivered: string | null = null;
  let result = 'NOT_RUN';
  if (response) {
    try {
      delivered = renderDraft(parseDraft(response, cell.request.protocol), cell.brief.anchors, cell.request.protocol).prose;
      result = 'LITERARY';
    } catch (error) { result = error instanceof Error ? error.message : 'RENDER_UNAVAILABLE'; }
  }
  return { id: cell.id, binding, first, delivered, result, response, rawSha: response ? hashData(response) : null,
    wireSha: cell.wireSha, coverage: delivered ? 'READER_JUDGMENT_REQUIRED' : 'NOT_DELIVERED' };
}
export type G1Capture = ReturnType<typeof captureG1>;

/** Uses the existing score schema and two-panel freeze. The private map accounts for all planned rows. */
export function blindG1(cases: readonly G1Case[], cells: readonly G1Cell[], captures: readonly G1Capture[],
  literarySalt: string, factSalt: string, view: 'first' | 'delivered') {
  if (!hex.test(literarySalt) || !hex.test(factSalt) || literarySalt === factSalt || cells.length !== 32 || captures.length !== 32 ||
      new Set(cells.map(cell => cell.id)).size !== 32 || new Set(captures.map(row => row.id)).size !== 32) throw Error('G1_BLIND_COVERAGE');
  const byId = new Map(captures.map(row => [row.id, row]));
  const units = new Map(cases.map(row => [row.id, { id: secretHash(literarySalt, view + '|unit|' + row.id),
    orientation: row.orientation, stories: [] as { id: string; prose: string }[] }]));
  const fact: FactPacket<G1Cell['common']> = { schemaVersion: 'jx-l4e-fact-packet-v1', stories: [] };
  const map = cells.map(cell => {
    const row = byId.get(cell.id);
    if (!row || hashData(captureG1(cell, row.response)) !== hashData(row)) throw Error('G1_CAPTURE_DRIFT');
    const prose = row[view] ?? '';
    if (!prose.trim()) return { cell: cell.id, literaryId: null, factId: null, outcome: row.result };
    if (/\b(?:gpt-6-luna|deepseek-flash|n1-r)\b|<\/?(?:prose|trace)>/iu.test(prose)) throw Error('G1_BLIND_LEAK_REQUIRES_REVIEW');
    const literaryId = secretHash(literarySalt, view + '|text|' + cell.id);
    const factId = secretHash(factSalt, view + '|text|' + cell.id);
    units.get(cell.taskId)!.stories.push({ id: literaryId, prose });
    fact.stories.push({ id: factId, prose, authority: cell.common });
    return { cell: cell.id, literaryId, factId, outcome: row.result };
  });
  const byBlindId = (a: {id: string}, b: {id: string}) => a.id.localeCompare(b.id);
  const literary: LiteraryPacket = { schemaVersion: 'jx-l4e-literary-packet-v1',
    units: [...units.values()].filter(unit => unit.stories.length).sort(byBlindId) };
  for (const unit of literary.units) unit.stories.sort(byBlindId);
  fact.stories.sort(byBlindId);
  return { literary, fact, map, mapCommitment: hashData(map).slice(7) };
}
export const freezeG1Scores = sealReviews;
