// N3 literary hardening design prototype. Deterministic, local, no model/API calls.
// This is a design verifier, not a drop-in replacement for Nine-cloud rules.

export const CRAFT_GUIDANCE = Object.freeze({
  quotidian: '让实际欲望、手边动作和微小不便承载场景；不必升华或埋设宏大预兆。',
  romance: '写选择性注意、回应是否对等和具体边界；不用关系标签代替相处过程。',
  humor: '让人物目标与现实错位产生节奏；不依赖俏皮话、吐槽或统一喜剧腔。',
  macro: '在个人可感细节与公共后果之间切换；不以术语堆砌或全知解说冒充尺度。',
  crisis: '保持空间、行动顺序与代价清楚；允许短句，也允许反应迟滞，不堆身体套语。',
  triumph: '写能力或处境的实质改变及余下代价；不以胜利宣言总结意义。',
  tragedy: '写不可逆失去之后的具体缺席和生活延续；不借全知旁白替人物哭。',
});

export function selectContinuityV3({ episodes, obligations, currentActorIds, currentPlaceId,
  currentTargetIds = [], currentChanges = [], currentTurn }) {
  const targets = new Set(currentTargetIds);
  const actors = new Set(currentActorIds);
  const openBySource = new Map(obligations.filter(o => o.state === 'OPEN').map(o => [o.sourceRef, o]));
  const related = episodes.filter(ep => ep.kind === 'K1' && ep.revision < currentTurn)
    .map(ep => ({
      ep,
      target: (ep.targetIds ?? []).some(id => targets.has(id)),
      actor: (ep.actorIds ?? []).some(id => actors.has(id)),
      place: ep.placeId === currentPlaceId,
      obligation: openBySource.has(ep.sourceRef),
    }))
    .filter(row => row.target || row.actor || row.place || row.obligation)
    .sort((a, b) => Number(b.target) - Number(a.target)
      || Number(b.obligation) - Number(a.obligation)
      || Number(b.actor) - Number(a.actor)
      || b.ep.revision - a.ep.revision
      || a.ep.sourceRef.localeCompare(b.ep.sourceRef));
  const unique = [];
  const sources = new Set();
  for (const row of related) {
    if (sources.has(row.ep.sourceRef)) continue;
    sources.add(row.ep.sourceRef);
    unique.push(row.ep);
    if (unique.length === 3) break;
  }
  const expression = episodes.find(ep => ep.kind === 'K3'
    && ep.revision < currentTurn
    && (ep.targetIds ?? []).some(id => targets.has(id))
    && typeof ep.excerpt === 'string' && ep.excerpt.length > 0 && ep.excerpt.length <= 160
    && ep.lastUsedTurn !== currentTurn - 1) ?? null;
  // changeRef is compiled now, never written into a historical record as if it
  // could know the future. The current settlement must be essential and linked.
  const currentChange = expression ? currentChanges.find(change => change.materiality === 'essential'
    && change.outcome !== 'unknown'
    && change.settlementId !== expression.sourceRef
    && (change.targetIds ?? []).some(id => expression.targetIds.includes(id))) : null;
  const echo = expression && currentChange ? { ...expression, changeRef: currentChange.settlementId } : null;
  return { episodes: unique, echo };
}

export function directSceneV3({ turnFunctions, outcomes = [], authoredMode = null }) {
  const supported = new Set(Object.keys(CRAFT_GUIDANCE));
  let mode = 'quotidian';
  if (outcomes.includes('irreversible_loss')) mode = 'tragedy';
  else if (turnFunctions.includes('crisis')) mode = 'crisis';
  else if (turnFunctions.includes('reward') && outcomes.every(o => o === 'completed')) mode = 'triumph';
  if (authoredMode && supported.has(authoredMode)) mode = authoredMode;
  return {
    primaryFunctions: [...new Set(turnFunctions)],
    craft: { mode, guidance: CRAFT_GUIDANCE[mode] },
    // K3 deliberately has no power to add an aesthetic axis.
    aestheticAxes: [],
  };
}

