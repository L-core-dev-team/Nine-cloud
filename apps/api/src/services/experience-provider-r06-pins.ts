/** Explicit R06 source bindings; historical R05 pins remain immutable. */
export const EXPERIENCE_PROVIDER_R06_PINS = Object.freeze({
  genesis: Object.freeze({
    file: 'packages/runtime-r06/index.mjs', sha256: '49778ca520d38da3082d38ca80d827340e18dfbc3ced4d809033241c9acbbd6d',
    version: 'genesis-public-opportunities-r06-v1', versionExport: 'GENESIS_RUNTIME_VERSION',
    projectExport: 'projectExperience', budget: 24_000,
  }),
  visual: Object.freeze({
    file: 'packages/runtime-r06/index.mjs', sha256: 'bbbcbd185c5ae358812633fc134d038aa549d727deac933e6314f33759cb50a6',
    version: 'yingjie-public-visual-r06-v1', versionExport: 'YINGJIE_RUNTIME_VERSION',
    projectExport: 'projectVisual', budget: 12_000,
  }),
});
