import type { DomainEvent } from '@jiuxiao/contracts';
import { PROLOGUE_V12_RULE_VERSION } from '@jiuxiao/content/prologue-v12';
import { PROLOGUE_V13_RULE_VERSION } from '@jiuxiao/content/prologue-v13';
import { readPrologueV12Observation } from './prologue-v12-observation.js';

/** The R06 rule explicitly retains R02 observation semantics. Never rewrite a stored event. */
export function readPrologueV13Observation(event: DomainEvent) {
  if (event.ruleVersion !== PROLOGUE_V13_RULE_VERSION) return;
  return readPrologueV12Observation({ ...event, ruleVersion: PROLOGUE_V12_RULE_VERSION });
}
