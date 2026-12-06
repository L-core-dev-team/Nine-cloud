import { createHash } from 'node:crypto';
import {
  PrologueV1FactsSchema, StateDeltaSchema, TurnReceiptV2Schema,
  type DomainEvent, type SaveEnvelope, type TurnReceipt,
} from '@jiuxiao/contracts';
import { canonicalJson } from '@jiuxiao/domain';
import { PROLOGUE_V1_CONTENT_PACK, PROLOGUE_V1_RULEBOOK_CANDIDATE as book } from '@jiuxiao/content/p1-review-candidate';
import { approvedLabel } from '../../services/approved-player-actions.js';
import { P1_REVIEW_RULE_APPROVAL as approval } from '../../services/p1-review-rule-approval.js';
import type { FunctionKind, NarrativeSettlement, ResourceSettlement, SceneKind } from './types.js';

const content = new Map(PROLOGUE_V1_CONTENT_PACK.entries.map(entry => [entry.id, entry.content]));
const sceneKinds: Readonly<Record<string, SceneKind>> = Object.freeze({
  market: 'commerce', commerce: 'commerce', combat: 'battle', battle: 'battle',
  ritual: 'ritual', temple: 'ritual', loc_luhuadu: 'ferry', loc_wangqitai: 'road', loc_zheguiping: 'road',
});
export const sceneKind = (key: string): SceneKind => Object.hasOwn(sceneKinds, key) ? sceneKinds[key]! : 'unknown';
export const hashText = (text: string): string => 'sha256:' + createHash('sha256').update(text).digest('hex');
export const hashData = (value: unknown): string => hashText(canonicalJson(value));

import {isOmegaProfile} from '../../services/omega-profile.js';
import {ferryContent} from '../../../../../packages/contracts/dist/narrative-dynamics.js';
import {projectOmegaToP1State} from '../../../../../packages/domain/dist/narrative-dynamics.js';

export function p1Facts(save: SaveEnvelope) {
  if (isOmegaProfile(save)) return PrologueV1FactsSchema.parse(projectOmegaToP1State(save.state).facts);
  if (save.ruleVersion !== approval.ruleVersion || save.canonVersion !== approval.canonVersion) throw Error('RULE_PROJECTION_UNAVAILABLE');
  const { creationRequestHash: _serverOnly, ...facts } = save.state.facts;
  return PrologueV1FactsSchema.strip().parse(facts);
}

export function exactClue(id: unknown): string[] {
  if (typeof id !== 'string' || !book.clueIds.some(clue => clue === id)) return [];
  const text = (content.get(id) as { text?: unknown } | undefined)?.text;
  return Array.isArray(text) ? text.filter((line): line is string => typeof line === 'string') : [];
}

function named(id: unknown, fallback: string): string {
  return typeof id === 'string' ? approvedLabel(id) ?? fallback : fallback;
}
function enums<T extends string>(value: unknown, allowed: readonly T[]): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) throw Error('UNMAPPED_EVENT_VALUE');
  return value as T;
}

const resourceTypes = [
  ['stamina', 'stamina', '点', '体力'],
  ['spiritStamina', 'spirit_stamina', '点', '神识'],
  ['cultivationProgress', 'cultivation_progress', '点', '修炼进度'],
] as const;

function resourceSettlement(event: DomainEvent, player: string, settlementId: string): ResourceSettlement[] {
  const changes = StateDeltaSchema.parse(event.payload.stateDelta).factChanges;
  const rows: ResourceSettlement[] = [];
  for (const change of changes) {
    if (!change.before.present || !change.after.present) continue;
    const { before, after } = change;
    if (change.key === 'inventory') {
      const inventory = (value: unknown) => PrologueV1FactsSchema.shape.inventory.parse(value);
      const left = new Map(inventory(before.value).map(item => [item.itemId, item.quantity]));
      const right = new Map(inventory(after.value).map(item => [item.itemId, item.quantity]));
      for (const id of new Set([...left.keys(), ...right.keys()])) {
        if (!approvedLabel(id)) throw Error('UNAUTHORIZED_ITEM');
        const start = left.get(id) ?? 0;
        const end = right.get(id) ?? 0;
        if (start !== end) rows.push({
          settlementId, holderId: player, resourceId: id, dimension: 'item_stack', unit: '件',
          before: start, delta: end - start, after: end,
        });
      }
    }
    const descriptor = resourceTypes.find(([key]) => key === change.key);
    if (!descriptor) continue;
    const [resourceId, dimension, unit] = descriptor;
    if (typeof before.value !== 'number' || typeof after.value !== 'number'
      || !Number.isSafeInteger(before.value) || !Number.isSafeInteger(after.value)) throw Error('UNMAPPED_RESOURCE');
    rows.push({ settlementId, holderId: player, resourceId, dimension, unit, before: before.value,
      delta: after.value - before.value, after: after.value });
  }
  return rows;
}

