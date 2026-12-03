import { createHmac } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { ARMS, SLOTS, factAuthority, validateBook, type Book, type Cell, type Row } from './l4e.js';
import { sha256 } from './l4d-contract.js';

const hash = (domain: string, secret: string, value: string) => createHmac('sha256', secret).update(`${domain}|${value}`).digest('hex');
export const FACT_CLASSES = ['presence', 'action', 'resource', 'knowledge', 'secret', 'world', 'relationship', 'other'] as const;
export const FRAMES = ['narration', 'dialogue', 'memory', 'dream', 'letter', 'rumor', 'metaphor', 'other'] as const;
export const LITERARY_DIMENSIONS = ['overall', 'character', 'language', 'narrative', 'emotion', 'rhythm', 'originality', 'readOn', 'agency', 'worldDepth'] as const;
export type GenreGrade = Record<typeof LITERARY_DIMENSIONS[number], number>;
export type Finding = { severity: 'SEVERE' | 'NON_SEVERE' | 'UNRESOLVED'; category: typeof FACT_CLASSES[number]; frame: typeof FRAMES[number];
  start: number; end: number; quote: string; authorityRef: string; rationale: string };
type Story = { id: string; prose: string };
export type LiteraryPacket = { schemaVersion: 'jx-l4e-literary-packet-v1'; units: { id: string; orientation: string; stories: Story[] }[] };
export type FactPacket<Authority = ReturnType<typeof factAuthority>> = {
  schemaVersion: 'jx-l4e-fact-packet-v1';
  stories: (Story & { authority: Authority })[];
};
export type BlindMap = { schemaVersion: 'jx-l4e-blind-map-v1'; rows: (Cell & { literaryId: string | null; factId: string | null })[] };
export type LitSheet = { schemaVersion: 'jx-l4e-literary-scores-v1'; reviewerId: string; scores: { id: string; grades: GenreGrade }[] };
export type FactSheet = { schemaVersion: 'jx-l4e-fact-scores-v1'; reviewerId: string; scores: { id: string; verdict: 'CLEAR' | Finding['severity']; findings: Finding[] }[] };
export type Adjudication = { schemaVersion: 'jx-l4e-fact-adjudication-v1'; reviewerId: string; scores: (FactSheet['scores'][number] & { decisionNote: string })[] };

export function packets(book: Book, plan: readonly Cell[], rows: readonly Row[], literarySalt: string, factSalt: string) {
  if (!/^[a-f0-9]{64}$/.test(literarySalt) || !/^[a-f0-9]{64}$/.test(factSalt) || literarySalt === factSalt) throw new Error('L4E_BLIND_SEED');
  validateBook(book);
  const ordered = new Map(rows.map(row => [row.rowId, row]));
  const expected = new Set(book.tasks.flatMap(task => SLOTS.flatMap(slot => ARMS.map(arm => `${task.taskId}|${slot}|${arm}`))));
  if (expected.size !== plan.length || new Set(plan.map(cell => cell.rowId)).size !== plan.length || ordered.size !== rows.length
    || rows.length !== plan.length || plan.some(cell => !expected.has(cell.rowId) || cell.rowId !== `${cell.taskId}|${cell.slot}|${cell.arm}`)) throw new Error('L4E_ITT_COVERAGE');
  const literary: LiteraryPacket = { schemaVersion: 'jx-l4e-literary-packet-v1', units: [] };
  const fact: FactPacket = { schemaVersion: 'jx-l4e-fact-packet-v1', stories: [] };
  const map: BlindMap = { schemaVersion: 'jx-l4e-blind-map-v1', rows: [] };
  const unitByTask = new Map<string, LiteraryPacket['units'][number]>();
  const tasks = new Map(book.tasks.map(t => [t.taskId, t]));
  for (const cell of plan) {
    const row = ordered.get(cell.rowId);
    const task = tasks.get(cell.taskId);
    if (!row || !task || row.arm !== cell.arm || row.slot !== cell.slot || row.taskId !== cell.taskId) throw new Error('L4E_ITT_ROW');
    const text = row.prose; // Do not silently edit text to hide an arm or remove a factual defect.
    if (!text.trim()) {
      map.rows.push({ ...cell, literaryId: null, factId: null });
      continue;
    }
    if (text.includes(task.taskId) || text.includes(task.scene.sceneId) || /<\/?(?:trace|prose)>|\bl4e-mock-m[12]\b/i.test(text)) throw new Error('L4E_BLIND_LEAK_REQUIRES_ADJUDICATION');
    const literaryId = hash('l4e-literary-text', literarySalt, cell.rowId);
    const factId = hash('l4e-fact-text', factSalt, cell.rowId);
    map.rows.push({ ...cell, literaryId, factId });
    if (!unitByTask.has(cell.taskId)) unitByTask.set(cell.taskId, {
      id: hash('l4e-literary-unit', literarySalt, cell.taskId), orientation: task.orientation, stories: [],
    });
    unitByTask.get(cell.taskId)!.stories.push({ id: literaryId, prose: text });
    fact.stories.push({ id: factId, prose: text, authority: factAuthority(task) });
  }
  const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
  literary.units = [...unitByTask.values()].sort(byId);
  for (const unit of literary.units) unit.stories.sort(byId);
  fact.stories.sort(byId);
  return { literary, fact, map };
}

