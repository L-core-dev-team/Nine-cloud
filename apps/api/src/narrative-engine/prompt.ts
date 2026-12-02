import type { MemoryContext } from './memory.js';
import type { CompiledSceneIntent } from './l4c3-literary-system.js';
import type { NarrativePromptState, PromptCharacter, SceneAction } from './types.js';

export type PromptInput = {
  state: NarrativePromptState;
  memory: MemoryContext;
  sceneType?: string | undefined;
  task?: string | undefined;
  /** Optional editorial brief compiled from settled state; never raw player prose. */
  director?: CompiledSceneIntent | undefined;
};

/**
 * A scene prompt is a world contract plus a literary invitation. It is not a
 * checklist of banned words. The only hard boundaries are settled facts,
 * presence, knowledge, action ownership and resource arithmetic.
 */
export function buildLiteraryPrompt({ state, memory, sceneType, task, director }: PromptInput): string {
  const lines: string[] = [];
  lines.push('你在写《九霄》的一场正文。读者要读到的是一场正在发生的人生，不是结算报告。');
  lines.push('');
  lines.push(`【场景】${state.place.label} · ${state.time.label} · ${state.sceneId}`);
  lines.push(`【视角】${viewpointLabel(state.viewpoint)}。一场之内保持这个叙述主体；对白可以有自己的声音。`);
  lines.push('');
  lines.push('【在场】');
  lines.push(state.cast.length ? state.cast.map(characterLine).join('\n') : '（这一场没有其他人在场）');
  if (state.offstage.length) {
    lines.push('');
    lines.push('【明确不在场】');
    lines.push(state.offstage.map(character => `${character.name}（${character.id}）`).join('、'));
    lines.push('他们不能在本场有动作、对白或即时反应。可以被回忆、被转述、被写信提到、出现在梦里；若正文提到，trace.mentionedAbsent 要列出。');
  }
  if (state.unknown.length) {
    lines.push('');
    lines.push('【位置未知】');
    lines.push(state.unknown.map(character => `${character.name}（${character.id}）`).join('、'));
    lines.push('系统没有确认他们是否在场。不要写成他们正在本场行动或发言；可以被人寻找、谈论、猜测，或作为回忆出现。');
  }
  if (state.narrator.hiddenCharacterCount > 0) {
    lines.push('');
    lines.push(`【未展示的角色】有 ${state.narrator.hiddenCharacterCount} 个角色被叙事边界隐藏；不要猜测其身份或行动。`);
  }
  lines.push('');
  lines.push('【玩家这一场真正做的】');
  lines.push(state.actions.filter(action => action.actor === 'player').map(actionLine).join('\n'));
  const npcActions = state.actions.filter(action => action.actor === 'npc');
  if (npcActions.length) {
    lines.push('');
    lines.push('【NPC 已结算的行动】');
    lines.push(npcActions.map(actionLine).join('\n'));
  }
  lines.push('');
  lines.push('【资源】');
  lines.push(state.resources.length
    ? state.resources.map(line => `· ${line.label}（${line.id}）：${line.before}${line.unit} ${line.delta >= 0 ? '+' : ''}${line.delta} = ${line.after}${line.unit}`).join('\n')
    : '（这一场没有资源变化）');
  if (director) {
    lines.push('');
    lines.push('【导演参考｜只是编辑建议，不是世界事实】');
    lines.push(`本场目标：${director.sceneGoal}`);
    lines.push(`场型建议：${director.recommendedBeat}。${director.dramaticTask}`);
    lines.push(`调度依据：${director.beatRationale}`);
    if (director.sensoryAnchors.length) {
      lines.push('【可用的可见细节】');
      lines.push(director.sensoryAnchors.map(anchor => `· ${anchor}`).join('\n'));
    }
    lines.push(`感官边界：${director.sensoryPolicy}`);
    lines.push('自主权边界：');
    lines.push(director.autonomyGuards.map(guard => `· ${guard}`).join('\n'));
    if (director.styleAdvisories.length) {
      lines.push('编辑提醒（可忽略，不构成禁词）：');
      lines.push(director.styleAdvisories.map(advice => `· ${advice}`).join('\n'));
    }
    lines.push('这些建议不能新增结算、地点、天气、阵法或人物行动；与上方状态冲突时，以上方状态为准。');
  }
  lines.push('');
  lines.push('【必须保住的事实】');
  lines.push(state.narrator.mayState.length ? state.narrator.mayState.map(fact => `· ${fact}`).join('\n') : '（没有额外事实，按在场与行动写）');
  if (state.narrator.withheldCount > 0) {
    lines.push('');
    lines.push('【叙事边界】');
    lines.push(`有 ${state.narrator.withheldCount} 条未公开事实没有放进本提示，也不会展示其内容。不要猜测、不要替旁白确认。人物可以不知道、误解、撒谎；这些是文学，不是错误。`);
  }
  lines.push('');
  lines.push('【前文正文】');
  if (memory.recent.length) {
    for (const scene of memory.recent) lines.push(`— ${scene.sceneId} —\n${scene.prose}`);
  } else {
    lines.push('（这是第一场）');
  }
  if (memory.olderDigest.length) {
    lines.push('');
    lines.push('【更早的声音】');
    lines.push(memory.olderDigest.join('\n'));
  }
  if (memory.voiceSamples.length) {
    lines.push('');
    lines.push('【人物声音样本】');
    lines.push(memory.voiceSamples.map(line => `· ${line}`).join('\n'));
  }
  const visibleSignals = memory.signals.filter(signal => signal.visibility !== 'hidden');
  if (visibleSignals.length) {
    const open = visibleSignals.filter(signal => signal.status === 'open');
    const recentlyClosed = visibleSignals.filter(signal => signal.status !== 'open').slice(-8);
    lines.push('');
    lines.push('【长期线】');
    lines.push([...open, ...recentlyClosed].map(signal => `· [${signal.kind}] ${signal.label}${signal.status === 'open' ? '（未闭合）' : ''}`).join('\n'));
    lines.push('这些是叙事侧的线头，不是新的世界事实；可以回收、改写含义，不能凭它们发明结算。');
  }
  if (memory.openThreads.length) {
    lines.push('');
    lines.push('【还开着的线】');
    lines.push(memory.openThreads.map(thread => `· ${thread.label}（${thread.id}）`).join('\n'));
  }
  lines.push('');
  lines.push(`【这一场的文学任务】${sceneType ? `场型：${sceneType}。` : ''}${task ?? '让人物为各自的目的行动，让这一场发生一件不可逆的小事。'}`);
  lines.push('');
  lines.push('【自由】');
  lines.push('除上述事实边界外，你可以自由决定场景细节、对话、节奏、人物反应、比喻、留白和叙事顺序。');
  lines.push('人物可以撒谎、误解、软弱、贪婪、体面、失败、改变；不必每场升华，不必让人物替作者总结道理。');
  lines.push('如果人物说了错话，trace.speaking.mode 标 lie / mistake / rumor；不要为了“正确”把人物改成全知。');
  lines.push('记忆、转述、书信、梦境、幻觉、心理描写、视角转换都可以使用；只要不把未确认的内容写成旁白确认的世界事实。');
  lines.push('');
  lines.push('【输出格式】');
  lines.push('先写正文，放在 <prose> 与 </prose> 之间；再写一个短 trace，放在 <trace> 与 </trace> 之间。');
  lines.push('trace 只记录这一场实际用到的状态，不写解释：');
  lines.push('{"present":["在场角色 id"],"mentionedAbsent":["被提到但不在场的角色 id"],"speaking":[{"npcId":"id","mode":"truth|lie|mistake|rumor"}],"knowledgeUsed":[{"npcId":"id","factId":"事实 id","mode":"knows|believes|suspects|does_not_know|unknown"}],"playerAction":{"intentId":"意图 id","status":"completed|attempted|failed|refused|not_done","evidence":"正文中实现该行动的一句原话；refused/not_done 可留空"},"resources":[{"id":"资源 id","before":0,"delta":0,"after":0}],"threads":["线 id"]}');
  lines.push('trace 中的 intentId 和资源 id 必须逐字使用上方方括号或全角括号内的 id；不要翻译、改写或用名称代替。');
  lines.push('playerAction.evidence 必须逐字复制正文中连续的一整句；不能概括、改写、拼接或加省略号。先选定原句，再原样粘贴。');
  lines.push('正文里不要出现“玩家”“已结算”“回执”“场次”这类系统词；用人物会用的称呼。');
  lines.push('不要输出 JSON 以外的解释，不要在 trace 前后写注释。');
  return lines.join('\n');
}

