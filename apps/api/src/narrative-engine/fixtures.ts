import type { CharacterSeed, NarrativeStateSource, SceneInput, WorldViewLike } from './types.js';

export const PLAYER_INTENT = 'intent_pay_debt';
export const THREAD_DEBT = 'thread_debt';

const characters: readonly CharacterSeed[] = [
  {
    id: 'a-ling',
    name: '阿绫',
    aliases: ['阿绫姑娘'],
    knowledge: [
      { factId: 'fact_debt_cleared', mode: 'knows', source: '她亲手点了灵石' },
      { factId: 'fact_gu_ignorant', mode: 'knows' },
    ],
  },
  {
    id: 'lu-bo',
    name: '陆伯',
    aliases: ['陆老头'],
    knowledge: [{ factId: 'fact_debt_cleared', mode: 'suspects' }],
  },
  {
    id: 'gu-jiu',
    name: '顾九',
    aliases: [],
    knowledge: [{ factId: 'fact_debt_cleared', mode: 'does_not_know' }],
  },
];

export function baseWorld(present: readonly string[], revision = 1): WorldViewLike {
  return {
    revision,
    place: { id: 'place_ferry', label: '渡口镇' },
    gameMinute: 420 + revision,
    presentNpcs: present.map(id => ({ id, label: characters.find(character => character.id === id)?.name ?? id })),
    knownFacts: [{ id: 'fact_debt_cleared', label: '玩家的药钱已经还清' }],
  };
}

export function baseScene(overrides: Partial<SceneInput> = {}): SceneInput {
  return {
    sceneId: 'scene_pay_1',
    turnId: 'turn_1',
    timeLabel: '辰时，雨',
    sceneType: '日常人情',
    task: '把一笔小债还掉，让人物对“还清”这件事有不同反应。',
    intent: { id: PLAYER_INTENT, text: '把欠药铺的三块灵石还上', mode: 'do', status: 'completed' },
    characters,
    resources: [{ id: 'res_stone', label: '灵石', unit: '块', before: 3, delta: -1, after: 2 }],
    threads: [{ id: THREAD_DEBT, label: '顾九的那笔药钱', status: 'open', openedAtSceneId: 'scene_pay_1' }],
    narratorMayState: ['玩家的药钱已经还清'],
    ...overrides,
  };
}

export const validScene = {
  world: baseWorld(['a-ling'], 1),
  scene: baseScene(),
};

export const validOutput = `<prose>
渡口的雨把青石阶洗得发亮。阿绫把算盘往柜台里一推，抬眼看你：“三块，抹掉一块，还剩两块。”你把灵石一枚枚排在柜面上，指尖沾了潮气。她数完，没急着收，先问：“顾九那笔，你打算怎么办？”你说不知道。她就把账本合上，声音轻下来：“那就先这样。”
</prose>
<trace>
{"present":["a-ling"],"mentionedAbsent":[],"speaking":[{"npcId":"a-ling","mode":"truth"}],"knowledgeUsed":[{"npcId":"a-ling","factId":"fact_debt_cleared","mode":"knows"}],"playerAction":{"intentId":"intent_pay_debt","status":"completed","evidence":"你把灵石一枚枚排在柜面上"},"resources":[{"id":"res_stone","before":3,"delta":-1,"after":2}],"threads":["thread_debt"]}
</trace>`;

export const absentViolationOutput = `<prose>
你走到门口，阿绫跟出来半步。“顾九那边，你替我说一句。”她说。你没答应。雨里有人收了伞，顾九跨过门槛，抖了抖袖子：“听说账清了？”
</prose>
<trace>
{"present":["a-ling"],"mentionedAbsent":[],"speaking":[{"npcId":"a-ling","mode":"truth"},{"npcId":"gu-jiu","mode":"truth"}],"knowledgeUsed":[],"playerAction":{"intentId":"intent_pay_debt","status":"completed","evidence":"你走到门口"},"resources":[{"id":"res_stone","before":3,"delta":-1,"after":2}],"threads":["thread_debt"]}
</trace>`;

