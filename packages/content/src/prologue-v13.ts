import { PROLOGUE_V12_CANON_VERSION, PROLOGUE_V12_RULEBOOK } from './prologue-v12.js';

/** R06 nonproduction candidate: explicit NPC witness policy and bounded talk projection. */
export const PROLOGUE_V13_RULE_VERSION = 'prologue-v1.3-transcendence-r06-candidate';
export const PROLOGUE_V13_CANON_VERSION = PROLOGUE_V12_CANON_VERSION;
export const PROLOGUE_V13_RULEBOOK = Object.freeze({
  ...PROLOGUE_V12_RULEBOOK,
  ruleVersion: PROLOGUE_V13_RULE_VERSION,
  canonVersion: PROLOGUE_V13_CANON_VERSION,
});
