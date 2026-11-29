import type { TurnReceipt } from '@jiuxiao/contracts';

export const LITERARY_PROFILE_ENV = 'NARRATIVE_LITERARY_PROFILE';
export const LITERARY_PROFILE_V2 = 'jx-v2' as const;

export type LiteraryProfile = 'off' | typeof LITERARY_PROFILE_V2;
export type LiteraryScene = 'daily' | 'dialogue' | 'combat' | 'cultivation' | 'aftermath' | 'epic';

export interface LiteraryGuidance {
  version: typeof LITERARY_PROFILE_V2;
  scene: LiteraryScene;
  core: string;
  sceneDirection: string;
}

export function resolveLiteraryProfile(env: Record<string, string | undefined>): LiteraryProfile {
  const value = env[LITERARY_PROFILE_ENV];
  if (value === undefined || value === 'off') return 'off';
  if (value === LITERARY_PROFILE_V2) return value;
  throw new Error('NARRATIVE_LITERARY_PROFILE_INVALID');
}

// Prefixes are matched against committed receipt event types. `PROLOGUE_EVENT_TYPES` in
// packages/domain/src/prologue-v1-rules.ts is what the shipped rules emit today (move.*, cultivate.attempted,
// item.*, talk.*, combat.resolved, observe.result, quest.*). The remaining prefixes are reserved for
// R1's planned event families and must stay inert until the rules actually emit them.
export function selectLiteraryScene(receipt: TurnReceipt): LiteraryScene {
  const events = 'events' in receipt.decision && Array.isArray(receipt.decision.events) ? receipt.decision.events : [];
  const types = events.map(event => event.type);
  const has = (...prefixes: string[]) => types.some(type => prefixes.some(prefix => type.startsWith(prefix)));
  if (has('combat.', 'duel.', 'attack.')) return 'combat';
  if (has('cultivation.', 'cultivate.', 'breakthrough.', 'tribulation.')) return 'cultivation';
  if (has('world.calamity', 'world.history', 'realm.war')) return 'epic';
  if (has('injury.', 'death.', 'resource.lost', 'resource.consumed', 'item.consumed', 'item.depleted', 'relationship.')) return 'aftermath';
  if (has('talk.', 'dialogue.')) return 'dialogue';
  return 'daily';
}

const CORE = '从这一场里最难开口或最难下手的一件事写起，不复述状态表。让人物用他自己的办法争取他在意的东西，也让另一个人有自己的算盘；人物可以幼稚、误判、词不达意，不必句句准确。对白、心理、幽默、留白、直接抒情和宏大意象都可用，由这场的情况决定。句长随情势；少用“不是……而是……”式的纠正句，不用旁白替读者总结意义。事实、资源、位置和知情范围只取输入，失败也有内容，代价不得消失。写完当前场面即收束，把下一步留给玩家。';

const DIRECTIONS: Record<LiteraryScene, string> = {
  daily: '从生计、惯习或小误会进入；趣味来自人物性情与利益，不让日常承担生硬的世界观说明。修仙世界的日常有自己的价钱和信用：符纸、灵田的水、修士在凡人面前欠下的人情。',
  dialogue: '让人物按各自见识与目的说话；直言、停顿、转题和答非所问皆可，言外之意须有情境依据，不强迫每句藏秘密。一个人可以说错、误解对方，或只回答自己想答的那一半。',
  combat: '先交代位置、先后与可感知目标，再写招式；选择须改变处境，伤势和消耗留在身体上。高手可以快，胜负依据不能消失。',
  cultivation: '写修炼对呼吸、感官、时间或认知的具体改变；可以奇异宏大，仍须服从回执的境界、成败与代价，不另造功效。',
  aftermath: '让损失进入动作、关系和环境，不急于解释意义；余波中允许生机、尴尬甚至不合时宜的玩笑。用掉的东西就是用掉了，正文里它留下的空位要能被看见。',
  epic: '以可感细节承接巨大尺度，让个人选择与众人行动相撞；长句、反复和升华可用，宏大须来自事件而非形容词堆砌。',
};

export function literaryGuidance(receipt: TurnReceipt): LiteraryGuidance {
  const scene = selectLiteraryScene(receipt);
  return { version: LITERARY_PROFILE_V2, scene, core: CORE, sceneDirection: DIRECTIONS[scene] };
}
