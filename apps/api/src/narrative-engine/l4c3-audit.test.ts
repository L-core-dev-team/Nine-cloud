import { describe, expect, it } from 'vitest';
import { auditNarrativeSurface } from './l4c3-audit.js';

const entities = [
  { id: 'gu', name: '顾照棠', lifecycle: 'dead' as const },
  { id: 'shen', name: '沈弃', lifecycle: 'alive' as const },
];

const secrets = [{
  id: 'secret_master',
  topic: '掌门死因',
  leakKeywords: ['赵玄朗亲手杀害了掌门'],
}];

describe('L4c.3 bounded literary audit', () => {
  it('classifies a quoted secret as dialogue, not narrator confirmation', () => {
    const result = auditNarrativeSurface({
      prose: '守门弟子低声说：“你可知道，其实赵玄朗亲手杀害了掌门？”',
      entities,
      secrets,
    });
    expect(result.hardBlocked).toBe(false);
    expect(result.semanticModelUsed).toBe(false);
    expect(result.findings.find(finding => finding.kind === 'secret_review')?.frame).toBe('dialogue');
    expect(result.findings.every(finding => finding.severity === 'soft')).toBe(true);
  });

  it('does not flag a dead character acting inside a memory or dream frame', () => {
    const result = auditNarrativeSurface({
      prose: '沈弃想起顾照棠拔剑那夜，梦里他又站起身，替自己挡了一刀。',
      entities,
      secrets,
    });
    expect(result.findings.some(finding => finding.kind === 'dead_action_review')).toBe(false);
  });

  it('reports a dead character acting in present narration only as a soft review', () => {
    const result = auditNarrativeSurface({
      prose: '顾照棠站起身，拔剑挡在门前。',
      entities,
      secrets,
    });
    const finding = result.findings.find(row => row.kind === 'dead_action_review');
    expect(finding?.severity).toBe('soft');
    expect(finding?.requiresSemanticReview).toBe(true);
  });

  it('distinguishes forced body movement from voluntary surrender in the explanation', () => {
    const result = auditNarrativeSurface({
      prose: '阵法的锁链一紧，你身不由己地跪了下来。',
      settledRuleForced: true,
    });
    const finding = result.findings.find(row => row.kind === 'autonomy_review');
    expect(finding?.severity).toBe('soft');
    expect(finding?.explanation).toContain('已结算规则');
  });

  it('turns style patterns into advisories, never a forbidden-phrase gate', () => {
    const result = auditNarrativeSurface({
      prose: '这不是碑，是账。宏大的苍茫的浩瀚的亘古的永恒的回声压下来。',
    });
    expect(result.hardBlocked).toBe(false);
    expect(result.findings.some(finding => finding.kind === 'style_advisory')).toBe(true);
    expect(result.findings.every(finding => finding.severity === 'soft')).toBe(true);
  });

  it('does not claim semantic accuracy from a surface pass', () => {
    const result = auditNarrativeSurface({ prose: '沈弃把账本合上。', entities, secrets });
    expect(result.findings).toHaveLength(0);
    expect(result.semanticModelUsed).toBe(false);
    expect(result.hardBlocked).toBe(false);
  });
});
