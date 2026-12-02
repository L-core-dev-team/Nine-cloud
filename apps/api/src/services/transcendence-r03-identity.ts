/** PROJECT TRANSCENDENCE round 3 authorizes isolated, reversible engineering
 * candidates. This data is not a new author signature or a deployment approval.
 * The literal pins are reviewed separately; they are never read from a generated
 * manifest and automatically accepted. The pin-bearing file cannot hash itself;
 * its exact bytes are instead recorded in the delivered Git tree/manifest. */
export const TRANSCENDENCE_R03_ENGINEERING_IDENTITY = Object.freeze({
  scope: 'transcendence-r03-integrated-runtime',
  kind: 'engineering-reviewed-nonproduction-candidate',
  authority: 'project-transcendence-round-03-user-authorization',
  sourceSha256: 'sha256:9ddec0bb5d0afc255997c701e204e76b3420f83461edaed1e813ca92c0d669c3',
  semanticSha256: 'sha256:cb25373b488824cc46f37ff16dbf94182eefa48a030cacee69042e2dbfe9aede',
} as const);

export type TranscendenceR03EngineeringIdentity = typeof TRANSCENDENCE_R03_ENGINEERING_IDENTITY;
