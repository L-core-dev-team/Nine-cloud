/**
 * R05 candidate: deterministic presentation of the host's PUBLIC experience.
 * This module owns no auth, world state, RNG, grants, database, or HTTP service.
 * Only the existing host turn transaction can accept an action and emit events.
 */
export const GENESIS_RUNTIME_VERSION = "genesis-public-opportunities-r05-v1";
const identityKeys = ["saveId", "branchId", "ruleVersion", "canonVersion", "canonArtifactHash"];
const kinds = new Set(["move", "observe", "talk", "use_item", "combat", "acquire_item", "quest"]);
const uuid = value => typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const text = (value, max) => typeof value === "string" && value.length > 0 && value.length <= max && !!value.trim();
const sameIdentity = (left, right) => object(right) && identityKeys.every(key => left[key] === right[key]);
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;

export class GenesisContractError extends Error {
  constructor(code) { super(code); this.name = "GenesisContractError"; this.code = code; }
}
const requireValue = (ok, code) => { if (!ok) throw new GenesisContractError(code); };
function freeze(value) {
  for (const item of Object.values(value)) if (object(item) || Array.isArray(item)) freeze(item);
  return Object.freeze(value);
}
function identityOf(value) {
  requireValue(object(value) && typeof value.saveId === "string" && /^game-[a-f0-9]{64}$/.test(value.saveId) && value.branchId === "root" &&
    text(value.ruleVersion, 200) && text(value.canonVersion, 200) &&
    (value.canonArtifactHash === null || (typeof value.canonArtifactHash === "string" && /^sha256:[a-f0-9]{64}$/i.test(value.canonArtifactHash))), "GENESIS_IDENTITY_MISMATCH");
  return Object.fromEntries(identityKeys.map(key => [key, value[key]]));
}

/** Validate the exposed receipt binding; not an independent rule evaluator. */
function receiptBinding(receipt, identity, boundary, { acceptedOnly = false } = {}) {
  const code = "GENESIS_RECEIPT_MISMATCH";
  requireValue(object(receipt) && receipt.saveId === identity.saveId && uuid(receipt.idempotencyKey) &&
    integer(receipt.resultingRevision) && receipt.resultingRevision <= boundary && object(receipt.decision), code);
  const current = Object.hasOwn(receipt, "branchId") || Object.hasOwn(receipt, "rulesVersion");
  requireValue(!current || (receipt.branchId === identity.branchId && receipt.rulesVersion === identity.ruleVersion), code);
  const decision = receipt.decision, accepted = decision.status === "accepted";
  requireValue(["accepted", "rejected", "clarify"].includes(decision.status) && (!acceptedOnly || accepted), code);
  if (!accepted) {
    // A legacy noncommitted receipt has no rule binding. Do not guess it.
    requireValue(current && decision.revision === receipt.resultingRevision, code);
    return { accepted: false, outcome: null, events: [] };
  }
  requireValue(receipt.resultingRevision > 0 && decision.nextRevision === receipt.resultingRevision &&
    Array.isArray(decision.events) && decision.events.length > 0 && decision.events.length <= 128 &&
    (current ? ["success", "legal_failure"].includes(decision.outcome) : decision.outcome === undefined), code);
  const seen = new Set();
  const events = decision.events.map(event => {
    requireValue(object(event) && uuid(event.id) && !seen.has(event.id) &&
      event.saveId === identity.saveId && (event.branchId ?? "root") === identity.branchId &&
      (!current || event.branchId === identity.branchId) &&
      event.ruleVersion === identity.ruleVersion && event.source === "RULES" &&
      event.beforeRevision === receipt.resultingRevision - 1 && event.afterRevision === receipt.resultingRevision &&
      text(event.type, 200) && text(event.occurredAt, 100), code);
    seen.add(event.id);
    // Do not copy event payloads, state deltas, seeds, fingerprints or unknown fields.
    return { eventId: event.id, type: event.type, occurredAt: event.occurredAt };
  });
  return { accepted: true, outcome: current ? decision.outcome : "unspecified-legacy", events };
}