function characterLine(character: PromptCharacter): string {
  const names = [character.name, ...character.aliases].join(' / ');
  const knowledge = character.knowledge.length
    ? character.knowledge.map(entry => entry.hint ? `${entry.hint}（未展示事实）` : `${entry.factId}=${knowledgeLabel(entry.mode)}`).join('；')
    : '没有额外知情记录（不等于明确不知道）';
  const hidden = character.hiddenKnowledgeCount
    ? `；另有 ${character.hiddenKnowledgeCount} 条未公开知情记录（不展示）`
    : '';
  return `· ${names}（${character.id}）：${knowledge}${hidden}`;
}

function actionLine(action: SceneAction): string {
  const cues = action.negativeCues?.length ? `；禁止把此意图写成：${action.negativeCues.join('、')}` : '';
  return `· [${action.intentId}] ${action.summary} — ${action.mode} / ${action.status}${action.required ? '（必须实现）' : ''}${cues}`;
}

function viewpointLabel(viewpoint: NarrativePromptState['viewpoint']): string {
  if (viewpoint === 'first') return '第一人称“我”';
  if (viewpoint === 'third') return '第三人称，但叙述只贴近玩家';
  return '第二人称“你”';
}

function knowledgeLabel(mode: PromptCharacter['knowledge'][number]['mode']): string {
  if (mode === 'knows') return '知道';
  if (mode === 'believes') return '相信（可能错）';
  if (mode === 'suspects') return '怀疑';
  if (mode === 'does_not_know') return '明确不知道';
  return '未知';
}
