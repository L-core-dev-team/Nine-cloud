import { PROLOGUE_V11_CANON_VERSION, PROLOGUE_V11_RULEBOOK } from './prologue-v11.js';

/** Isolated R02 engineering candidate; the existing v1.1 Canon bytes are reused. */
export const PROLOGUE_V12_RULE_VERSION = 'prologue-v1.2-transcendence-r02-candidate';
export const PROLOGUE_V12_CANON_VERSION = PROLOGUE_V11_CANON_VERSION;
export const PROLOGUE_V12_RULEBOOK = Object.freeze({
  ...PROLOGUE_V11_RULEBOOK,
  ruleVersion: PROLOGUE_V12_RULE_VERSION,
  canonVersion: PROLOGUE_V12_CANON_VERSION,
});

/** The two changing conditions in this slice; these are not new collectible clues. */
export const PROLOGUE_V12_OBSERVATION_CONDITIONS = Object.freeze({
  ferry_aground: Object.freeze({ targetId: 'obj_ferry', field: 'ferryState', value: 'aground' }),
  ferry_clear: Object.freeze({ targetId: 'obj_ferry', field: 'ferryState', value: 'clear' }),
  rockslide_blocked: Object.freeze({ targetId: 'obstacle_rockslide', field: 'obstacleState', value: 'blocked' }),
  rockslide_cleared: Object.freeze({ targetId: 'obstacle_rockslide', field: 'obstacleState', value: 'cleared' }),
} as const);

/** Candidate prose reports the witnessed condition without inventing another cause. */
export const PROLOGUE_V12_OBSERVATION_TEXT = Object.freeze({
  ferry_aground: '船仍搁在浅处，渡口尚未恢复通行。',
  ferry_clear: '船已不再搁浅，渡口的通行已经恢复。',
  rockslide_blocked: '落石仍堵在渡槽口，通路尚未打通。',
  rockslide_cleared: '落石已不再阻断渡槽口的通路。',
} as const);
