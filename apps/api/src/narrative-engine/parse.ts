import type { ActionStatus, EpistemicMode, NarrativeTrace, ParsedScene } from './types.js';

const MODES: readonly EpistemicMode[] = ['knows', 'believes', 'suspects', 'does_not_know', 'unknown'];
const STATUSES: readonly ActionStatus[] = ['completed', 'attempted', 'failed', 'refused', 'not_done'];
const SPEAKING_MODES = ['truth', 'lie', 'mistake', 'rumor'] as const;

export function parseSceneOutput(text: string): ParsedScene {
  const proseMatch = text.match(/<prose>([\s\S]*?)<\/prose>/u);
  const traceMatch = text.match(/<trace>([\s\S]*?)<\/trace>/u);
  const prose = (proseMatch?.[1] ?? text.split('<trace>')[0] ?? '').trim();
  if (!traceMatch) return { prose, trace: null, traceError: 'missing trace block' };
  try {
    return { prose, trace: parseTrace(traceMatch[1] ?? '') };
  } catch (error) {
    return { prose, trace: null, traceError: error instanceof Error ? error.message : 'invalid trace' };
  }
}

export function parseTrace(rawText: string): NarrativeTrace {
  const start = rawText.indexOf('{');
  const end = rawText.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('trace is not a JSON object');
  const raw = JSON.parse(rawText.slice(start, end + 1)) as Record<string, unknown>;
  const present = strings(raw.present, 'present');
  const mentionedAbsent = strings(raw.mentionedAbsent, 'mentionedAbsent');
  const speaking = array(raw.speaking, 'speaking').map((row, index) => {
    const object = record(row, `speaking[${index}]`);
    const npcId = string(object.npcId, `speaking[${index}].npcId`);
    const mode = string(object.mode, `speaking[${index}].mode`);
    if (!SPEAKING_MODES.includes(mode as typeof SPEAKING_MODES[number])) throw new Error(`invalid speaking mode ${mode}`);
    return { npcId, mode: mode as typeof SPEAKING_MODES[number] };
  });
  const knowledgeUsed = array(raw.knowledgeUsed, 'knowledgeUsed').map((row, index) => {
    const object = record(row, `knowledgeUsed[${index}]`);
    const mode = string(object.mode, `knowledgeUsed[${index}].mode`) as EpistemicMode;
    if (!MODES.includes(mode)) throw new Error(`invalid knowledge mode ${mode}`);
    return {
      npcId: string(object.npcId, `knowledgeUsed[${index}].npcId`),
      factId: string(object.factId, `knowledgeUsed[${index}].factId`),
      mode,
    };
  });
  const action = record(raw.playerAction, 'playerAction');
  const status = string(action.status, 'playerAction.status') as ActionStatus;
  if (!STATUSES.includes(status)) throw new Error(`invalid action status ${status}`);
  const resources = array(raw.resources, 'resources').map((row, index) => {
    const object = record(row, `resources[${index}]`);
    return {
      id: string(object.id, `resources[${index}].id`),
      before: number(object.before, `resources[${index}].before`),
      delta: number(object.delta, `resources[${index}].delta`),
      after: number(object.after, `resources[${index}].after`),
    };
  });
  return {
    present,
    mentionedAbsent,
    speaking,
    knowledgeUsed,
    playerAction: {
      intentId: string(action.intentId, 'playerAction.intentId'),
      status,
      ...(typeof action.evidence === 'string' && action.evidence.trim() ? { evidence: action.evidence.slice(0, 400) } : {}),
    },
    resources,
    threads: strings(raw.threads, 'threads'),
  };
}

function array(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`${field} must be an array`);
  if (value.length > 128) throw new Error(`${field} is too long`);
  return value;
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${field} must be an object`);
  return value as Record<string, unknown>;
}

function string(value: unknown, field: string): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 400) throw new Error(`${field} must be a string`);
  return value;
}

function strings(value: unknown, field: string): string[] {
  return array(value, field).map((row, index) => string(row, `${field}[${index}]`));
}

function number(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${field} must be a number`);
  return value;
}
