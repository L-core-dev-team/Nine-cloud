/** Explicit R06 non-production engineering candidate. Historical R03/R05,
 * author-rule and host-preview approvals retain their original scope. The
 * pin-bearing file itself is reviewed in Git, never recursively self-hashed.
 * Final source and aggregate pins must be generated after integration. */
export const TRANSCENDENCE_R06_ENGINEERING_IDENTITY = Object.freeze({
  scope: 'transcendence-r06-consequence-integrity',
  kind: 'engineering-reviewed-nonproduction-candidate',
  authority: 'project-transcendence-round-06-user-authorization',
  sourceSha256: 'sha256:176ca9853a38ce5e76a8fa8edab26fc4e75389f62d0cd24f0b64fee68956f5d1',
  semanticSha256: 'sha256:6c58db46730662684f7688fcc028ccdb457fb5fc354f4a6874b91a4cba83e6a0',
} as const);
export type TranscendenceR06EngineeringIdentity = typeof TRANSCENDENCE_R06_ENGINEERING_IDENTITY;
