import type { DomainEvent } from '@jiuxiao/contracts';
import { PROLOGUE_V12_OBSERVATION_CONDITIONS, PROLOGUE_V12_RULE_VERSION, PROLOGUE_V12_RULEBOOK } from '@jiuxiao/content/prologue-v12';

export type PrologueV12ObservationCondition = keyof typeof PROLOGUE_V12_OBSERVATION_CONDITIONS;
export type PrologueV12ObservationStamp = Readonly<{
  schemaVersion: 1;
  atRevision: number;
  condition: PrologueV12ObservationCondition;
}>;

/**
 * A bounded public witness inside one immutable observation event. Missing or
 * invalid evidence is unknown; result=none only means no newly granted clue.
 * Save/branch/event/rule identity remains on the enclosing event.
 */
export function readPrologueV12Observation(event: DomainEvent): PrologueV12ObservationStamp | undefined {
  if (event.ruleVersion !== PROLOGUE_V12_RULE_VERSION || event.source !== 'RULES' || event.branchId !== 'root'
    || event.type !== 'observe.result' || event.afterRevision !== event.beforeRevision + 1) return;
  const { targetId, method, result, clueId, clueLevel, blockedReason, observation } = event.payload;
  if ((method !== 'scan' && method !== 'study') || (result !== 'found' && result !== 'none')
    || blockedReason !== undefined || !observation || typeof observation !== 'object' || Array.isArray(observation)) return;
  const row = observation as Record<string, unknown>;
  if (Object.keys(row).length !== 3 || row.schemaVersion !== 1 || row.atRevision !== event.afterRevision
    || !Number.isSafeInteger(row.atRevision) || event.afterRevision < 1
    || typeof row.condition !== 'string' || !Object.hasOwn(PROLOGUE_V12_OBSERVATION_CONDITIONS, row.condition)) return;
  const condition = row.condition as PrologueV12ObservationCondition;
  const definition = PROLOGUE_V12_OBSERVATION_CONDITIONS[condition];
  if (targetId !== definition.targetId) return;
  const target = PROLOGUE_V12_RULEBOOK.observations.find(candidate => candidate.targetId === targetId)!;
  const expiredScan = condition === 'ferry_clear' || condition === 'rockslide_cleared';
  const expectedClue = method === 'study' ? target.studyClueId
    : expiredScan ? undefined : ('scanClueId' in target ? target.scanClueId : undefined);
  if (result === 'found' && (!expectedClue || clueId !== expectedClue || clueLevel !== (method === 'scan' ? 1 : 2))) return;
  if (result === 'none' && (clueId !== undefined || clueLevel !== undefined)) return;
  return { schemaVersion: 1, atRevision: event.afterRevision, condition };
}