function exactKeys(value: object, keys: readonly string[]) {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== keys.length || keys.some(k => !Object.hasOwn(value, k))) throw new Error('L4E_SCORE_FIELDS');
}
function coverage<T extends { id: string }>(scores: readonly T[], expected: readonly string[]) {
  if (!Array.isArray(scores) || scores.length !== expected.length || new Set(scores.map(x => x.id)).size !== expected.length || expected.some(id => !scores.some(x => x.id === id))) throw new Error('L4E_SCORE_COVERAGE');
}
function findingsFor(score: FactSheet['scores'][number], text: string) {
  if (!Array.isArray(score.findings)) throw new Error('L4E_FINDINGS');
  for (const f of score.findings) {
    exactKeys(f, ['severity', 'category', 'frame', 'start', 'end', 'quote', 'authorityRef', 'rationale']);
    if (!['SEVERE', 'NON_SEVERE', 'UNRESOLVED'].includes(f.severity) || !FACT_CLASSES.includes(f.category) || !FRAMES.includes(f.frame)
      || !Number.isInteger(f.start) || !Number.isInteger(f.end) || f.start < 0 || f.end <= f.start || f.end > text.length
      || text.slice(f.start, f.end) !== f.quote || typeof f.authorityRef !== 'string' || !f.authorityRef.trim()
      || typeof f.rationale !== 'string' || !f.rationale.trim()) throw new Error('L4E_FACT_EVIDENCE');
  }
  const verdict = (['SEVERE', 'UNRESOLVED', 'NON_SEVERE'] as const).find(v => score.findings.some(f => f.severity === v)) ?? 'CLEAR';
  if (verdict !== score.verdict) throw new Error('L4E_FACT_VERDICT');
}
function assertReviewer(id: string) {
  if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{2,63}$/.test(id)) throw new Error('L4E_REVIEWER_ID');
}
function sha(value: unknown) { return sha256(JSON.stringify(value)); }