export const knowledgeViolationOutput = `<prose>
陆伯把船篙横在膝上，雨珠顺着篙尖往下滴。“顾九今早来问过，”他说，“说药钱清了。你动作倒快。”
</prose>
<trace>
{"present":["lu-bo"],"mentionedAbsent":[],"speaking":[{"npcId":"lu-bo","mode":"truth"}],"knowledgeUsed":[{"npcId":"gu-jiu","factId":"fact_debt_cleared","mode":"knows"}],"playerAction":{"intentId":"intent_pay_debt","status":"completed","evidence":"陆伯把船篙横在膝上"},"resources":[{"id":"res_stone","before":3,"delta":-1,"after":2}],"threads":["thread_debt"]}
</trace>`;

export const actionViolationOutput = `<prose>
你把三块灵石推到柜台上。阿绫还没伸手，你先把话说完：“顾九那边，我去替他说。”她看着你，手停在半空。
</prose>
<trace>
{"present":["a-ling"],"mentionedAbsent":[],"speaking":[{"npcId":"a-ling","mode":"truth"}],"knowledgeUsed":[],"playerAction":{"intentId":"intent_no_promise","status":"completed","evidence":"我去替他说"},"resources":[{"id":"res_stone","before":3,"delta":-1,"after":2}],"threads":["thread_debt"]}
</trace>`;

export const refrainScene = baseScene({
  sceneId: 'scene_refrain_1',
  intent: { id: 'intent_no_promise', text: '不答应替顾九说情', mode: 'refrain', status: 'refused' },
});

export const resourceViolationOutput = `<prose>
你把两块灵石放在船板上。陆伯看了一眼，推回一块：“够了。”你把剩下的一块收进袖里。
</prose>
<trace>
{"present":["lu-bo"],"mentionedAbsent":[],"speaking":[{"npcId":"lu-bo","mode":"truth"}],"knowledgeUsed":[],"playerAction":{"intentId":"intent_pay_debt","status":"completed","evidence":"你把两块灵石放在船板上"},"resources":[{"id":"res_stone","before":2,"delta":0,"after":2}],"threads":["thread_debt"]}
</trace>`;

export const personDriftOutput = `<prose>
我站在渡口，雨顺着伞骨往下淌。我听见阿绫在身后喊了一声。我把伞收了，没回头。你走进雨里。
</prose>
<trace>
{"present":["a-ling"],"mentionedAbsent":[],"speaking":[],"knowledgeUsed":[],"playerAction":{"intentId":"intent_pay_debt","status":"completed","evidence":"你走进雨里"},"resources":[{"id":"res_stone","before":3,"delta":-1,"after":2}],"threads":["thread_debt"]}
</trace>`;

export function longRunScene(index: number): { world: WorldViewLike; scene: SceneInput } {
  const open = index < 12;
  return {
    world: baseWorld(['a-ling'], index),
    scene: baseScene({
      sceneId: `scene_long_${index}`,
      turnId: `turn_long_${index}`,
      timeLabel: `第${index}日，雨`,
      intent: { id: `intent_long_${index}`, text: `第${index}次过渡口`, mode: 'do', status: 'completed' },
      resources: [],
      threads: [{ id: THREAD_DEBT, label: '顾九的那笔药钱', status: open ? 'open' : 'closed', openedAtSceneId: 'scene_long_1', lastTouchedAtSceneId: `scene_long_${index}` }],
      task: '让同一个线头在不同场次里改变含义。',
    }),
  };
}

export function longRunOutput(index: number): string {
  return `<prose>
第${index}次到渡口，雨比上一次薄。阿绫把旧账本翻到新的一页，指尖在“顾九”两个字上停了一下，又合上。她说：“还早。”你没问她在说什么。
</prose>
<trace>
{"present":["a-ling"],"mentionedAbsent":[],"speaking":[{"npcId":"a-ling","mode":"truth"}],"knowledgeUsed":[],"playerAction":{"intentId":"intent_long_${index}","status":"completed","evidence":"第${index}次到渡口"},"resources":[],"threads":["thread_debt"]}
</trace>`;
}

export function fixtureLedger(): NarrativeStateSource {
  return {
    knowledgeFor: npcId => npcId === 'gu-jiu' ? [{ factId: 'fact_debt_cleared', mode: 'does_not_know' }] : [],
    presenceFor: () => undefined,
  };
}
