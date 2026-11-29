
import { describe, expect, it, vi } from 'vitest';
import { readPublishedNarrative } from './turn-narration';

describe('turn narration reader', () => {
  it('polls the original owner-scoped handle until the text is ready', async () => {
    const read = vi.fn()
      .mockResolvedValueOnce({ turnId: 'turn', status: 'pending' })
      .mockResolvedValueOnce({ turnId: 'turn', status: 'running' })
      .mockResolvedValueOnce({ turnId: 'turn', status: 'received', text: '天色渐亮。', source: 'deterministic' });
    expect(await readPublishedNarrative(read, 'save', 'turn', new AbortController().signal, 0)).toEqual({
      text: '天色渐亮。', source: 'deterministic',
    });
    expect(read.mock.calls).toEqual(Array.from({ length: 3 }, () => ['/api/games/save/turns/turn/narration']));
  });

  it('discards text with a foreign handle and avoids reads after a session abort', async () => {
    const read = vi.fn(async () => ({ turnId: 'foreign', status: 'received', text: '他人的内容', source: 'model' }));
    const session = new AbortController();
    expect(await readPublishedNarrative(read, 'save', 'turn', session.signal, 0)).toBeNull();
    session.abort();
    expect(await readPublishedNarrative(read, 'save', 'turn', session.signal, 0)).toBeNull();
    expect(read).toHaveBeenCalledTimes(1);
  });
});
