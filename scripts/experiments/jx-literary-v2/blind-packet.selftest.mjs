/**
 * Minimal negative tests for blind-packet.mjs. Pure functions only: no journal files, no network.
 * Guards the two properties that matter before a live run: one arm per trajectory view, and no
 * unblinding map inside the repository (including via an explicit --map path).
 */
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { assertMapOutsideRepo, buildPacket, repoRoot } from './blind-packet.mjs';

const results = [];
const assert = (condition, message) => { if (!condition) throw new Error(message); };
async function scenario(name, fn) { try { await fn(); results.push({ name, status: 'PASS' }); } catch (error) { results.push({ name, status: 'FAIL', error: error?.message ?? String(error) }); } }

function fixture({ withMissing = false } = {}) {
  const key = {}; const rows = {}; let counter = 0;
  for (const arm of ['baseline', 'jx-v2']) for (let scene = 1; scene <= 6; scene++) {
    if (withMissing && arm === 'jx-v2' && scene === 4) continue;
    const blindId = String(++counter).padStart(24, '0');
    key[`daily-human|1|${arm}|${scene}`] = { blindId, trackId: 'daily-human', sample: 1, arm, scene };
    rows[blindId] = { blindId, scene, status: 'GENERATED_UNREVIEWED', output: `第${scene}场｜${arm === 'baseline' ? 'K1' : 'K2'}｜正文` };
  }
  return { journal: { rows }, key };
}

await scenario('trajectory view: two fixed labels, six scenes each, one arm per trajectory, no cross-arm mixing', async () => {
  const { journal, key } = fixture();
  const { packet, labelMap, leaks } = buildPacket({ journal, key, salt: 'fixed-salt' });
  const pair = packet.pairs[0];
  assert(pair.trajectories.length === 2, `trajectories ${pair.trajectories.length}`);
  assert(pair.trajectories.map(t => t.label).join() === 'T1,T2', 'fixed trajectory labels');
  assert(pair.trajectories.every(t => t.scenes.length === 6 && t.complete), 'six scenes, complete');
  for (const trajectory of pair.trajectories) {
    const arms = new Set(trajectory.scenes.map(s => s.text.match(/K[12]/)[0]));
    assert(arms.size === 1, `trajectory ${trajectory.label} mixes arms: ${[...arms]}`);
  }
  assert(new Set(pair.trajectories.map(t => t.scenes[0].text.match(/K[12]/)[0])).size === 2, 'the two trajectories are different arms');
  assert(!leaks, 'no arm label in the structure');
  for (const label of ['T1', 'T2']) assert(labelMap.trajectory[`${pair.pairId}|${label}`].blindIds.length === 6, `${label} maps six blind ids`);
  // Same salt reproduces the same labels; a different salt does not have to.
  assert(JSON.stringify(buildPacket({ journal, key, salt: 'fixed-salt' }).packet) === JSON.stringify(packet), 'deterministic for a given salt');
});

await scenario('scene view: exactly two variants per scene, A/B distinct, and independent of the trajectory labels', async () => {
  const { journal, key } = fixture();
  const { packet } = buildPacket({ journal, key, salt: 's' });
  const pair = packet.pairs[0];
  assert(pair.scenes.length === 6, `scenes ${pair.scenes.length}`);
  for (const scene of pair.scenes) {
    assert(scene.variants.length === 2, `scene ${scene.scene} variants ${scene.variants.length}`);
    assert(new Set(scene.variants.map(v => v.label)).size === 2, `scene ${scene.scene} labels collide`);
    assert(new Set(scene.variants.map(v => v.text)).size === 2, `scene ${scene.scene} duplicates text`);
  }
});

await scenario('missing scene in one arm is reported, not silently merged into the other arm', async () => {
  const { journal, key } = fixture({ withMissing: true });
  const { packet } = buildPacket({ journal, key, salt: 's' });
  const pair = packet.pairs[0];
  assert(pair.trajectoriesComplete === false, 'pair marked incomplete');
  const broken = pair.trajectories.find(t => !t.complete);
  assert(broken && broken.missingScenes.join() === '4' && broken.scenes.length === 5, 'missing scene 4 reported');
  assert(pair.scenes.find(s => s.scene === 4).variants.length === 1, 'scene 4 keeps the one present variant');
});

await scenario('unblinding map outside the repository only, including explicit --map paths', async () => {
  for (const bad of [join(repoRoot, 'jx-packet-map.json'), join(repoRoot, 'docs', 'research', 'x.json'), join(repoRoot, 'dist', 'm.json'), resolve(repoRoot)]) {
    let caught; try { assertMapOutsideRepo(bad); } catch (error) { caught = error.message; }
    assert(caught === 'BLIND_MAP_INSIDE_REPOSITORY', `${bad} → ${caught}`);
  }
  assert(assertMapOutsideRepo(join(tmpdir(), 'jx-map.json')).endsWith('jx-map.json'), 'outside path accepted');
});

const failed = results.filter(r => r.status === 'FAIL');
console.log(JSON.stringify({ status: failed.length ? 'SELFTEST_FAILED' : 'SELFTEST_PASSED', scenarios: results }, null, 2));
process.exit(failed.length ? 1 : 0);
