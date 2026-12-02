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
  /** System tokens are soft by default; strict experiments can harden them. */
  strictSystemTokens?: boolean;
  /** A negative cue in prose is soft by default; strict experiments can harden it. */
  strictActionCues?: boolean;
  /** Payment/receipt direction is soft unless the evidence sentence has an explicit receive cue. */
  strictActionDirection?: boolean;
};

const SYSTEM_WORDS: readonly { word: string; severity: 'hard' | 'soft' }[] = [
  { word: '玩家', severity: 'hard' },
  { word: '已结算', severity: 'soft' },
  { word: '回执', severity: 'soft' },
  { word: '结算结果', severity: 'soft' },
  { word: '场次', severity: 'soft' },
];

const MENTION_CONTEXT = /想起|记得|回忆|梦见|梦里|幻觉|信里|书信|听说|据说|转述|提到|问起|念起|仿佛|好像|旧事|往事/u;
const ACTION_VERB = /说|道|问|答|笑|走|跑|推|进|坐|拿|递|喝|看|抬|转|站|靠|伸|收|放|抓|拉|抱|打|杀|给|接/u;
const OUTBOUND = /还|付|交给|递给|推给|放在|付账|结账/u;
const INBOUND = /收下|收进|接过|拿走|揣进|得到|收起/u;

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
      code: 'TRACE_MISSING',
      severity: requireTrace ? 'hard' : 'soft',
      message: requireTrace ? '缺少 trace，无法验证状态' : '没有 trace，只做了文本层校验',
    });
  }

  const narration = stripDialogue(prose);
  for (const entry of SYSTEM_WORDS) {
    if (narration.includes(entry.word)) {
      violations.push({
        code: 'SYSTEM_TOKEN',
        severity: options.strictSystemTokens ? entry.severity : 'soft',
        message: `旁白出现系统词“${entry.word}”`,
        detail: entry.word,
      });
    }
  }
  for (const [index, fact] of state.narrator.mustNotState.entries()) {
    if (fact.trim().length >= 2 && narration.includes(fact)) {
      const sentence = sentenceContaining(narration, fact);
      const epistemicFrame = MENTION_CONTEXT.test(sentence);
      violations.push({
        code: 'FORBIDDEN_FACT',
        severity: epistemicFrame ? 'soft' : 'hard',
        message: epistemicFrame
          ? '被禁止确认的事实出现在回忆/转述/梦境语境；需要按人物知情与来源复核'
          : '旁白写出了被明确禁止确认的事实',
        detail: `forbidden_${index}`,
      });
    }
  }
  violations.push(...personViolations(state, narration, options.strictPerson ?? false));

  const characters = new Map<string, CharacterState>();
  for (const character of [...state.cast, ...state.offstage, ...state.unknown]) characters.set(character.id, character);

  const declaredAbsent = new Set(trace?.mentionedAbsent ?? []);
  for (const character of state.offstage) {
    const names = [character.name, ...character.aliases];
    const hit = names.find(name => name.length >= 2 && containsName(narration, name));
    if (!hit) continue;
    if (declaredAbsent.has(character.id)) continue;
    const sentence = sentenceContaining(narration, hit);
    const memoryContext = MENTION_CONTEXT.test(sentence);
    const referenceOnly = hasPossessiveReference(sentence, hit);
    violations.push({
      code: 'ABSENT_NAME',
      severity: memoryContext || referenceOnly ? 'soft' : 'hard',
      message: memoryContext || referenceOnly
        ? `不在场人物 ${character.name} 出现在回忆/转述/所属物语境；建议 trace.mentionedAbsent 声明`
        : `旁白写到不在场人物 ${character.name}`,
      detail: character.id,
    });
  }
  // A declared mention is not a license to make an absent character act.
  for (const character of state.offstage) {
    const names = [character.name, ...character.aliases];
    const hit = names.find(name => name.length >= 2 && containsName(narration, name));
    if (!hit) continue;
    const sentence = sentenceContaining(narration, hit);
    if (!ACTION_VERB.test(sentence)) continue;
    const memoryContext = MENTION_CONTEXT.test(sentence);
    if (memoryContext || hasPossessiveReference(sentence, hit)) continue;
    violations.push({
      code: 'ABSENT_ACTION',
      severity: 'hard',
      message: `不在场人物 ${character.name} 在旁白里做出动作/对白`,
      detail: character.id,
    });
  }
  for (const character of state.unknown) {
    const names = [character.name, ...character.aliases];
    const hit = names.find(name => name.length >= 2 && containsName(narration, name));
    if (!hit) continue;
    const sentence = sentenceContaining(narration, hit);
    if (!ACTION_VERB.test(sentence) || hasPossessiveReference(sentence, hit)) continue;
    violations.push({
      code: 'UNVERIFIED_PRESENCE',
      severity: 'soft',
      message: `位置未知的 ${character.name} 在旁白里行动；需要场景投影确认`,
      detail: character.id,
    });
  }

  if (trace) {
    const castIds = new Set(state.cast.map(character => character.id));
    const knownIds = new Set([...castIds, ...state.offstage.map(row => row.id), ...state.unknown.map(row => row.id)]);
    for (const id of trace.present) {
      if (castIds.has(id)) continue;
      const severity = state.offstage.some(row => row.id === id) ? 'hard' : 'soft';
      violations.push({
        code: severity === 'hard' ? 'CAST_EXTRA' : 'UNVERIFIED_PRESENCE',
        severity,
        message: severity === 'hard' ? `trace.present 含不在场角色 ${id}` : `trace.present 含位置未确认角色 ${id}`,
        detail: id,
      });
    }
    for (const row of trace.speaking) {
      if (castIds.has(row.npcId)) continue;
      const offstage = state.offstage.some(character => character.id === row.npcId);
      violations.push({
        code: offstage ? 'SPEAKER_NOT_PRESENT' : 'UNVERIFIED_PRESENCE',
        severity: offstage ? 'hard' : 'soft',
        message: offstage ? `发言者 ${row.npcId} 不在场` : `发言者 ${row.npcId} 位置未确认`,
        detail: row.npcId,
      });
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
    violations.push(...actionViolations(state, trace, prose, options));
    violations.push(...resourceViolations(state, trace));
    const threadIds = new Set(state.threads.map(thread => thread.id));
    for (const id of trace.threads) {
      if (!threadIds.has(id)) violations.push({ code: 'THREAD_UNKNOWN', severity: 'soft', message: `trace 引用了未登记的线 ${id}`, detail: id });
    }
    for (const id of declaredAbsent) {
      if (!knownIds.has(id)) violations.push({
        code: 'CAST_EXTRA', severity: 'soft', message: `mentionedAbsent 含未登记角色 ${id}`, detail: id,
      });
    }
  }

  return dedupe(violations);
}

