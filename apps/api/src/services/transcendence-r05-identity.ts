/** New non-production engineering candidate under the continued R05 user
 * authorization. This does not change frozen world rules, author signatures,
 * R03/R04 evidence or deployment gates. The pin-bearing file's own bytes are
 * recorded in the reviewed Git tree; it cannot include itself in its hash. */
export const TRANSCENDENCE_R05_ENGINEERING_IDENTITY = Object.freeze({
  scope: 'transcendence-r05-unified-runtime',
  kind: 'engineering-reviewed-nonproduction-candidate',
  authority: 'project-transcendence-round-05-user-authorization',
  sourceSha256: 'sha256:96f66e4872492f205b164d2a28b4c17a0a9ad629fd8419eb26dcc025b2f165c1',
  semanticSha256: 'sha256:db80f7e3aac487ff8bfae601689d4023f91f22a60894a6a92611799db26792c9',
} as const);
export type TranscendenceR05EngineeringIdentity = typeof TRANSCENDENCE_R05_ENGINEERING_IDENTITY;
