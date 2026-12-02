
import { describe, expect, it } from 'vitest';
import { sceneSpec, type SceneView } from './index.js';

const view: SceneView = {
  saveId: 'scene-save', ruleVersion: 'candidate', canonVersion: 'candidate-canon', canonArtifactHash: null,
  place: { id: 'loc_luhuadu', label: '芦花渡' }, gameMinute: 300, revision: 0,
  branchId: 'root', knownFacts: [], currentFacts: [], visibleObjects: [{ id: 'obj_ferry', label: '船' }],
};

describe('SceneSpec v0', () => {
  it('uses authoritative time without changing the local presentation seed', () => {
    const first = sceneSpec(view, 'public-seed');
    const later = sceneSpec({ ...view, gameMinute: 630 }, 'public-seed');
    expect(first).toEqual(sceneSpec(view, 'public-seed'));
    expect(later.seed).toEqual(first.seed);
    expect(later.light.sun!.altitudeDeg).toBeGreaterThan(first.light.sun!.altitudeDeg);
    expect(sceneSpec({ ...view, branchId: 'fork' }, 'public-seed').seed).not.toEqual(first.seed);
    expect(first.fallback.altText).toBe('芦花渡 · 05:00');
    for (const frame of first.cameraFamilies) {
      for (const [x, y, width, height] of Object.values(frame.safeAreas)) {
        expect([x, y, width, height].every(value => value > 0)).toBe(true);
        expect(x + width).toBeLessThanOrEqual(1);
        expect(y + height).toBeLessThanOrEqual(1);
      }
    }
  });

  it('uses the confirmed local clearance for rocks and their evidence anchor', () => {
    const atRock = { ...view, place: { id: 'loc_wangqitai', label: '望气台' },
      visibleObjects: [{ id: 'obstacle_rockslide', label: '落石' }],
      currentFacts: [{ id: 'clue_rockslide', label: '堵渡' }],
      knownFacts: [{ id: 'clue_rockslide', label: '堵渡' }] };
    expect(sceneSpec(atRock, 'seed').anchors).toHaveLength(2);
    expect(sceneSpec({ ...atRock, obstacleCleared: true }, 'seed')).toMatchObject({
      clearance: true, anchors: [{ kind: 'ambient' }],
    });
    expect(sceneSpec({ ...atRock, obstacleCleared: true, place: {id:'loc_zheguiping', label:'折桂坪'} }, 'seed').clearance).toBe(false);
  });

  it('binds only a learned fact on a currently visible object at this location', () => {
    const facts = [{ id: 'clue_ferry_stuck', label: '渡槽淤浅' }, { id: 'clue_rockslide', label: '落石堵槽' }];
    expect(sceneSpec(view, 'seed').anchors).toEqual([{ id: 'ambient:sky', kind: 'ambient', label: '天空' }]);
    const spec = sceneSpec({ ...view, knownFacts: facts, currentFacts: facts }, 'seed');
    expect(spec.anchors).toContainEqual({ id: 'fact:clue_ferry_stuck', kind: 'fact', factId: 'clue_ferry_stuck', objectId: 'obj_ferry', label: '渡槽淤浅' });
    expect(JSON.stringify(spec)).not.toContain('clue_rockslide');
    expect(sceneSpec({ ...view, knownFacts: facts, currentFacts: facts, visibleObjects: [] }, 'seed').anchors).toHaveLength(1);
    expect(sceneSpec({ ...view, place: { id: 'generic', label: '远处' } }, 'seed')).toMatchObject({
      light: { sun: null, moon: null }, cameraFamilies: [], fallback: { kind: 'text' },
    });
  });

  it('keeps historical knowledge without rebinding a retired obstruction to the current ferry', () => {
    const blocked = { id: 'clue_ferry_stuck', label: '渡槽淤浅' };
    const staticClue = { id: 'clue_ferry_scrubbed', label: '船底芦籽' };
    const projected = sceneSpec({ ...view, knownFacts: [blocked, staticClue], currentFacts: [staticClue], obstacleCleared: true }, 'seed');
    expect(projected.anchors.filter(anchor => anchor.kind === 'fact').map(anchor => anchor.factId)).toEqual(['clue_ferry_scrubbed']);
    expect(projected.stand).toMatchObject({ saveId: view.saveId, ruleVersion: view.ruleVersion,
      canonVersion: view.canonVersion, canonArtifactHash: null });
  });

  it('never binds an unknown fact merely because the caller listed it as current', () => {
    const projected = sceneSpec({ ...view, currentFacts: [{ id: 'clue_ferry_stuck', label: '未获知' }] }, 'seed');
    expect(projected.anchors).toEqual([{ id: 'ambient:sky', kind: 'ambient', label: '天空' }]);
  });
});