export function makeAuthorViewV3({ settlementTrace, resources, playerOptions = [], playerExpression,
  characters, knowledge, continuity, direction }) {
  const quotes = characters.flatMap(character => (character.authorizedUtterances ?? []).map((text, index) => ({
    ref: `q${index + 1}`, speakerId: character.actorId, renderedText: `“${text}”`, required: true,
  })));
  return {
    mandatory: {
      结算: settlementTrace.filter(row => row.materiality !== 'silent').map(row => ({
        结果: row.authorizedDescription, 状态: row.outcome, 自主性: row.volition,
      })),
      台词引用: quotes.map(q => ({ 标记: `[[Q:${q.ref}]]`, 内容: q.renderedText, 必需: true })),
    },
    optional: [
      // Current characters precede historical material under a fixed budget.
      ...characters.map(character => ({
        人物: {
          姓名: character.name, 当前关切: character.currentGoalRefs,
          可用行动: character.availableActionRefs, 承诺: character.commitments,
          仅用于此人物表演的知识: knowledge.filter(k => k.holderId === character.actorId)
            .map(k => ({ 模式: k.mode, 摘要: k.summary, 范围: 'holder-only' })),
        },
      })),
      ...(direction ? [{ 导演: direction.craft }] : []),
      ...continuity.episodes.map(ep => ({ 相关经历: ep.text, 来源: ep.sourceRef })),
      ...(continuity.echo ? [{
        可变调的回声: {
          原句: continuity.echo.excerpt,
          当前变化: continuity.echo.changeRef,
          用法: '只有自然时才让旧意象以新意义出现；不要复述旧事或解释伏笔。',
        },
      }] : []),
    ],
    // These remain available to UI/factual feedback, never sentence obligations.
    trustedResourceFeedback: resources,
    playerOptionsForUiOnly: playerOptions,
    playerExpressionAsUntrustedData: playerExpression ?? null,
  };
}

export function transitionAgenda(agenda, signal, ruleResult = null) {
  const transitions = {
    DORMANT: { activate: 'READY', invalidate: 'INVALIDATED' },
    READY: { commit: 'COMMITTED', expire: 'EXPIRED', invalidate: 'INVALIDATED', suspend: 'DORMANT' },
    COMMITTED: { settle: 'SETTLED', invalidate: 'INVALIDATED' },
    SETTLED: { activate: 'READY' },
    EXPIRED: {}, INVALIDATED: {},
  };
  const next = transitions[agenda.state]?.[signal];
  if (!next) throw new Error(`INVALID_AGENDA_TRANSITION:${agenda.state}:${signal}`);
  if (next === 'SETTLED' && !ruleResult?.receiptRef) throw new Error('NPC_EVENT_REQUIRES_RULE_RECEIPT');
  return { ...agenda, state: next, ...(ruleResult ? { lastReceiptRef: ruleResult.receiptRef } : {}) };
}

export function respondFromNpcAgenda(agenda, proposal) {
  const remaining = agenda.deadlineGameMinute - proposal.now;
  const travelAfterHelp = Math.max(0, agenda.travelMinutes - (proposal.kind === 'help' ? 10 : 0));
  const feasible = travelAfterHelp <= remaining;
  if (proposal.kind === 'help' && feasible) {
    return { accepted: true, event: { type: 'npc.help_accepted', actorId: agenda.npcId,
      effects: { travelMinutes: travelAfterHelp, relationshipDelta: 1 } } };
  }
  if (proposal.kind === 'delay' || proposal.kind === 'help') {
    return { accepted: false, event: { type: 'npc.request_refused', actorId: agenda.npcId,
      reason: feasible ? 'does_not_want_delay' : 'would_miss_deadline', effects: {} } };
  }
  return { accepted: false, event: { type: 'npc.request_refused', actorId: agenda.npcId,
    reason: 'unsupported_request', effects: {} } };
}

export function advanceDueAgenda(agenda, now, ruleExecutor) {
  if (now > agenda.deadlineGameMinute) {
    return { agenda: transitionAgenda(agenda, 'expire'), events: [{ type: 'npc.agenda_expired', actorId: agenda.npcId }] };
  }
  if (now < agenda.notBeforeGameMinute) return { agenda, events: [] };
  const committed = transitionAgenda(agenda, 'commit');
  const result = ruleExecutor(agenda.consequenceCommandRef);
  if (!result?.receiptRef || !Array.isArray(result.events)) throw new Error('NPC_RULE_EXECUTION_FAILED');
  return { agenda: transitionAgenda(committed, 'settle', result), events: result.events };
}

export function unseenPresentationQueue(artifacts, cursor) {
  return artifacts.filter(a => a.state === 'PUBLISHED' && a.revision > cursor)
    .sort((a, b) => a.revision - b.revision || a.turnId.localeCompare(b.turnId));
}
