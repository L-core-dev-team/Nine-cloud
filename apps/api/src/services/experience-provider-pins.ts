/** These two narrow source bindings select reviewed zero-dependency modules.
 * They are independent of documentation commits; complete repository identities
 * belong in the R05 delivery manifest. No caller can supply a replacement pin. */
export const EXPERIENCE_PROVIDER_PINS = Object.freeze({
  genesis: Object.freeze({
    file: 'packages/runtime-r05/index.mjs',
    sha256: '42b686532917aad6a96a22ed654984cf2e237cdde044ab09f883d021cd6fc3a9',
    version: 'genesis-public-opportunities-r05-v1',
    versionExport: 'GENESIS_RUNTIME_VERSION',
    projectExport: 'projectExperience',
    budget: 24_000,
  }),
  visual: Object.freeze({
    file: 'packages/runtime-r05/index.mjs',
    sha256: '921c5d44f4fe51bd3ec5d1a6b741b7028d99361865aa29fec72fda9c9b29b204',
    version: 'yingjie-public-visual-r05-v1',
    versionExport: 'YINGJIE_RUNTIME_VERSION',
    projectExport: 'projectVisual',
    budget: 12_000,
  }),
});
