const flags = [
  ['T1_ADMISSION_BROWSER', 'historical-preview-browser', undefined],
  ['T1_ADMISSION_R03_BOUNDARY', 'r03-boundary', 'R03'],
  ['T1_ADMISSION_R05_BOUNDARY', 'r05-boundary', 'R05'],
  ['T1_ADMISSION_R06_BOUNDARY', 'r06-boundary', 'R06'],
];

/** Explicit selection only. No newest-round inference or inherited approval. */
export function readT1AdmissionMode(environment) {
  const selected = [];
  for (const [flag, mode, round] of flags) {
    const value = environment[flag];
    if (value !== undefined && value !== 'false' && value !== 'true') {
      throw Error(round ? `T1_${round}_ADMISSION_FLAG_INVALID` : 'T1_BROWSER_ADMISSION_FLAG_INVALID');
    }
    if (value === 'true') selected.push({ mode, round });
  }
  if (selected.length > 1) throw Error('T1_ADMISSION_MODES_EXCLUSIVE');
  const choice = selected[0];
  if (choice?.round && environment.NODE_ENV === 'production') throw Error(`T1_${choice.round}_TEST_CONTEXT_REQUIRED`);
  return choice?.mode;
}
