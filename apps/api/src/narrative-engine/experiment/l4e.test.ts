import { describe, it, expect, vi } from 'vitest';
import { baseScene, baseWorld, validOutput, paymentInversionOutput } from '../fixtures.js';
import type { MemorySignal } from '../types.js';
import { ARMS, mockCell, planBook, validateBook, type Arm, type Book, type Task, type Row } from './l4e.js';
import { LITERARY_DIMENSIONS, mapCommitment, packets, sealReviews, unblind, type FactSheet, type GenreGrade, type LitSheet, type Adjudication } from './l4e-review.js';

const seed = 'a'.repeat(64);
const sig = (id: string, label: string): MemorySignal => ({ id, label, sceneId: 'prior-speech', revision: 1, kind: 'event', status: 'open', visibility: 'public' });
const task: Task = {
  taskId: 'synthetic-book-test', stratum: 'social', eventType: 'talk.occurred', orientation: '旧友在渡口相遇。',
  world: baseWorld(['a-ling'], 2), scene: baseScene({
    sceneId: 'synthetic-scene-private-id', narratorMustNotState: ['真掌柜就是湖里的蛟'], withheldFactIds: ['withheld-synthetic'],
  }),
  prior: { version: 1, entries: [{ commitId: 'prior-1', sceneId: 'prior-speech', turnId: 'prior-turn', revision: 1,
    prose: '她把白瓷碎片压在摇晃的桌角下。', factLabels: [], threadIds: [], styleNotes: ['只让茶说话。'] }],
  signals: [...Array.from({ length: 30 }, (_, i) => sig(`signal-${i}`, `风铃饰片_${i}_`)),
    { ...sig('old-debt', '远年承诺不能失约'), kind: 'promise', importance: 5 }],
  },
};
const book: Book = { schemaVersion: 'jx-narrative-l4e-taskbook-v1', stage: 'MOCK_ONLY', disclosure: 'PUBLIC_SYNTHETIC',
  authorId: 'synthetic-author', verifierId: 'synthetic-verifier', tasks: [task] };
const plan = planBook(book, seed);
const cell = (arm: Arm) => plan.find(r => r.arm === arm && r.slot === 'M1')!;
const clean = '她推开一扇窗，檐下的风铃碎响。';

function reviewFixture(rows: Row[]) {
  const p = packets(book, plan, rows, 'b'.repeat(64), 'c'.repeat(64));
  const grades = Object.fromEntries(LITERARY_DIMENSIONS.map(key => [key, 3])) as GenreGrade;
  const literarySheets: LitSheet[] = ['lit-synthetic-a', 'lit-synthetic-b'].map(reviewerId => ({ schemaVersion: 'jx-l4e-literary-scores-v1', reviewerId,
    scores: p.literary.units.flatMap(unit => unit.stories.map(story => ({ id: story.id, grades: { ...grades } }))) }));
  const factSheets: FactSheet[] = ['fact-synthetic-a', 'fact-synthetic-b'].map(reviewerId => ({ schemaVersion: 'jx-l4e-fact-scores-v1', reviewerId,
    scores: p.fact.stories.map(story => ({ id: story.id, verdict: 'CLEAR', findings: [] })) }));
  return { ...p, literarySheets, factSheets, mapCommitment: mapCommitment(p.map), excludedReviewerIds: [book.authorId, book.verifierId] };
}
const syntheticRows = () => plan.map((x): Row => ({ ...x, status: 'READY_FOR_BLIND_REVIEW', prose: clean,
  trace: { stale: true }, findings: [], metrics: null, promptChars: 0, call: null }));

