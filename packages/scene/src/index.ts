
import { formatClock, hashParts, moonAtGameMinute, PROLOGUE_PLACES, sunAtGameMinute, worldTimeAt } from '@jiuxiao/world';

type NamedId = { id: string; label: string };

export interface SceneView {
  saveId: string;
  ruleVersion: string;
  canonVersion: string;
  canonArtifactHash: string | null;
  obstacleCleared?: boolean;
  revision: number;
  branchId: string;
  gameMinute: number;
  place: NamedId;
  sublocationId?: string | null;
  knownFacts: readonly NamedId[];
  currentFacts: readonly NamedId[];
  visibleObjects: readonly NamedId[];
}

type CameraFamily = 'wide' | 'approach' | 'interaction' | 'detail';

const frames: Record<CameraFamily, Record<'wide' | 'tablet' | 'phone', readonly [number, number, number, number]>> = {
  wide: { wide: [.08, .1, .84, .62], tablet: [.1, .1, .8, .52], phone: [.12, .08, .76, .4] },
  approach: { wide: [.14, .12, .72, .62], tablet: [.12, .1, .76, .6], phone: [.10, .08, .8, .5] },
  interaction: { wide: [.2, .16, .6, .57], tablet: [.16, .12, .68, .57], phone: [.12, .1, .76, .51] },
  detail: { wide: [.24, .18, .52, .57], tablet: [.2, .16, .6, .55], phone: [.14, .1, .72, .5] },
};

const knownSubjects = [
  { place: 'loc_luhuadu', object: 'obj_ferry', facts: ['clue_ferry_stuck', 'clue_ferry_scrubbed'] },
  { place: 'loc_luhuadu', object: 'obj_ferry_gear', facts: ['clue_wrong_way'] },
  { place: 'loc_wangqitai', object: 'obstacle_rockslide', facts: ['clue_rockslide', 'clue_crow_nest'] },
] as const;

type Anchor =
  | { id: string; kind: 'fact'; factId: string; objectId: string; label: string }
  | { id: string; kind: 'ambient'; label: string };

export function sceneSpec(view: SceneView, presentationSeed: string) {
  const place = Object.hasOwn(PROLOGUE_PLACES, view.place.id)
    ? PROLOGUE_PLACES[view.place.id as keyof typeof PROLOGUE_PLACES]
    : null;
  const clearance = view.obstacleCleared === true && (view.place.id === 'loc_luhuadu' || view.place.id === 'loc_wangqitai');
  const time = worldTimeAt(view.gameMinute);
  const objectIds = new Set(view.visibleObjects.map(item => item.id));
  const bindings = new Map<string, string>();
  for (const subject of knownSubjects) {
    if (clearance && subject.object === 'obstacle_rockslide') continue;
    if (subject.place !== view.place.id || !objectIds.has(subject.object)) continue;
    for (const fact of subject.facts) bindings.set(fact, subject.object);
  }
  const anchors: Anchor[] = [];
  const learned = new Set(view.knownFacts.map(fact => fact.id));
  // An absent current projection cannot turn historical knowledge into a
  // current witness. The API supplies this subset under the saved rules.
  for (const fact of view.currentFacts ?? []) {
    if (!learned.has(fact.id)) continue;
    const objectId = bindings.get(fact.id);
    if (objectId) anchors.push({ id: 'fact:' + fact.id, kind: 'fact', factId: fact.id, objectId, label: fact.label });
  }
  // Coordinates belong to the loaded camera asset. SceneSpec authorizes which
  // object a renderer may bind, including when the renderer is inactive.
  anchors.push({ id: 'ambient:sky', kind: 'ambient', label: '天空' });
  const clock = formatClock(time.minuteOfDay);
  const moon = place ? moonAtGameMinute(view.gameMinute, place) : null;
  return {
    schemaVersion: 0 as const,
    clearance,
    visibleObjects: view.visibleObjects.map(({ id, label }) => ({ id, label })),
    stand: { saveId: view.saveId, ruleVersion: view.ruleVersion, canonVersion: view.canonVersion,
      canonArtifactHash: view.canonArtifactHash, placeId: view.place.id, sublocationId: view.sublocationId ?? null,
      branchId: view.branchId, revision: view.revision, gameMinute: view.gameMinute },
    time: { day: time.day, clock, solarTerm: time.solarTerm.name },
    seed: hashParts([presentationSeed, view.branchId, view.place.id, 'scene-v0']).toString(16).padStart(16, '0'),
    light: {
      sun: place ? sunAtGameMinute(view.gameMinute, place) : null,
      moon: moon ? { altitudeDeg: moon.altitudeDeg, azimuthDeg: moon.azimuthDeg,
        phase: moon.phase.illuminatedFraction, label: moon.phase.name } : null,
      weather: null,
    },
    anchors,
    cameraFamilies: place ? (Object.keys(frames) as CameraFamily[]).map(id => ({ id, safeAreas: frames[id] })) : [],
    fallback: { kind: 'text' as const, altText: view.place.label + ' · ' + clock },
  };
}

export type SceneSpec = ReturnType<typeof sceneSpec>;