export function resourceLabel(row: ResourceSettlement): string {
  return resourceTypes.find(([key]) => key === row.resourceId)?.[3] ?? named(row.resourceId, '物品');
}

type SettlementDetail = {
  text: string; function: FunctionKind; outcome?: NarrativeSettlement['outcome'];
  actor?: string | null; target?: unknown;
  volition?: NarrativeSettlement['volition']; materiality?: NarrativeSettlement['materiality'];
};
function projectFerryEvent(event:DomainEvent):SettlementDetail {
  const p=event.payload;
  if (event.type!=='omega.ferry.speech' && event.type!=='omega.ferry.allocation') throw Error('UNMAPPED_OMEGA_EVENT');
  if (p.playerWitness===false) return {text:'',actor:null,function:'still',materiality:'silent'};
  if (p.playerWitness!==true) throw Error('UNBOUND_WITNESS');
  if (event.type==='omega.ferry.speech') {
    const choice=enums(p.choice,['accept','refuse','waive'] as const);
    if (p.speaker!==ferryContent.ferryman || p.utterance!==ferryContent.speech[choice]) throw Error('INVALID_SPEECH');
    return {text:'岑九说：“'+ferryContent.speech[choice]+'”',actor:ferryContent.ferryman,function:'relation'};
  }
  const actor=enums(p.actor,[ferryContent.ferryman,ferryContent.keeper] as const);
  const outcome=enums(p.outcome,['awarded','relinquished'] as const);
  const name=actor===ferryContent.ferryman?'岑九':'管缆人';
  return {text:name+(outcome==='awarded'?'领到了备用缆绳。':'未能领到备用缆绳。'),actor,function:'transaction'};
}

function projectEvent(event: DomainEvent): SettlementDetail {
  const p = event.payload;
  switch (event.type) {
    case 'move.arrived':
      return { text: '已抵达' + named(p.toSublocationId ?? p.to, '目的地') + '。', function: 'travel', target: p.toSublocationId ?? p.to };
    case 'move.blocked':
      return { text: enums(p.reason, ['rockslide', 'unexplored']) === 'rockslide' ? '落石阻路，未能抵达。' : '前路尚未探明，未能抵达。',
        function: 'travel', outcome: 'failed' };
    case 'move.bypassed':
      return { text: '绕路抵达' + named(p.to, '目的地') + '。', function: 'travel', target: p.to };
    case 'observe.result': {
      const outcome = enums(p.result, ['found', 'none', 'blocked']);
      const subject = named(p.targetId, '眼前事物');
      if (outcome === 'found') {
        const clue = exactClue(p.clueId);
        if (!clue.length) throw Error('UNMAPPED_CLUE');
        return { text: '观察' + subject + '发现线索。' + clue.join(''), function: 'discovery', target: p.targetId };
      }
      if (outcome === 'blocked') return { text: '未能看清' + subject + '，没有取得新线索。', function: 'discovery', outcome: 'failed', target: p.targetId };
      return { text: '观察了' + subject + '，没有取得新线索。', function: 'still', target: p.targetId };
    }
    case 'talk.occurred': {
      const outcome = enums(p.outcome, ['on_topic', 'idle', 'refuse']);
      const npc = named(p.npcId, '对方');
      const approached = p.topicTag === 'obstacle_rockslide' ? '向' + npc + '求助处理落石。'
        : p.topicTag === 'player_warning' ? '提醒' + npc + '别去望气台。' : '';
      return { text: outcome === 'refuse' ? approached + npc + '拒绝了这件事。'
        : '与' + npc + (outcome === 'idle' ? '闲谈。' : '交谈过。'),
        function: 'relation', ...(outcome === 'refuse' ? { outcome: 'refused' } : {}), target: p.npcId };
    }
    case 'talk.topic_learned': {
      const clue = exactClue(p.clueId);
      if (!clue.length) throw Error('UNMAPPED_CLUE');
      return { text: '从' + named(p.npcId, '对方') + '处得知线索。' + clue.join(''), function: 'discovery', target: p.npcId };
    }
    case 'combat.resolved': {
      const outcome = enums(p.outcome, ['retreat', 'clear', 'clear_wounded']);
      const target = named(p.targetId, '对手');
      return { text: outcome === 'retreat' ? '交锋失利，规则结算已撤离。' : '已击退' + target + (outcome === 'clear_wounded' ? '，但受了伤。' : '。'),
        function: 'crisis', ...(outcome === 'retreat' ? { outcome: 'failed', volition: 'rule_forced' } : {}), target: p.targetId };
    }
    case 'cultivate.attempted': {
      const result = enums(p.result, ['progress', 'fatigue']);
      return { text: result === 'fatigue' ? '修炼因疲惫中止。' : '这一轮修炼已有进展。',
        function: 'cultivation', ...(result === 'fatigue' ? { outcome: 'attempted' } : {}) };
    }
    case 'item.acquired':
    case 'item.consumed':
      return { text: (event.type === 'item.acquired' ? '取得了' : '用掉了') + named(p.itemId, '物品') + '。',
        function: 'transaction', target: p.itemId };
    case 'quest.completed':
      return { text: '通渡任务达成，奖励尚待领取。', function: 'reward', actor: null,
        target: p.questId, volition: 'rule_forced' };
    case 'quest.reward_claimed':
      return { text: '已领取通渡奖励。', function: 'reward', target: p.rewardItemId };
    case 'item.depleted':
      return { text: named(p.itemId, '物品') + '已用尽。', function: 'transaction', actor: null,
        target: p.itemId, materiality: 'supporting', volition: 'rule_forced' };
    default:
      return { text: '该结算请查看可信回执。', function: 'still', actor: null, outcome: 'unknown', volition: 'unknown' };
  }
}