const memoryLabels = new Map([
  ["quest.completed", "一次任务完成"], ["quest.reward_claimed", "一次奖励领取"],
  ["move.bypassed", "一次绕路通行"], ["observe.result", "一次观察"],
  ["talk.topic_learned", "一次交谈中的获知"], ["talk.occurred", "一次交谈"],
  ["item.acquired", "一次取得"], ["item.consumed", "一次使用"],
  ["combat.resolved", "一次应对"], ["cultivate.attempted", "一次修炼"],
  ["move.blocked", "一次未能成行的尝试"], ["move.arrived", "一次抵达"],
]);
function memoryTitle(events, outcome) {
  if (outcome === "legal_failure") return "一次已结算的尝试";
  for (const [type, label] of memoryLabels) if (events.some(event => event.type === type)) return label;
  return "一次行动";
}

/**
 * Input is the authenticated host's /experience core, INCLUDING its already
 * public actions. Determinism here cannot prove that the host projection itself
 * reveals no hidden information. Unknown extra fields are never copied/read.
 */
export function projectExperience(experience, expectedIdentity) {
  requireValue(object(experience) && experience.schemaVersion === 1 && integer(experience.revision), "GENESIS_INVALID_EXPERIENCE");
  const identity = identityOf(experience.identity), revision = experience.revision, view = experience.view;
  requireValue(expectedIdentity === undefined || sameIdentity(identity, identityOf(expectedIdentity)), "GENESIS_IDENTITY_MISMATCH");
  requireValue(object(view) && view.schemaVersion === 1 && view.revision === revision && sameIdentity(identity, view), "GENESIS_IDENTITY_MISMATCH");
  if (view.sceneSpec !== null) {
    requireValue(object(view.sceneSpec) && object(view.sceneSpec.stand) &&
      sameIdentity(identity, view.sceneSpec.stand) && view.sceneSpec.stand.revision === revision &&
      view.sceneSpec.stand.placeId === view.place?.id, "GENESIS_IDENTITY_MISMATCH");
  }
  requireValue(Array.isArray(experience.actions) && experience.actions.length <= 256, "GENESIS_ACTIONS_MISMATCH");
  const seenActions = new Set();
  const opportunities = experience.actions.map(action => {
    requireValue(object(action) && text(action.id, 200) && kinds.has(action.kind) && text(action.label, 500) &&
      text(action.text, 8000) && !seenActions.has(action.id), "GENESIS_ACTIONS_MISMATCH");
    seenActions.add(action.id);
    return { id: "genesis:" + action.id, actionId: action.id, kind: action.kind, title: action.label,
      text: action.text, optional: true, promisesOutcome: false };
  }).sort((a, b) => compare(a.id, b.id));
  const story = experience.story;
  requireValue(object(story) && Array.isArray(story.items) && story.items.length <= 100 &&
    (story.nextBefore === null || (integer(story.nextBefore) && story.nextBefore < revision)), "GENESIS_STORY_MISMATCH");
  const revisions = new Set(), turns = new Set(), eventIds = new Set();
  let textCharacters = 0;
  const memories = story.items.map(item => {
    requireValue(object(item) && (item.text === null || (typeof item.text === "string" && item.text.length <= 100000)) &&
      [null, "model", "deterministic", "legacy"].includes(item.source), "GENESIS_STORY_MISMATCH");
    textCharacters += item.text?.length ?? 0;
    requireValue(textCharacters <= 850000, "GENESIS_STORY_MISMATCH");
    const binding = receiptBinding(item.receipt, identity, revision, { acceptedOnly: true });
    const r = item.receipt.resultingRevision, turnId = item.receipt.idempotencyKey;
    requireValue(!revisions.has(r) && !turns.has(turnId), "GENESIS_STORY_MISMATCH");
    revisions.add(r); turns.add(turnId);
    for (const event of binding.events) {
      requireValue(!eventIds.has(event.eventId), "GENESIS_STORY_MISMATCH");
      eventIds.add(event.eventId);
    }
    return { id: "memory:" + identity.saveId + ":" + turnId, revision: r, turnId,
      title: memoryTitle(binding.events, binding.outcome), outcome: binding.outcome,
      source: { kind: "committed-public-receipt", identity, revision: r, turnId, events: binding.events },
      text: item.text, textSource: item.source };
  }).sort((a, b) => a.revision - b.revision);
  requireValue(story.nextBefore === null || (memories.length > 0 && story.nextBefore < memories[0].revision), "GENESIS_STORY_MISMATCH");
  return freeze({ schemaVersion: 1, providerVersion: GENESIS_RUNTIME_VERSION, identity,
    sourceRevision: revision, opportunities, memories, nextBefore: story.nextBefore });
}

