/**
 * L4c.2 Literary Director Enhancements.
 *
 * Implements:
 * 1. Scene Intent Compiler with Markov dynamic beat scheduling (breaking stylistic monotony).
 * 2. Perspective & Autonomy Auditor (ensuring worldTruth is not leaked by ignorant NPCs,
 *    and guarding player agency from narrative overreach).
 * 3. Hierarchical Memory Decay & Echo Promotion (Active -> Skeletal -> Echo -> Dormant).
 *
 * Pure, deterministic, no external network IO.
 */

export type BeatKind = 'epic' | 'triumph' | 'vitality' | 'uncanny' | 'stillness' | 'crisis';

export type CompiledSceneIntent = {
  sceneId: string;
  recommendedBeat: BeatKind;
  beatRationale: string;
  sceneGoal: string;
  dramaticTask: string;
  sensoryAnchors: readonly string[];
  autonomyGuards: readonly string[];
  forbiddenPhrases: readonly string[];
};

export type SceneCompilerInput = {
  sceneId: string;
  worldMinute: number;
  playerActionSummary: string;
  presentNpcIds: readonly string[];
  recentBeats: readonly BeatKind[];
  criticalEventsPending: readonly string[];
  dominantEmotionPrior?: string;
};

/**
 * Markov-inspired transition preference:
 * Avoid repeating the same beat > 1 time consecutively;
 * After 'crisis', favor 'stillness' or 'triumph';
 * After 'stillness', favor 'vitality' or 'epic'.
 */
const BEAT_ALTERNATIVES: Readonly<Record<BeatKind, readonly BeatKind[]>> = {
  crisis: ['stillness', 'triumph', 'vitality'],
  epic: ['vitality', 'stillness', 'crisis'],
  triumph: ['vitality', 'stillness', 'epic'],
  vitality: ['uncanny', 'crisis', 'epic'],
  stillness: ['vitality', 'epic', 'crisis'],
  uncanny: ['crisis', 'stillness', 'triumph'],
};

export function compileSceneIntent(input: SceneCompilerInput): CompiledSceneIntent {
  const recent = input.recentBeats;
  const lastBeat = recent.length > 0 ? recent[recent.length - 1] : undefined;
  const secondLastBeat = recent.length > 1 ? recent[recent.length - 2] : undefined;

  let recommendedBeat: BeatKind = 'vitality';

  if (input.criticalEventsPending.length > 0) {
    // If critical combat or cosmic event is pending, prioritize epic or crisis
    recommendedBeat = lastBeat === 'crisis' ? 'epic' : 'crisis';
  } else if (lastBeat && lastBeat === secondLastBeat) {
    // Break monotony if same beat appeared twice
    const candidates = BEAT_ALTERNATIVES[lastBeat];
    recommendedBeat = candidates[0];
  } else if (lastBeat) {
    const candidates = BEAT_ALTERNATIVES[lastBeat];
    recommendedBeat = candidates[0];
  }

  const beatRationale = `Transitioned from ${lastBeat ?? 'none'} to ${recommendedBeat} to sustain dramatic variety`;

  const sensoryPool: Record<BeatKind, readonly string[]> = {
    epic: ['雷云低垂的电荷焦糊气', '剑锋与虚空曲率切割的微啸', '千里冰川融汇的白汽'],
    triumph: ['经脉真元贯通的龙吟长鸣', '迎面拂来的浩荡长风', '朝阳刺透阴云的纯阳金辉'],
    vitality: ['坊市铁锅爆炒羊油的辛香', '酒肆门帘挑动的竹编声', '年轻修士争执吵闹的粗砺笑骂'],
    uncanny: ['神识深处微不可查的规律回声', '灵脉逆流形成的微凉暗涡', '古旧玉简上斑驳的岁月冷光'],
    stillness: ['屋檐融雪滴入青石坑的空灵脆响', '残茶水雾升腾的微温', '远山若隐若现的苍茫钟声'],
    crisis: ['护山大阵琉璃崩解的刺耳呻吟', '鼻尖渗出的浓烈血腥气', '脚下大地剧烈震颤的沉闷轰鸣'],
  };

  const autonomyGuards = [
    '不得描写玩家内心屈服认输',
    '不得替玩家选择放弃战斗或投降',
    '不得替玩家向任何NPC磕头求饶',
    '不得直接代劳玩家的言语表态',
  ];

  const forbiddenPhrases = [
    '你感到一阵心虚，不得不低头',
    '你身不由己地跪了下来',
    '你心中充满了无尽的悔恨与自怜',
    '不是X，是Y',
    '看了半天，说',
  ];

  return {
    sceneId: input.sceneId,
    recommendedBeat,
    beatRationale,
    sceneGoal: `Advance narrative around: ${input.playerActionSummary}`,
    dramaticTask: `Execute beat [${recommendedBeat.toUpperCase()}] while maintaining strict player sovereignty`,
    sensoryAnchors: sensoryPool[recommendedBeat],
    autonomyGuards,
    forbiddenPhrases,
  };
}

