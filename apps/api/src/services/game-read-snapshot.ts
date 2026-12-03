import type { PoolClient } from 'pg';
import type { SaveEnvelope, TurnReceipt } from '@jiuxiao/contracts';
import type { CharacterProfile } from '../../../../packages/contracts/dist/character-profile.js';

export type StoryPage = {
  items: { receipt: TurnReceipt; text: string | null; source: string | null }[];
  nextBefore: number | null;
};

/** Only bounded database reads belong here. No rendering, HTTP, or new pool checkout. */
export type SnapshotStoryReader = (client: PoolClient, ownerId: string, saveId: string,
  throughRevision: number, before?: number) => Promise<StoryPage>;

export type GameReadOptions = {
  storyReader?: SnapshotStoryReader;
  before?: number;
  receiptKey?: string;
};

export type GameReadSnapshot = {
  save: SaveEnvelope;
  characterProfile: CharacterProfile | null;
  latestReceipt: TurnReceipt | null;
  receipt?: TurnReceipt | null;
  story?: StoryPage;
};

export type StoryReader = {
  read(owner: string, saveId: string, throughRevision: number, before?: number): Promise<StoryPage>;
  readInSnapshot?: SnapshotStoryReader;
};
