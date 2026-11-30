import { describe, expect, it } from 'vitest';
import {
  auditNarrativePerspectiveAndAutonomy,
  compileSceneIntent,
  evolveMemoryHierarchy,
  type EnhancedMemorySignal,
  type PerspectiveAuditContext,
  type SceneCompilerInput,
} from './l4c2-director-enhancements.js';

describe('L4c.2 Scene Intent Compiler & Beat Scheduler', () => {
  it('breaks emotional monotony when consecutive beats repeat', () => {
    const input: SceneCompilerInput = {
      sceneId: 'scene_market_01',
      worldMinute: 120,
      playerActionSummary: '在坊市向药商打探消息',
      presentNpcIds: ['npc_merchant'],
      recentBeats: ['crisis', 'crisis'],
      criticalEventsPending: [],
    };

    const result = compileSceneIntent(input);
    expect(result.recommendedBeat).not.toBe('crisis');
    expect(['stillness', 'triumph', 'vitality']).toContain(result.recommendedBeat);
    expect(result.sensoryAnchors.length).toBeGreaterThan(0);
    expect(result.autonomyGuards).toContain('不得描写玩家内心屈服认输');
  });

  it('prioritizes crisis or epic beat when critical events are pending', () => {
    const input: SceneCompilerInput = {
      sceneId: 'scene_heaven_tribulation',
      worldMinute: 600,
      playerActionSummary: '迎击第九道太初玄黄劫雷',
      presentNpcIds: ['npc_elder_zhao'],
      recentBeats: ['vitality'],
      criticalEventsPending: ['event_tribulation_peak'],
    };

    const result = compileSceneIntent(input);
    expect(['crisis', 'epic']).toContain(result.recommendedBeat);
  });
});

describe('L4c.2 Perspective & Autonomy Auditor', () => {
  const auditContext: PerspectiveAuditContext = {
    secretWorldTruths: [
      {
        topic: '掌门死因',
        leakKeywords: ['大长老在药里下了断肠散', '赵玄朗亲手杀害了掌门'],
      },
    ],
    deadNpcNames: ['顾照棠', '陆清玄'],
  };

  it('detects player autonomy infringement', () => {
    const badProse = '赵玄朗的威压落下，你身不由己地跪了下来，心中充满了无尽的悔恨与自怜。';
    const audit = auditNarrativePerspectiveAndAutonomy(badProse, auditContext);

    expect(audit.passed).toBe(false);
    const autonomyViolation = audit.violations.find(
      (v) => v.kind === 'infringe_player_autonomy',
    );
    expect(autonomyViolation).toBeDefined();
    expect(autonomyViolation?.matchedText).toContain('你身不由己地跪');
  });

  it('detects secret world truth leak in prose', () => {
    const leakyProse = '守门弟子低声对你说：“你可知道，其实赵玄朗亲手杀害了掌门？”';
    const audit = auditNarrativePerspectiveAndAutonomy(leakyProse, auditContext);

    expect(audit.passed).toBe(false);
    const truthViolation = audit.violations.find((v) => v.kind === 'leak_world_truth');
    expect(truthViolation).toBeDefined();
    expect(truthViolation?.matchedText).toBe('赵玄朗亲手杀害了掌门');
  });

  it('detects ghost actions of deceased NPCs', () => {
    const ghostProse = '就在此时，顾照棠拔剑而起，护在了年轻弟子身前。';
    const audit = auditNarrativePerspectiveAndAutonomy(ghostProse, auditContext);

    expect(audit.passed).toBe(false);
    const ghostViolation = audit.violations.find((v) => v.kind === 'ghost_npc_action');
    expect(ghostViolation).toBeDefined();
    expect(ghostViolation?.matchedText).toBe('顾照棠拔剑');
  });

  it('catches repetitive AI stylistic formulas', () => {
    const clicheProse = '沈弃抹平了石匣上的缝隙，低声自语：这不是碑，是账。';
    const audit = auditNarrativePerspectiveAndAutonomy(clicheProse, auditContext);

    expect(audit.passed).toBe(false);
    const clicheViolation = audit.violations.find(
      (v) => v.kind === 'forbidden_stylistic_cliche',
    );
    expect(clicheViolation).toBeDefined();
  });

  it('passes compliant high-quality narrative prose', () => {
    const validProse =
      '赵玄朗的威压如万仞巨岳倾覆而下，殿内瓦片齐齐震颤。楚白石反手扶住腰间剑柄，脊骨绷直如硬弓，嘴角勾起一丝散漫的冷笑。他抬起头，迎向主座上那双满含杀机的苍老眼眸。';
    const audit = auditNarrativePerspectiveAndAutonomy(validProse, auditContext);

    expect(audit.passed).toBe(true);
    expect(audit.violations).toHaveLength(0);
  });
});

describe('L4c.2 Hierarchical Memory Decay Engine', () => {
  it('evolves memory signals across active, skeletal, echo and dormant tiers', () => {
    const signals: EnhancedMemorySignal[] = [
      {
        id: 'sig_01',
        label: '方才在客栈买了三坛酒',
        kind: 'event',
        importance: 1,
        elapsedScenes: 1,
        interactionCount: 1,
        tier: 'active',
      },
      {
        id: 'sig_02',
        label: '受托向栖霞谷递交血战文书',
        kind: 'promise',
        importance: 5,
        elapsedScenes: 10,
        interactionCount: 3,
        tier: 'active',
      },
      {
        id: 'sig_03',
        label: '少年时姐姐给的那碗阳春羊汤面',
        kind: 'debt',
        importance: 4,
        elapsedScenes: 35,
        interactionCount: 5,
        tier: 'active',
        symbolicToken: '一碗面',
      },
      {
        id: 'sig_04',
        label: '多年前路过某荒村踩碎的一块枯瓦',
        kind: 'event',
        importance: 1,
        elapsedScenes: 50,
        interactionCount: 0,
        tier: 'active',
      },
    ];

    const evolved = evolveMemoryHierarchy(signals);

    expect(evolved.find((s) => s.id === 'sig_01')?.tier).toBe('active');
    expect(evolved.find((s) => s.id === 'sig_02')?.tier).toBe('skeletal');
    expect(evolved.find((s) => s.id === 'sig_03')?.tier).toBe('echo');
    expect(evolved.find((s) => s.id === 'sig_04')?.tier).toBe('dormant');
  });
});
