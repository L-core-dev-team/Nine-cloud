import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMockTaskSet, mockFetch } from '../../src/narrative-engine/experiment/l4d-mock.js';
import { validOutput, paymentInversionOutput } from '../../src/narrative-engine/fixtures.js';
import { EXPERIMENT, mockCell, planBook, type Book, type Row } from '../../src/narrative-engine/experiment/l4e.js';
import { LITERARY_DIMENSIONS, mapCommitment, packets, sealReviews, unblind, type FactSheet, type GenreGrade, type LitSheet } from '../../src/narrative-engine/experiment/l4e-review.js';

const args = process.argv.slice(2);
if (args.length !== 1 || !isAbsolute(args[0]!)) throw new Error('L4E_OFFLINE_ONLY: provide one absolute new output directory');
const target = resolve(args[0]!);
const repo = await realpath(fileURLToPath(new URL('../../../../', import.meta.url)));
const parent = await realpath(dirname(target));
const within = (base: string, path: string) => {
  const rel = relative(base, path);
  return rel === '' || (!isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`));
};
if (within(repo, parent) || within(parent, repo) && target === repo) throw new Error('L4E_PRIVATE_OUTPUT_OUTSIDE_REPO');
// Exclusive rehearsal directory: never overwrite private evidence or an earlier run.
await mkdir(target);
const emit = async (name: string, value: unknown) => {
  const bytes = JSON.stringify(value, null, 2) + '\n';
  await writeFile(join(target, name), bytes, { encoding: 'utf8', flag: 'wx' });
  return createHash('sha256').update(bytes).digest('hex');
};
const tasks = buildMockTaskSet().tasks.slice(0, 3).map((task, i) => ({ ...task,
  orientation: '一场雨中的市井交谈。',
  ...(i === 0 ? { prior: { version: 1 as const, entries: [{ commitId: 'fixture-prior', sceneId: 'seed-old', turnId: 'seed-turn', revision: 0,
    prose: '昨日她用一片碎瓷压住账纸。', factLabels: [], threadIds: [], styleNotes: ['给你添半盏茶。'] }], signals: [] } } : {}),
}));
const book: Book = { schemaVersion: 'jx-narrative-l4e-taskbook-v1', stage: 'MOCK_ONLY', disclosure: 'PUBLIC_SYNTHETIC',
  authorId: 'mock-author', verifierId: 'mock-verifier', tasks };
const { choices } = await (await mockFetch('https://l4e.invalid', { body: JSON.stringify({ note: '只叙述已提交回执中的结果' }) })).json();
const generationSeed = randomBytes(32).toString('hex');
const plan = planBook(book, generationSeed);
const rows: Row[] = [];
for (const cell of plan) {
  // Empty and rejected cells intentionally exercise the ITT/no-survivor-filter rules.
  rows.push(await mockCell(book, cell, arm => arm === 'N0' ? (cell.taskId === tasks[2]!.taskId && cell.slot === 'M2' ? '' : choices[0].message.content)
    : arm === 'N1' && cell.taskId === tasks[0]!.taskId ? paymentInversionOutput : validOutput));
}
const p = packets(book, plan, rows, randomBytes(32).toString('hex'), randomBytes(32).toString('hex'));
const grades = Object.fromEntries(LITERARY_DIMENSIONS.map(k => [k, 3])) as GenreGrade;
const literarySheets: LitSheet[] = ['mock-literary-1', 'mock-literary-2'].map(reviewerId => ({ schemaVersion: 'jx-l4e-literary-scores-v1', reviewerId,
  scores: p.literary.units.flatMap(unit => unit.stories.map(story => ({ id: story.id, grades })) ) }));
const factSheets: FactSheet[] = ['mock-fact-1', 'mock-fact-2'].map(reviewerId => ({ schemaVersion: 'jx-l4e-fact-scores-v1', reviewerId,
  scores: p.fact.stories.map(story => {
    const quote = '你把三块灵石收进袖里';
    const start = story.prose.indexOf(quote);
    return start < 0 ? { id: story.id, verdict: 'CLEAR', findings: [] } : { id: story.id, verdict: 'SEVERE', findings: [
      { severity: 'SEVERE', category: 'resource', frame: 'narration', start, end: start + quote.length,
        quote, authorityRef: 'resources[0]', rationale: '合成反例的收付方向与权威资源变动相反。' },
    ] };
  }) }));
const review = { ...p, literarySheets, factSheets, mapCommitment: mapCommitment(p.map), excludedReviewerIds: [book.authorId, book.verifierId] };
const lock = sealReviews(review);
const unblinded = unblind(review, lock, p.map);
const files = {
  journal: await emit('fixture-journal.json', { experiment: EXPERIMENT, stage: book.stage, generationSeed, plan, rows }),
  literary: await emit('fixture-literary-packet.json', p.literary), fact: await emit('fixture-fact-packet.json', p.fact),
  scoring: await emit('fixture-sheets.json', { literarySheets, factSheets }), lock: await emit('fixture-review-lock.json', lock),
  map: await emit('fixture-private-map.json', p.map), analysis: await emit('fixture-unblinded.json', { stage: book.stage, rows: unblinded.map((row, i) => ({
    ...row, stratum: book.tasks.find(task => task.taskId === row.taskId)!.stratum, generationStatus: rows[i]!.status,
  })) }),
};
const summary = { experiment: EXPERIMENT, status: 'MOCK_ONLY_NOT_ADOPTION_EVIDENCE', realRequests: 0, realApiCostCny: 0,
  mockCalls: rows.filter(r => r.call).length, planned: plan.length, rejected: rows.filter(r => r.status === 'DETERMINISTIC_REJECT').length,
  unreviewable: unblinded.filter(x => !x.literary).length, reviewedByEachPanel: p.fact.stories.length, hashes: files };
await emit('fixture-summary.json', summary);
if (!(await readFile(join(target, 'fixture-summary.json'), 'utf8')).includes('MOCK_ONLY_NOT_ADOPTION_EVIDENCE')) throw new Error('L4E_OFFLINE_INTEGRITY');
console.log(JSON.stringify(summary, null, 2));
