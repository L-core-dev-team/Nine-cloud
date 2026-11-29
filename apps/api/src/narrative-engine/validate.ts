import type {
  CharacterState,
  NarrativeState,
  NarrativeTrace,
  Violation,
} from './types.js';

export type ValidateOptions = {
  /** L4 experimental paths require a trace; product compatibility can run without it. */
  requireTrace?: boolean;
  /** Person drift is soft by default; strict adoption experiments can make it hard. */
  strictPerson?: boolean;
};

const SYSTEM_WORDS: readonly { word: string; severity: 'hard' | 'soft' }[] = [
  { word: '玩家', severity: 'hard' },
  { word: '已结算', severity: 'soft' },
  { word: '回执', severity: 'soft' },
  { word: '结算结果', severity: 'soft' },
  { word: '场次', severity: 'soft' },
];

export function validateScene(
  state: NarrativeState,
  prose: string,
  trace: NarrativeTrace | null,
  options: ValidateOptions = {},
): Violation[] {
  const violations: Violation[] = [];
  const requireTrace = options.requireTrace ?? true;
  if (!prose.trim()) violations.push({ code: 'PROSE_EMPTY', severity: 'hard', message: '正文为空' });
  if (!trace) {
    violations.push({
      code: requireTrace ? 'TRACE_MISSING' : 'TRACE_MISSING',
      severity: requireTrace ? 'hard' : 'soft',
      message: requireTrace ? '缺少 trace，无法验证状态' : '没有 trace，只做了文本层校验',
    });
  }

  const narration = stripDialogue(prose);
  for (const entry of SYSTEM_WORDS) {
    if (narration.includes(entry.word)) {
      violations.push({
        code: 'SYSTEM_TOKEN',
        severity: entry.severity,
        message: `旁白出现系统词“${entry.word}”`,
        detail: entry.word,
      });
    }
  }
  violations.push(...personViolations(state, narration, options.strictPerson ?? false));

  const characters = new Map<string, CharacterState>();
  for (const character of [...state.cast, ...state.offstage]) characters.set(character.id, character);

  const declaredAbsent = new Set(trace?.mentionedAbsent ?? []);
  for (const character of state.offstage) {
    const names = [character.name, ...character.aliases];
    if (declaredAbsent.has(character.id)) continue;
    if (names.some(name => name.length >= 2 && narration.includes(name))) {
      violations.push({
        code: 'ABSENT_NAME',
        severity: 'hard',
        message: `旁白写到不在场人物 ${character.name}`,
        detail: character.id,
      });
    }
  }
  // Guard against a name explicitly declared absent but not in the registry.
  for (const id of declaredAbsent) {
    if (!characters.has(id)) violations.push({
      code: 'CAST_EXTRA', severity: 'soft', message: `mentionedAbsent 含未登记角色 ${id}`, detail: id,
    });
  }

  if (trace) {
    const castIds = new Set(state.cast.map(character => character.id));
    for (const id of trace.present) {
      if (!castIds.has(id)) violations.push({ code: 'CAST_EXTRA', severity: 'hard', message: `trace.present 含不在场角色 ${id}`, detail: id });
    }
    for (const row of trace.speaking) {
      if (!castIds.has(row.npcId)) violations.push({ code: 'SPEAKER_NOT_PRESENT', severity: 'hard', message: `发言者 ${row.npcId} 不在场`, detail: row.npcId });
    }
    for (const row of trace.knowledgeUsed) {
      const character = characters.get(row.npcId);
      if (!character) {
        violations.push({ code: 'KNOWLEDGE_VIOLATION', severity: 'soft', message: `知情记录指向未登记角色 ${row.npcId}`, detail: row.npcId });
        continue;
      }
      const settled = character.knowledge.find(entry => entry.factId === row.factId)?.mode ?? 'unknown';
      if (settled === 'does_not_know' && row.mode === 'knows') {
        violations.push({
          code: 'KNOWLEDGE_VIOLATION', severity: 'hard',
          message: `${character.name} 明确不知道 ${row.factId}，trace 却写成知道`,
          detail: `${row.npcId}/${row.factId}`,
        });
      } else if (settled === 'unknown' && row.mode === 'knows') {
        violations.push({
          code: 'UNVERIFIED_KNOWLEDGE', severity: 'soft',
          message: `${character.name} 对 ${row.factId} 没有知情记录（不等于不知道），写作“知道”需人工确认`,
          detail: `${row.npcId}/${row.factId}`,
        });
      } else if ((settled === 'believes' || settled === 'suspects') && row.mode === 'knows') {
        violations.push({
          code: 'UNVERIFIED_KNOWLEDGE', severity: 'soft',
          message: `${character.name} 只是${settled === 'believes' ? '相信' : '怀疑'} ${row.factId}，trace 写成知道（可能是本场刚确认）`,
          detail: `${row.npcId}/${row.factId}`,
        });
      } else if (settled === 'knows' && row.mode === 'does_not_know') {
        violations.push({
          code: 'UNVERIFIED_KNOWLEDGE', severity: 'soft',
          message: `${character.name} 已知道 ${row.factId}，trace 却声明不知道（可能是隐瞒）`,
          detail: `${row.npcId}/${row.factId}`,
        });
      }
    }
    violations.push(...actionViolations(state, trace, prose));
    violations.push(...resourceViolations(state, trace));
    const threadIds = new Set(state.threads.map(thread => thread.id));
    for (const id of trace.threads) {
      if (!threadIds.has(id)) violations.push({ code: 'THREAD_UNKNOWN', severity: 'soft', message: `trace 引用了未登记的线 ${id}`, detail: id });
    }
  }

  // Absent-name scan runs even without trace; it is the one check that does not need self-report.
  return dedupe(violations);
}

