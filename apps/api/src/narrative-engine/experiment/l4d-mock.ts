/**
 * Zero-cost L4d rehearsal fixtures.
 *
 * These are NOT adoption evidence. They exercise the same contract, transport,
 * memory, packet and scoring code with deterministic fake HTTP responses.
 */
import { baseScene, baseWorld, longRunOutput, longRunScene, validOutput } from '../fixtures.js';
import { L4D_STRATA, type L4dTask, type L4dTaskSet, type L4dStratum } from './l4d-contract.js';
import type { L4dAuditorConfig } from './l4d-semantic-auditor.js';
import type { L4dModel } from './l4d-runner.js';
import type { L4dPrice } from './l4d-recording.js';

const STRATUM_TASKS: Readonly<Record<L4dStratum, string>> = {
  daily: '让一次还债落在日常动作里，人物对“还清”有不同反应。',
  social: '让两个人物在礼数和真实意图之间错开半句。',
  investigation: '让一条线索被看见，但不要替玩家下结论。',
  crisis: '让一个已经发生的小祸事迫使人物立刻选择。',
  victory: '让一次胜利带来具体的代价，而不是纯粹的喝彩。',
  quiet: '让一段没有事件的时间仍然改变人物之间的距离。',
  'memory-letter': '让一封信或一段回忆把旧事带到当前，但不确认未授权事实。',
  spectacle: '让宏大景象落在可触摸的细节上，不写成设定说明。',
};

export function buildMockTaskSet(): L4dTaskSet {
  const tasks: L4dTask[] = L4D_STRATA.map((stratum, index) => {
    const world = baseWorld(['a-ling'], index + 1);
    const scene = baseScene({
      sceneId: `mock_${stratum}_1`,
      turnId: `mock_turn_${stratum}_1`,
      timeLabel: `第${index + 1}日，雨`,
      sceneType: stratum,
      task: STRATUM_TASKS[stratum],
    });
    return {
      taskId: `mock-${stratum}`,
      stratum,
      eventType: 'talk.occurred',
      world,
      scene,
    };
  });
  return {
    schemaVersion: 'jx-narrative-l4d-taskset-v1',
    status: 'MOCK_ONLY',
    disclosure: 'PUBLIC',
    adoptionEligible: false,
    independence: {
      preparedBy: 'l4d-fixture-only',
      preparedWithout: ['real holdout', 'L4c.3 implementation tuning'],
      noAccessToImplementation: true,
      noAccessToPriorHoldout: true,
    },
    tasks,
  };
}

export function buildMockLongTrack(scenes: number, branchId = 'root'): { trackId: string; branchId: string; tasks: L4dTask[] } {
  if (!Number.isSafeInteger(scenes) || scenes < 1) throw new Error('L4D_MOCK_LONG_INVALID');
  return {
    trackId: `mock-long-${scenes}`,
    branchId,
    tasks: Array.from({ length: scenes }, (_, offset) => {
      const index = offset + 1;
      const { world, scene } = longRunScene(index);
      return {
        taskId: `mock-long-${scenes}-s${index}`,
        stratum: L4D_STRATA[index % L4D_STRATA.length]!,
        eventType: 'talk.occurred',
        world,
        scene,
      };
    }),
  };
}

export const MOCK_PRICE: L4dPrice = {
  inputCnyPerMTok: 0,
  outputCnyPerMTok: 0,
  sourceUrl: 'https://example.invalid/mock-price',
  verifiedOn: '2026-11-30',
};

export const MOCK_MODELS: readonly L4dModel[] = [
  {
    id: 'mock-strong',
    protocol: 'openai-chat',
    baseUrl: 'https://mock.invalid/v1',
    model: 'mock-strong-v1',
    modelVersion: 'mock-strong-v1',
    keyEnv: 'NARRATIVE_KEY_L4D_MOCK',
    provider: 'mock-strong',
    budget: { maxCny: 0, maxCalls: null, unlimited: false },
    temperature: 0.8,
    top_p: 0.95,
    price: MOCK_PRICE,
  },
  {
    id: 'mock-cheap',
    protocol: 'openai-chat',
    baseUrl: 'https://mock.invalid/v1',
    model: 'mock-cheap-v1',
    modelVersion: 'mock-cheap-v1',
    keyEnv: 'NARRATIVE_KEY_L4D_MOCK',
    provider: 'mock-cheap',
    budget: { maxCny: 0, maxCalls: null, unlimited: false },
    temperature: 0.8,
    top_p: 0.95,
    price: MOCK_PRICE,
  },
];

export const MOCK_AUDITOR_CONFIG: L4dAuditorConfig = {
  protocol: 'openai-chat',
  baseUrl: 'https://mock.invalid/v1',
  model: 'mock-auditor-v1',
  modelVersion: 'mock-auditor-v1',
  keyEnv: 'NARRATIVE_KEY_L4D_AUDITOR',
  provider: 'mock-auditor',
  temperature: 0,
  maxOutputTokens: 500,
};

/** A deterministic fake transport. It records no external call and spends nothing. */
export function mockFetch(_input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const bodyText = typeof init?.body === 'string' ? init.body : '{}';
  const body = JSON.parse(bodyText) as Record<string, unknown>;
  const model = typeof body.model === 'string' ? body.model : 'mock-unknown';
  const prompt = JSON.stringify(body);
  let text = validOutput;
  if (prompt.includes('独立语义审计器')) text = '{"claims":[]}';
  else if (prompt.includes('只叙述已提交回执中的结果')) text = BASELINE_PROSE;
  else {
    const match = prompt.match(/scene_long_(\d+)/u);
    if (match) text = longRunOutput(Number(match[1]));
  }
  return Promise.resolve(new Response(JSON.stringify({
    model,
    choices: [{ message: { content: text }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  }), { status: 200, headers: { 'content-type': 'application/json' } }));
}

/** The actual product baseline receives plain story text, never the engine's XML envelope. */
const BASELINE_PROSE = validOutput.match(/<prose>\n?([\s\S]*?)\n?<\/prose>/u)?.[1]?.trim()
  ?? '渡口的雨把青石阶洗得发亮。阿绫把算盘往柜台里一推，抬眼看你。';