export type PerspectiveViolationKind =
  | 'leak_world_truth'
  | 'infringe_player_autonomy'
  | 'ghost_npc_action'
  | 'forbidden_stylistic_cliche';

export type PerspectiveViolation = {
  kind: PerspectiveViolationKind;
  matchedText: string;
  explanation: string;
  suggestedFix: string;
};

export type PerspectiveAuditContext = {
  /** Secrets only the world knows, character should NOT voice them as facts. */
  secretWorldTruths: readonly { topic: string; leakKeywords: readonly string[] }[];
  /** Dead NPC names who cannot take living actions. */
  deadNpcNames: readonly string[];
  /** Player name or pronouns. */
  playerReferenceNames?: readonly string[];
};

export type PerspectiveAuditResult = {
  passed: boolean;
  violations: readonly PerspectiveViolation[];
};

export function auditNarrativePerspectiveAndAutonomy(
  prose: string,
  context: PerspectiveAuditContext,
): PerspectiveAuditResult {
  const violations: PerspectiveViolation[] = [];

  // 1. Check player autonomy infringements
  const autonomyInfringingPatterns = [
    /你(?:不由自主|身不由己|被迫|只得|只能)(?:地)?(?:跪|认输|屈服|低头|认错)/,
    /你心中(?:涌起|充满|满是)(?:了)?(?:滔天|无尽)?(?:的)?(?:悔恨|自惭形秽|绝望与顺从)/,
    /你颤抖着交出了/,
  ];

  for (const pattern of autonomyInfringingPatterns) {
    const match = prose.match(pattern);
    if (match) {
      violations.push({
        kind: 'infringe_player_autonomy',
        matchedText: match[0],
        explanation: 'Narrator usurped player agency by dictating internal surrender or involuntary physical submission.',
        suggestedFix: 'Rephrase to focus on external pressure (e.g. "压迫如山岳倾覆，他在等你的回应") rather than forcing the player to yield.',
      });
    }
  }

  // 2. Check world truth leaks by characters
  for (const secret of context.secretWorldTruths) {
    for (const kw of secret.leakKeywords) {
      if (prose.includes(kw)) {
        violations.push({
          kind: 'leak_world_truth',
          matchedText: kw,
          explanation: `Secret truth regarding '${secret.topic}' was explicitly voiced or referenced where epistemic mode is hidden.`,
          suggestedFix: `Replace direct reveal with ambiguous rumor, behavioral clue, or sensory symptom.`,
        });
      }
    }
  }

  // 3. Check ghost actions of deceased NPCs
  for (const deadName of context.deadNpcNames) {
    const activeVerbPattern = new RegExp(`${deadName}(?:站起身|拔剑|开口道|长笑道|冷哼道|快步走)`);
    const match = prose.match(activeVerbPattern);
    if (match) {
      violations.push({
        kind: 'ghost_npc_action',
        matchedText: match[0],
        explanation: `Deceased NPC '${deadName}' is depicted taking living physical or verbal action.`,
        suggestedFix: `Attribute action to a living successor or convert to posthumous memory/illusion.`,
      });
    }
  }

  // 4. Check forbidden stylistic cliches
  const cliches = ['不是碑，是账', '不是不想回，是回不来', '看了半天，说'];
  for (const cliche of cliches) {
    if (prose.includes(cliche)) {
      violations.push({
        kind: 'forbidden_stylistic_cliche',
        matchedText: cliche,
        explanation: `Hit repetitive AI stylistic cliche formula.`,
        suggestedFix: `Express the underlying contrast through direct action or concrete dialogue rather than fixed antithesis.`,
      });
    }
  }

  return {
    passed: violations.length === 0,
    violations,
  };
}

export type MemoryTier = 'active' | 'skeletal' | 'echo' | 'dormant';

export type EnhancedMemorySignal = {
  id: string;
  label: string;
  kind: string;
  importance: number; // 1 - 5
  elapsedScenes: number;
  interactionCount: number;
  tier: MemoryTier;
  symbolicToken?: string;
};

/**
 * Promote or decay memory signals into hierarchical tiers.
 * Active: 0-3 scenes elapsed;
 * Skeletal: 4-15 scenes elapsed (or high importance);
 * Echo: 16-40 scenes with symbolicToken (like '一碗面', '半枚铜环');
 * Dormant: > 40 scenes without fresh triggers.
 */
export function evolveMemoryHierarchy(
  signals: readonly EnhancedMemorySignal[],
): readonly EnhancedMemorySignal[] {
  return signals.map((sig) => {
    let nextTier: MemoryTier = 'active';

    if (sig.elapsedScenes <= 3) {
      nextTier = 'active';
    } else if (sig.symbolicToken && sig.elapsedScenes <= 40) {
      nextTier = 'echo';
    } else if (sig.elapsedScenes <= 15 || sig.importance >= 4) {
      nextTier = 'skeletal';
    } else {
      nextTier = 'dormant';
    }

    return {
      ...sig,
      tier: nextTier,
    };
  });
}