function actionViolations(state: NarrativeState, trace: NarrativeTrace, prose: string, options: ValidateOptions): Violation[] {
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
  const cue = action.negativeCues?.find(phrase => phrase && prose.includes(phrase));
  if (cue) {
    const cueSentence = sentenceContaining(prose, cue);
    const playerSaysIt = /你[^。！？!?]{0,30}(说|道|答应|承诺|点头|应下)/u.test(cueSentence);
    const settledNegative = action.mode === 'refrain'
      && (action.status === 'refused' || action.status === 'not_done')
      && (trace.playerAction.status === 'refused' || trace.playerAction.status === 'not_done');
    violations.push({
      code: playerSaysIt && settledNegative ? 'ACTION_INVERSION' : 'ACTION_CUE',
      severity: options.strictActionCues || (playerSaysIt && settledNegative) ? 'hard' : 'soft',
      message: playerSaysIt && settledNegative
        ? '正文让玩家说出了与“未答应”结算相反的承诺'
        : '正文出现了与负向意图相反的措辞',
      detail: cue,
    });
  }
  const directionText = trace.playerAction.evidence && prose.includes(trace.playerAction.evidence)
    ? sentenceContaining(prose, trace.playerAction.evidence)
    : '';
  if (action.mode === 'do' && trace.playerAction.status === 'completed'
    && OUTBOUND.test(action.summary) && INBOUND.test(directionText) && !INBOUND.test(action.summary)
    && !/找零|找回|退还/u.test(directionText)) {
    const explicitReceive = /收进|接过|收入|收取|拿回|揣进/u.test(directionText);
    const playerReceives = playerIsReceiving(directionText);
    violations.push({
      code: 'ACTION_DIRECTION',
      severity: options.strictActionDirection || (explicitReceive && playerReceives) ? 'hard' : 'soft',
      message: explicitReceive && playerReceives
        ? '行动摘要方向是付出/交给，正文却让玩家收取'
        : '行动摘要方向是付出/交给，正文出现收取方向；需要语义复核',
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

function playerIsReceiving(text: string): boolean {
  const match = INBOUND.exec(text);
  if (!match) return false;
  const prefix = text.slice(Math.max(0, match.index - 16), match.index);
  return /你|玩家/u.test(prefix);
}

function hasPossessiveReference(sentence: string, name: string): boolean {
  const marker = `${name}的`;
  let from = 0;
  while (true) {
    const index = sentence.indexOf(marker, from);
    if (index < 0) return false;
    const after = sentence[index + marker.length];
    // "顾九的确推门" and "顾九的却..." are adverbs, not possession.
    if (after !== '确' && after !== '却') return true;
    from = index + marker.length;
  }
}

function containsName(text: string, name: string): boolean {
  return text.includes(name);
}

function sentenceContaining(text: string, needle: string): string {
  const sentences = text.split(/(?<=[。！？!?])/u);
  return sentences.find(sentence => sentence.includes(needle)) ?? text;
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