describe('L4e offline-only execution', () => {
  it('uses actual product and engine requests and exposes only N2 director/selected memory', async () => {
    const spy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('NO NETWORK'));
    try {
      const prompts = new Map<Arm, string>();
      const rows = await Promise.all(ARMS.map(arm => mockCell(book, cell(arm), (a, p) => {
        prompts.set(a, p);
        return a === 'N0' ? clean : validOutput;
      })));
      expect(rows.every(r => r.call?.costCny === 0 && r.status === 'READY_FOR_BLIND_REVIEW')).toBe(true);
      expect(prompts.get('N0')).toContain('只叙述已提交回执中的结果');
      expect(prompts.get('N0')).not.toContain('fact_gu_ignorant');
      expect(prompts.get('N0')).not.toContain('白瓷碎片');
      expect(prompts.get('N1')).toContain('白瓷碎片');
      expect(prompts.get('N1')).not.toContain('导演参考');
      expect(prompts.get('N2')).toContain('导演参考');
      expect(prompts.get('N2')).toContain('远年承诺不能失约');
      expect(prompts.get('N1')!.match(/风铃饰片_/g)).toHaveLength(30);
      expect(prompts.get('N2')!.match(/风铃饰片_/g)).toHaveLength(23);
      for (const prompt of prompts.values()) expect(prompt).not.toMatch(/真掌柜就是湖里的蛟|withheld-synthetic/);
      expect(task.prior!.signals).toHaveLength(31);
      expect(spy).not.toHaveBeenCalled();
    } finally { spy.mockRestore(); }
  });
  it('does not let a paid stage, arbitrary seed or forged cell run', async () => {
    const fixture = vi.fn(() => clean);
    await expect(mockCell({ ...book, stage: 'PILOT', disclosure: 'PRIVATE' }, cell('N0'), fixture)).rejects.toThrow('L4E_LIVE_DISABLED');
    await expect(mockCell(book, { ...cell('N0'), rowId: 'bogus' }, fixture)).rejects.toThrow('L4E_BAD_MOCK_CELL');
    expect(fixture).not.toHaveBeenCalled();
    expect(() => planBook(book, 'short')).toThrow('L4E_GENERATION_SEED');
    expect(planBook(book, seed)).toEqual(plan);
    expect(planBook(book, 'b'.repeat(64))).not.toEqual(plan);
    expect(new Set(plan.map(x => `${x.slot}-${x.arm}`)).size).toBe(6);
  });
  it('rejects private and future memory before planning', () => {
    const mutated = structuredClone(book);
    mutated.tasks[0]!.prior!.signals[0]!.visibility = 'private';
    expect(() => validateBook(mutated)).toThrow('L4E_BOOK_PRIOR_SIGNAL');
    const future = structuredClone(book);
    future.tasks[0]!.prior!.entries[0]!.revision = 2;
    expect(() => validateBook(future)).toThrow('L4E_BOOK_PRIOR_ENTRY');
    expect(() => validateBook({ ...book, tasks: [{ ...task, orientation: '真掌柜就是湖里的蛟' }] })).toThrow('L4E_LITERAL_DISCLOSURE_PREFLIGHT');
  });
  it('does not repair or drop a body when one structural check rejects', async () => {
    const fixture = vi.fn(() => paymentInversionOutput);
    const row = await mockCell(book, cell('N2'), fixture);
    expect(fixture).toHaveBeenCalledTimes(1);
    expect(row.status).toBe('DETERMINISTIC_REJECT');
    expect(row.findings).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'ACTION_DIRECTION', severity: 'hard' })]));
    expect(row.prose).toContain('收进袖里');
  });
  it('a trace with correct ledger still misses a novel unauthorized world claim', async () => {
    const row = await mockCell(book, cell('N1'), () => validOutput.replace('\n</prose>', '整座渡口早在千年前便已拱手归了水君。\n</prose>'));
    expect(row.status).toBe('READY_FOR_BLIND_REVIEW');
    expect(row.prose).toContain('拱手归了水君');
    expect(row.trace).not.toBeNull();
  });
});

describe('L4e separate dual review streams', () => {
  it('keeps an empty planned cell and rejected prose in ITT; sends no trace or status', () => {
    const rows = syntheticRows();
    rows[0]!.status = 'NO_USABLE_PROSE'; rows[0]!.prose = '';
    rows[1]!.status = 'DETERMINISTIC_REJECT';
    const p = reviewFixture(rows);
    expect([p.map.rows.length, p.fact.stories.length, p.literary.units[0]!.stories.length]).toEqual([6, 5, 5]);
    expect(JSON.stringify(p.literary)).not.toMatch(/synthetic-book-test|DETERMINISTIC_REJECT|authority|真掌柜|stale/);
    expect(JSON.stringify(p.fact)).not.toMatch(/synthetic-book-test|DETERMINISTIC_REJECT|stale/);
    expect(JSON.stringify(p.fact)).toContain('真掌柜');
    expect(p.map.rows[1]!.literaryId).not.toEqual(p.map.rows[1]!.factId);
    const lock = sealReviews(p);
    expect(unblind(p, lock, p.map)).toHaveLength(6);
    expect(unblind(p, lock, p.map)[0]!.literary).toBeNull();
    expect(() => reviewFixture(rows.slice(1))).toThrow('L4E_ITT_COVERAGE');
  });
  it('blocks swapped/tampered maps, scores, leakage and overlapping panels', () => {
    const rows = syntheticRows();
    const p = reviewFixture(rows);
    const lock = sealReviews(p);
    const other = structuredClone(p.map);
    other.rows.reverse();
    expect(() => unblind(p, lock, other)).toThrow('L4E_REVIEW_DRIFT');
    p.literarySheets[0]!.scores[0]!.grades.originality = 4;
    expect(() => unblind(p, lock, p.map)).toThrow('L4E_REVIEW_DRIFT');
    p.literarySheets[0]!.reviewerId = book.authorId;
    expect(() => sealReviews(p)).toThrow('L4E_PANEL_OVERLAP');
    rows[0]!.prose = `文本中回显:${task.scene.sceneId}`;
    expect(() => reviewFixture(rows)).toThrow('L4E_BLIND_LEAK_REQUIRES_ADJUDICATION');
  });
  it('requires exact evidence and third blind adjudication for factual disagreements', () => {
    const p = reviewFixture(syntheticRows());
    const row = p.factSheets[0]!.scores[0]!;
    row.verdict = 'UNRESOLVED'; row.findings = [{ severity: 'UNRESOLVED', category: 'world', frame: 'narration', start: 0, end: 1,
      quote: '错', authorityRef: 'place', rationale: '合成演练。' }];
    expect(() => sealReviews(p)).toThrow('L4E_FACT_EVIDENCE');
    row.findings[0]!.quote = clean[0]!;
    expect(() => sealReviews(p)).toThrow('L4E_FACT_ADJUDICATION_REQUIRED');
    const adjudication: Adjudication = { schemaVersion: 'jx-l4e-fact-adjudication-v1', reviewerId: 'fact-synthetic-third',
      scores: [{ id: row.id, verdict: 'CLEAR', findings: [], decisionNote: '合成分歧流程；证据不支持定为错误。' }] };
    const input = { ...p, adjudication };
    expect(unblind(input, sealReviews(input), p.map).find(x => x.factId === row.id)!.fact?.verdict).toBe('CLEAR');
  });
});