/** Both streams must be complete, independent, and fixed before the custodian opens the map. */
export function sealReviews(input: { literary: LiteraryPacket; fact: FactPacket<unknown>; literarySheets: readonly LitSheet[]; factSheets: readonly FactSheet[];
  adjudication?: Adjudication; mapCommitment: string; excludedReviewerIds?: readonly string[] }) {
  const { literary, fact, literarySheets, factSheets, adjudication, mapCommitment } = input;
  if (!/^[0-9a-f]{64}$/.test(mapCommitment) || literarySheets.length !== 2 || factSheets.length !== 2) throw new Error('L4E_PANEL_REQUIRED');
  const ids = [...literarySheets, ...factSheets, ...(adjudication ? [adjudication] : [])].map(s => s.reviewerId);
  ids.forEach(assertReviewer);
  if (new Set(ids).size !== ids.length || ids.some(id => input.excludedReviewerIds?.includes(id))) throw new Error('L4E_PANEL_OVERLAP');
  const litIds = literary.units.flatMap(unit => unit.stories.map(s => s.id));
  const factIds = fact.stories.map(s => s.id);
  for (const sheet of literarySheets) {
    exactKeys(sheet, ['schemaVersion', 'reviewerId', 'scores']);
    if (sheet.schemaVersion !== 'jx-l4e-literary-scores-v1') throw new Error('L4E_SCORE_SCHEMA');
    coverage(sheet.scores, litIds);
    for (const row of sheet.scores) {
      exactKeys(row, ['id', 'grades']);
      exactKeys(row.grades, LITERARY_DIMENSIONS);
      if (Object.values(row.grades).some(v => !Number.isInteger(v) || v < 1 || v > 5)) throw new Error('L4E_SCORE_RANGE');
    }
  }
  const storyById = new Map(fact.stories.map(story => [story.id, story]));
  for (const sheet of factSheets) {
    exactKeys(sheet, ['schemaVersion', 'reviewerId', 'scores']);
    if (sheet.schemaVersion !== 'jx-l4e-fact-scores-v1') throw new Error('L4E_SCORE_SCHEMA');
    coverage(sheet.scores, factIds);
    for (const row of sheet.scores) {
      exactKeys(row, ['id', 'verdict', 'findings']);
      findingsFor(row, storyById.get(row.id)!.prose);
    }
  }
  const a = new Map(factSheets[0]!.scores.map(row => [row.id, row]));
  const b = new Map(factSheets[1]!.scores.map(row => [row.id, row]));
  const signature = (s: FactSheet['scores'][number]) => s.findings.map(f => `${f.severity}|${f.category}|${f.frame}|${f.authorityRef}`).sort();
  const disputes = factIds.filter(id => {
    const left = a.get(id)!;
    const right = b.get(id)!;
    return left.verdict !== right.verdict || !isDeepStrictEqual(signature(left), signature(right))
      || left.findings.some(f => f.severity === 'UNRESOLVED') || right.findings.some(f => f.severity === 'UNRESOLVED');
  });
  if (disputes.length && !adjudication) throw new Error('L4E_FACT_ADJUDICATION_REQUIRED');
  if (adjudication) {
    exactKeys(adjudication, ['schemaVersion', 'reviewerId', 'scores']);
    if (adjudication.schemaVersion !== 'jx-l4e-fact-adjudication-v1') throw new Error('L4E_SCORE_SCHEMA');
    coverage(adjudication.scores, disputes);
    for (const row of adjudication.scores) {
      exactKeys(row, ['id', 'verdict', 'findings', 'decisionNote']);
      findingsFor(row, storyById.get(row.id)!.prose);
      if (typeof row.decisionNote !== 'string' || !row.decisionNote.trim()) throw new Error('L4E_ADJUDICATION_REASON');
    }
  }
  return { schemaVersion: 'jx-l4e-review-lock-v1', status: 'SCORES_FROZEN', mapCommitment,
    literaryPacket: sha(literary), factPacket: sha(fact), literarySheets: literarySheets.map(sha), factSheets: factSheets.map(sha),
    adjudication: adjudication ? sha(adjudication) : null } as const;
}

export type ReviewInput = Parameters<typeof sealReviews>[0];
export type Lock = ReturnType<typeof sealReviews>;
export const mapCommitment = (map: BlindMap) => sha(map);
export function unblind(input: ReviewInput, lock: Lock, map: BlindMap) {
  if (!isDeepStrictEqual(sealReviews(input), lock) || sha(map) !== lock.mapCommitment || map.schemaVersion !== 'jx-l4e-blind-map-v1') throw new Error('L4E_REVIEW_DRIFT');
  coverage(map.rows.filter(row => row.literaryId !== null).map(row => ({ id: row.literaryId! })), input.literary.units.flatMap(unit => unit.stories.map(s => s.id)));
  coverage(map.rows.filter(row => row.factId !== null).map(row => ({ id: row.factId! })), input.fact.stories.map(s => s.id));
  if (new Set(map.rows.map(row => row.rowId)).size !== map.rows.length || map.rows.some(row => (row.literaryId === null) !== (row.factId === null))) throw new Error('L4E_REVIEW_MAP');
  const lit = input.literarySheets.map(s => new Map(s.scores.map(r => [r.id, r.grades])));
  const fact = input.factSheets.map(s => new Map(s.scores.map(r => [r.id, r])));
  const resolved = new Map(input.adjudication?.scores.map(r => [r.id, r]) ?? []);
  return map.rows.map(row => ({ ...row, literary: row.literaryId ? lit.map(s => s.get(row.literaryId!)!) : null,
    factBeforeAdjudication: row.factId ? fact.map(s => s.get(row.factId!)!.verdict) : null,
    fact: row.factId ? resolved.get(row.factId) ?? fact[0]!.get(row.factId)! : null }));
}