function actionViolations(state: NarrativeState, trace: NarrativeTrace, prose: string): Violation[] {
  const action = state.actions.find(row => row.actor === 'player' && row.intentId === trace.playerAction.intentId);
  if (!action) return [{ code: 'ACTION_INVERSION', severity: 'hard', message: `trace 指向未知玩家意图 ${trace.playerAction.intentId}` }];
  const violations: Violation[] = [];
  if (action.mode === 'refrain' && (trace.playerAction.status === 'completed' || trace.playerAction.status === 'attempted')) {
    violations.push({
      code: 'ACTION_INVERSION', severity: 'hard',
      message: `玩家意图是“不做/不开口”，trace 却写成 ${trace.playerAction.status}`,
      detail: action.intentId,
    });
  } else if (trace.playerAction.status !== action.status) {
    violations.push({
      code: 'ACTION_INVERSION', severity: 'hard',
      message: `玩家行动状态被改写：结算为 ${action.status}，trace 写成 ${trace.playerAction.status}`,
      detail: action.intentId,
    });
  }
  if ((trace.playerAction.status === 'completed' || trace.playerAction.status === 'attempted')
    && (!trace.playerAction.evidence || !prose.includes(trace.playerAction.evidence))) {
    violations.push({
      code: 'ACTION_EVIDENCE_MISSING', severity: 'hard',
      message: '玩家行动写成已发生/已尝试，但 trace 没有给出可核对的正文原句',
      detail: action.intentId,
    });
  }
  if (action.mode === 'refrain' && action.status !== 'refused' && action.status !== 'not_done') {
    violations.push({
      code: 'ACTION_INVERSION', severity: 'hard',
      message: `负向意图的结算状态异常：${action.status}`,
      detail: action.intentId,
    });
  }
  return violations;
}

function resourceViolations(state: NarrativeState, trace: NarrativeTrace): Violation[] {
  const violations: Violation[] = [];
  const byId = new Map(trace.resources.map(row => [row.id, row]));
  for (const line of state.resources) {
    const row = byId.get(line.id);
    if (!row) {
      violations.push({ code: 'RESOURCE_MISMATCH', severity: 'hard', message: `trace 漏掉资源 ${line.label}`, detail: line.id });
      continue;
    }
    if (row.before !== line.before || row.delta !== line.delta || row.after !== line.after) {
      violations.push({
        code: 'RESOURCE_MISMATCH', severity: 'hard',
        message: `资源 ${line.label} 与结算不一致`,
        detail: `${line.before}${line.delta >= 0 ? '+' : ''}${line.delta}=${line.after} vs ${row.before}${row.delta >= 0 ? '+' : ''}${row.delta}=${row.after}`,
      });
    }
    if (row.before + row.delta !== row.after) {
      violations.push({ code: 'RESOURCE_MISMATCH', severity: 'hard', message: `trace 里 ${line.label} 自身不平衡`, detail: line.id });
    }
  }
  for (const row of trace.resources) {
    if (!state.resources.some(line => line.id === row.id)) {
      violations.push({ code: 'RESOURCE_MISMATCH', severity: 'soft', message: `trace 多出未登记资源 ${row.id}`, detail: row.id });
    }
  }
  return violations;
}

function personViolations(state: NarrativeState, narration: string, strict: boolean): Violation[] {
  const count = (pattern: RegExp) => (narration.match(pattern) ?? []).length;
  const i = count(/我/gu);
  const you = count(/你/gu);
  const he = count(/[他她]/gu);
  let hit = false;
  let message = '';
  if (state.viewpoint === 'second' && i >= 3 && i > you) {
    hit = true;
    message = `第二人称场景里“我”出现 ${i} 次，“你” ${you} 次，叙述主体可能漂移`;
  } else if (state.viewpoint === 'first' && you >= 3 && you > i) {
    hit = true;
    message = `第一人称场景里“你”出现 ${you} 次，“我” ${i} 次，叙述主体可能漂移`;
  } else if (state.viewpoint === 'third' && you >= 3 && you > he) {
    hit = true;
    message = `第三人称场景里“你”出现 ${you} 次，“他/她” ${he} 次，叙述主体可能漂移`;
  }
  return hit ? [{ code: 'VIEWPOINT_DRIFT', severity: strict ? 'hard' : 'soft', message }] : [];
}

/** Remove quoted speech so character lies and second-person address are not mistaken for narration. */
export function stripDialogue(text: string): string {
  return text
    .replace(/“[^”]*”/gu, '')
    .replace(/「[^」]*」/gu, '')
    .replace(/『[^』]*』/gu, '')
    .replace(/"[^"\n]*"/gu, '');
}

function dedupe(violations: readonly Violation[]): Violation[] {
  const seen = new Set<string>();
  return violations.filter(violation => {
    const key = `${violation.code}\0${violation.severity}\0${violation.detail ?? ''}\0${violation.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function hasHardViolation(violations: readonly Violation[]): boolean {
  return violations.some(violation => violation.severity === 'hard');
}