/**
 * Freeze one proposal before sending it. Persist/retry THIS exact request and
 * key after an uncertain outcome; never rebuild it from a refreshed offer list.
 * The host still authenticates, interprets, validates and atomically commits it.
 */
export function prepareActivation(projected, opportunityId, idempotencyKey) {
  requireValue(object(projected) && projected.schemaVersion === 1 && projected.providerVersion === GENESIS_RUNTIME_VERSION &&
    integer(projected.sourceRevision) && projected.sourceRevision < Number.MAX_SAFE_INTEGER &&
    Array.isArray(projected.opportunities) && uuid(idempotencyKey), "GENESIS_INVALID_ACTIVATION");
  const identity = identityOf(projected.identity);
  const selected = projected.opportunities.filter(item => object(item) && item.id === opportunityId);
  requireValue(selected.length === 1, "GENESIS_UNKNOWN_OPPORTUNITY");
  const opportunity = selected[0];
  requireValue(text(opportunity.actionId, 200) && opportunity.id === "genesis:" + opportunity.actionId &&
    text(opportunity.text, 8000), "GENESIS_INVALID_ACTIVATION");
  return freeze({ schemaVersion: 1, providerVersion: GENESIS_RUNTIME_VERSION, saveId: identity.saveId,
    identity, sourceRevision: projected.sourceRevision, actionId: opportunity.actionId, opportunityId,
    request: { text: opportunity.text, expectedRevision: projected.sourceRevision, idempotencyKey, requestNarrative: false } });
}

/**
 * Recover an original request by its exposed receipt identity. null means
 * unknown, not cancelled/not-sent. No latest projection is required: the action
 * may have disappeared since it committed. The host owns request fingerprint
 * verification; this function cannot attest to raw text or authorize a write.
 */
export function matchReceipt(activation, receipt) {
  requireValue(object(activation) && activation.schemaVersion === 1 && activation.providerVersion === GENESIS_RUNTIME_VERSION &&
    integer(activation.sourceRevision) && activation.sourceRevision < Number.MAX_SAFE_INTEGER && object(activation.request) &&
    activation.request.expectedRevision === activation.sourceRevision && uuid(activation.request.idempotencyKey) &&
    text(activation.actionId, 200) && activation.opportunityId === "genesis:" + activation.actionId &&
    text(activation.request.text, 8000) && activation.request.requestNarrative === false, "GENESIS_INVALID_ACTIVATION");
  const identity = identityOf(activation.identity);
  requireValue(activation.saveId === identity.saveId, "GENESIS_INVALID_ACTIVATION");
  if (receipt === null) return freeze({ status: "unknown", saveId: identity.saveId, requestKey: activation.request.idempotencyKey });
  requireValue(receipt?.idempotencyKey === activation.request.idempotencyKey, "GENESIS_RECEIPT_MISMATCH");
  const binding = receiptBinding(receipt, identity, activation.sourceRevision + 1);
  requireValue(receipt.resultingRevision === activation.sourceRevision + (binding.accepted ? 1 : 0), "GENESIS_RECEIPT_MISMATCH");
  return freeze({ status: "confirmed", decision: receipt.decision.status, outcome: binding.outcome,
    saveId: identity.saveId, requestKey: receipt.idempotencyKey, resultingRevision: receipt.resultingRevision,
    eventIds: binding.events.map(event => event.eventId) });
}
