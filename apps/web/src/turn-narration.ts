
type NarrativeRead = (path: string) => Promise<Record<string, unknown>>;

export type PublishedNarrative = {
  text: string;
  source: 'model' | 'deterministic';
};

export async function readPublishedNarrative(
  read: NarrativeRead, saveId: string, turnId: string, signal: AbortSignal,
  intervalMs = 750, attempts = 20,
): Promise<PublishedNarrative | null> {
  const path = `/api/games/${encodeURIComponent(saveId)}/turns/${encodeURIComponent(turnId)}/narration`;
  for (let attempt = 0; attempt < attempts && !signal.aborted; attempt++) {
    const result = await read(path);
    if (signal.aborted || result.turnId !== turnId) return null;
    if (result.status === 'received' && typeof result.text === 'string' && result.text.trim()
      && (result.source === 'model' || result.source === 'deterministic')) {
      return { text: result.text, source: result.source };
    }
    if (result.status !== 'pending' && result.status !== 'running') return null;
    if (attempt + 1 < attempts) await delay(intervalMs, signal);
  }
  return null;
}

function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>(resolve => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done, { once: true });
    if (signal.aborted) done();
  });
}
