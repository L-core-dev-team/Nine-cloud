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

export function selectLiteraryScene(receipt: TurnReceipt): LiteraryScene {
  const events = 'events' in receipt.decision && Array.isArray(receipt.decision.events) ? receipt.decision.events : [];
  const types = events.map(event => event.type);
  const has = (...prefixes: string[]) => types.some(type => prefixes.some(prefix => type.startsWith(prefix)));
  if (has('combat.', 'duel.', 'attack.')) return 'combat';
  if (has('cultivation.', 'cultivate.', 'breakthrough.', 'tribulation.')) return 'cultivation';
  if (has('world.calamity', 'world.history', 'realm.war')) return 'epic';
  if (has('injury.', 'death.', 'resource.lost', 'relationship.')) return 'aftermath';
  if (has('talk.', 'dialogue.')) return 'dialogue';
  return 'daily';
}

const CORE = '把已结算事件写成可感的场面，不复述状态表。让人物的欲望、阻碍或关系变化进入动作与言语；对白、心理、幽默、留白、抒情和宏大意象都可使用，但只选适合本场的手段。句长与节奏随情势变化，不以总结代替经历。事实、资源、位置和知情范围只取输入；失败也有内容，代价不得消失。写完当前场面即收束，不替玩家决定下一步。';

const DIRECTIONS: Record<LiteraryScene, string> = {
  daily: '从生计、惯习或小误会进入；趣味来自人物性情与利益，不让日常承担生硬的世界观说明。',
  dialogue: '让人物按各自见识与目的说话；直言、停顿、转题和答非所问皆可，言外之意须有情境依据，不强迫每句藏秘密。',
  combat: '先交代位置、先后与可感知目标，再写招式；选择须改变处境，伤势和消耗留在身体上。高手可以快，胜负依据不能消失。',
  cultivation: '写修炼对呼吸、感官、时间或认知的具体改变；可以奇异宏大，仍须服从回执的境界、成败与代价，不另造功效。',
  aftermath: '让损失进入动作、关系和环境，不急于解释意义；余波中允许生机、尴尬甚至不合时宜的玩笑。',
  epic: '以可感细节承接巨大尺度，让个人选择与众人行动相撞；长句、反复和升华可用，宏大须来自事件而非形容词堆砌。',
};

export function literaryGuidance(receipt: TurnReceipt): LiteraryGuidance {
  const scene = selectLiteraryScene(receipt);
  return { version: LITERARY_PROFILE_V2, scene, core: CORE, sceneDirection: DIRECTIONS[scene] };
}