export function compileSettlement(raw: TurnReceipt, before: SaveEnvelope, after: SaveEnvelope) {
  const receipt = TurnReceiptV2Schema.parse(raw);
  if (receipt.decision.status !== 'accepted' || before.saveId !== after.saveId || before.saveId !== receipt.saveId ||
      before.revision + 1 !== after.revision || after.revision !== receipt.resultingRevision ||
      before.ruleVersion !== receipt.rulesVersion || after.ruleVersion !== receipt.rulesVersion ||
      before.canonVersion !== after.canonVersion || before.memoryPolicyVersion !== after.memoryPolicyVersion ||
      before.state.playerId !== after.state.playerId || (after.schemaVersion === 3 && after.branchId !== receipt.branchId) ||
      (before.schemaVersion === 3 && before.branchId !== receipt.branchId)) throw Error('N3_TRANSITION_MISMATCH');
  const oldFacts = p1Facts(before);
  const newFacts = p1Facts(after);
  if (newFacts.gameMinute !== receipt.clockMinute) throw Error('N3_CLOCK_MISMATCH');

  const resources: ResourceSettlement[] = [];
  const functions: FunctionKind[] = [];
  const settlements = receipt.decision.events.map((event): NarrativeSettlement => {
    const localId = event.id + ':0';
    const detail = isOmegaProfile(after) && event.type.startsWith('omega.') ? projectFerryEvent(event) : projectEvent(event);
    if (isOmegaProfile(after) && detail.outcome==='unknown') throw Error('UNMAPPED_OMEGA_EVENT');
    const deltas = resourceSettlement(event, after.state.playerId, localId);
    if (['item.consumed', 'item.acquired', 'quest.reward_claimed'].includes(event.type)) {
      const row = deltas.find(value => value.dimension === 'item_stack' &&
        value.resourceId === (event.payload.itemId ?? event.payload.rewardItemId));
      const quantity = event.payload.quantity;
      if (!row || typeof quantity !== 'number' || quantity <= 0 ||
          row.delta !== (event.type === 'item.consumed' ? -quantity : quantity)) throw Error('N3_RESOURCE_MISMATCH');
    }
    resources.push(...deltas);
    functions.push(detail.function);
    return {
      settlementId: localId, eventRef: event.id, actorId: detail.actor === undefined ? after.state.playerId : detail.actor,
      targetIds: typeof detail.target === 'string' && approvedLabel(detail.target) ? [detail.target] : [],
      kind: detail.outcome === 'unknown' ? 'UNMAPPED' : event.type,
      outcome: detail.outcome ?? 'completed', volition: detail.volition ?? 'voluntary',
      materiality: detail.materiality ?? 'essential', authorizedDescription: detail.text,
      provenance: [event.id],
    };
  });

  // Compare per-event values through the committed chain before using any balance in a render anchor.
  const inventoryBefore = new Map(oldFacts.inventory.map(item => [item.itemId, item.quantity]));
  const inventoryAfter = new Map(newFacts.inventory.map(item => [item.itemId, item.quantity]));
  for (const row of resources.filter(row => row.dimension === 'item_stack')) {
    if ((inventoryBefore.get(row.resourceId) ?? 0) !== row.before) throw Error('N3_RESOURCE_CHAIN');
    inventoryBefore.set(row.resourceId, row.after);
  }
  for (const id of new Set([...inventoryBefore.keys(), ...inventoryAfter.keys()])) {
    if ((inventoryBefore.get(id) ?? 0) !== (inventoryAfter.get(id) ?? 0)) throw Error('N3_RESOURCE_CHAIN');
  }
  return { receipt, settlements, resources, functions, oldFacts, newFacts };
}
