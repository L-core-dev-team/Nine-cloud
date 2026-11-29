/**
 * Negative tests for holdout-freeze.mjs. Pure functions and a temp directory; no journal, no network.
 * The fixture below is a schema probe, not a story: real題面 must come from an independent author.
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { adoptionLineSha, buildFrozen, configOf, loadEventTypes, validateDraft, verifyFreeze, writeFrozen } from './holdout-freeze.mjs';

const results = [];
const assert = (condition, message) => { if (!condition) throw new Error(message); };
async function scenario(name, fn) { try { await fn(); results.push({ name, status: 'PASS' }); } catch (error) { results.push({ name, status: 'FAIL', error: error?.message ?? String(error) }); } }

const eventTypes = await loadEventTypes();
const EVENTS = ['talk.occurred', 'move.arrived', 'observe.result', 'item.acquired', 'combat.resolved', 'cultivate.attempted'];
const draft = ({ tracks = 3, disclosure = 'PRIVATE', adoptionEligible = true, preparedBy = 'independent-panel', preparedWithout = ['reading-draft-v2', 'runtime-guidance'], mutate } = {}) => {
  const body = {
    holdoutId: 'fixture',
    disclosure,
    adoptionEligible,
    independence: { preparedBy, preparedWithout, previouslyPublic: false },
    tracks: Array.from({ length: tracks }, (_, t) => ({
      trackId: `probe-${t + 1}`,
      scenes: Array.from({ length: 6 }, (_, i) => ({
        scene: i + 1,
        playerIntent: `第 ${i + 1} 场：做一件具体的小事，导致下一场必须处理它的后果。`,
        event: EVENTS[(t + i) % EVENTS.length],
        facts: [`事实 ${i + 1}a`, `事实 ${i + 1}b`],
      })),
    })),
  };
  mutate?.(body);
  return body;
};
const config = configOf({ model: 'deepseek-flash', modelVersion: 'DeepSeek-V4.1-Flash-1017', candidateSha: 'x' });
const evaluationText = await readFile('D:/Nine-cloud-wt/jx-literary-v2/docs/research/jx-narrative-literary-v2/evaluation-v2.md', 'utf8');

await scenario('valid private draft freezes to 72 generations with a 12-call pilot', async () => {
  const { manifest, frozenText, frozen } = buildFrozen({ draft: draft(), config, candidateSha: 'abcdef1', eventTypes, evaluationText, frozenAt: '2026-11-29T00:00:00.000Z' });
  assert(manifest.plan.generationCount === 72, `plan ${manifest.plan.generationCount}`);
  assert(manifest.plan.pilot.calls === 12 && manifest.plan.pilot.pair === 'probe-1/1', 'pilot is one pair');
  assert(manifest.adoptionEligible === true && frozen.disclosure === 'PRIVATE', 'adoption eligible');
  assert(verifyFreeze({ frozenText, manifest, evaluationText }).length === 0, 'self-consistent');
});

await scenario('structural faults are refused, each with its own code', async () => {
  const cases = [
    [() => draft({ mutate: d => { d.tracks[0].scenes.pop(); } }), /track\[0\]\.sceneCount/],
    [() => draft({ mutate: d => { d.tracks[0].scenes[2].scene = 5; } }), /scene\[2\]\.order/],
    [() => draft({ mutate: d => { d.tracks[1].trackId = d.tracks[0].trackId; } }), /duplicateId/],
    [() => draft({ mutate: d => { d.tracks[0].scenes[0].event = 'relationship.changed'; } }), /event:relationship\.changed/],
    [() => draft({ mutate: d => { d.tracks[0].scenes[0].playerIntent = '太短'; } }), /scene\[0\]\.intent/],
    [() => draft({ mutate: d => { d.tracks[0].scenes[0].facts = []; } }), /scene\[0\]\.facts/],
    [() => draft({ mutate: d => { d.tracks[0].scenes[0].facts = [d.tracks[0].scenes[0].playerIntent]; } }), /facts\.restatesIntent/],
    [() => draft({ tracks: 2 }), /TRACK_COUNT/],
  ];
  for (const [make, pattern] of cases) {
    let caught; try { buildFrozen({ draft: make(), config, candidateSha: 'abcdef1', eventTypes, evaluationText, frozenAt: 'x' }); } catch (error) { caught = error.message; }
    assert(caught && pattern.test(caught), `${pattern} → ${caught}`);
  }
});

await scenario('independence declaration: the implementer cannot sign, and undisclosed access is refused', async () => {
  for (const preparedBy of ['GLM 5.4', 'glm-5.4', 'Kimi K3.1 Pro']) {
    let caught; try { buildFrozen({ draft: draft({ preparedBy }), config, candidateSha: 'abcdef1', eventTypes, evaluationText, frozenAt: 'x' }); } catch (error) { caught = error.message; }
    assert(caught === 'HOLDOUT_INVALID:INDEPENDENCE_SELF_AUTHORED', `${preparedBy} → ${caught}`);
  }
  for (const preparedWithout of [[], ['nothing in particular']]) {
    let caught; try { buildFrozen({ draft: draft({ preparedWithout }), config, candidateSha: 'abcdef1', eventTypes, evaluationText, frozenAt: 'x' }); } catch (error) { caught = error.message; }
    assert(/INDEPENDENCE_PREPARED_WITHOUT|INDEPENDENCE_ACCESS_UNDECLARED/.test(caught ?? ''), `${JSON.stringify(preparedWithout)} → ${caught}`);
  }
});

await scenario('a public holdout can never be adoption evidence', async () => {
  let caught; try { buildFrozen({ draft: draft({ disclosure: 'PUBLIC', adoptionEligible: true }), config, candidateSha: 'abcdef1', eventTypes, evaluationText, frozenAt: 'x' }); } catch (error) { caught = error.message; }
  assert(caught === 'HOLDOUT_INVALID:PUBLIC_CANNOT_BE_ADOPTION_GRADE', `public → ${caught}`);
  const pilot = buildFrozen({ draft: draft({ disclosure: 'PUBLIC', adoptionEligible: false }), config, candidateSha: 'abcdef1', eventTypes, evaluationText, frozenAt: 'x' });
  assert(pilot.manifest.adoptionEligible === false, 'public pilot marked non-adoption');
  const already = draft();
  already.independence.previouslyPublic = true;
  let second; try { buildFrozen({ draft: already, config, candidateSha: 'abcdef1', eventTypes, evaluationText, frozenAt: 'x' }); } catch (error) { second = error.message; }
  assert(second === 'HOLDOUT_INVALID:INDEPENDENCE_ALREADY_PUBLIC', `previously public → ${second}`);
});

await scenario('freeze is immutable: identical is idempotent, any real change needs a new version', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'jx-freeze-'));
  try {
    const outPath = join(dir, 'frozen.json'); const manifestPath = join(dir, 'manifest.json');
    const first = buildFrozen({ draft: draft(), config, candidateSha: 'abcdef1', eventTypes, evaluationText, frozenAt: 't1' });
    assert((await writeFrozen({ outPath, manifestPath, ...first })).written === true, 'first write');
    const again = buildFrozen({ draft: draft(), config, candidateSha: 'abcdef1', eventTypes, evaluationText, frozenAt: 't2' });
    const second = await writeFrozen({ outPath, manifestPath, ...again });
    assert(second.written === false && second.reason === 'IDENTICAL_FREEZE_EXISTS', `idempotent → ${JSON.stringify(second)}`);
    const changed = buildFrozen({ draft: draft({ mutate: d => { d.tracks[0].scenes[0].facts = ['改了事实']; } }), config, candidateSha: 'abcdef1', eventTypes, evaluationText, frozenAt: 't3' });
    let caught; try { await writeFrozen({ outPath, manifestPath, ...changed }); } catch (error) { caught = error.message; }
    assert(caught === 'HOLDOUT_ALREADY_FROZEN', `changed → ${caught}`);
    assert(JSON.parse(await readFile(manifestPath, 'utf8')).holdoutSha256 === first.manifest.holdoutSha256, 'original manifest untouched');
  } finally { await rm(dir, { recursive: true, force: true }); }
});

await scenario('drift detection: byte change in the holdout or in the adoption line invalidates the freeze', async () => {
  const { frozenText, manifest } = buildFrozen({ draft: draft(), config, candidateSha: 'abcdef1', eventTypes, evaluationText, frozenAt: 't' });
  assert(verifyFreeze({ frozenText: frozenText.replace('事实 1a', '事实 1a '), manifest, evaluationText }).includes('HOLDOUT_SHA'), 'bytes');
  const tampered = evaluationText.replace('六对完整轨迹至少四对', '六对完整轨迹至少五对');
  assert(verifyFreeze({ frozenText, manifest, evaluationText: tampered }).includes('ADOPTION_LINE'), 'adoption line');
  const appended = evaluationText + '\n\n## 六、后续补充\n新增说明不影响已冻结的采用线。\n';
  assert(verifyFreeze({ frozenText, manifest, evaluationText: appended }).length === 0, 'an appended section is allowed');
  assert(adoptionLineSha(appended) === adoptionLineSha(evaluationText), 'adoption hash stable across appends');
});

const failed = results.filter(r => r.status === 'FAIL');
console.log(JSON.stringify({ status: failed.length ? 'SELFTEST_FAILED' : 'SELFTEST_PASSED', scenarios: results }, null, 2));
process.exit(failed.length ? 1 : 0);
