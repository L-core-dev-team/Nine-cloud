/**
 * Qwen-execution · 05 类型与接口定义（设计原型，供 Codex 落地时对齐）
 * 不是对正式工程的修改；与 verify/runner-v2.mjs、verify/ledger-v2.mjs 的可执行语义一一对应。
 */

// ---------- 传输边界：结构化结果，禁止裸 catch 吞诊断 ----------
export type FailurePhase = 'dns' | 'tcp' | 'tls' | 'send' | 'headers' | 'body' | 'timeout' | 'unknown';
/** PROVABLY_PRE_SEND：请求字节未完整写出且无响应头，可证明未计费；其余一律保守 UNCERTAIN */
export type ErrorClass = 'PROVABLY_PRE_SEND' | 'UNCERTAIN';

export type TransportOutcome =
  | { kind: 'RESPONSE'; http: number; raw: string; truncated?: boolean }
  | { kind: 'FAILURE'; phase: FailurePhase; errorClass: ErrorClass; code: string; message: string };

/** 意外 throw 的保守分类器：保留 code/message，默认 UNCERTAIN */
export declare function classifyUnexpectedThrow(error: unknown): TransportOutcome;

// ---------- 请求状态机 ----------
export type RequestState =
  | 'PLANNED' | 'RESERVED' | 'IN_FLIGHT'
  | 'FINALIZED' | 'QUARANTINED' | 'NOT_SENT_RELEASED'
  | 'SKIPPED_DOMAIN' | 'NOT_RUN';

/** 格结果：交付校验失败是数据，不是控制停止 */
export type CellOutcome =
  | 'LITERARY' | 'SCHEMA_INVALID' | 'ANCHOR_UNKNOWN' | 'ANCHOR_MISSING' | 'ANCHOR_INVISIBLE'
  | 'RESPONSE_FORMAT_UNKNOWN' | 'RESPONSE_LIMIT_UNKNOWN' | 'REFUSAL' | 'OUTPUT_EMPTY'
  | 'HTTP_REJECTED' | 'HTTP_429_METERED' | `HTTP_${number}`
  | 'TRANSPORT_UNCERTAIN' | 'TRANSPORT_PRE_SEND'
  | 'USAGE_UNVERIFIED' | 'USAGE_OUTSIDE_SIGNED_BOUND' | 'SERVED_MODEL_MISMATCH' | null;

// ---------- 费用状态机 ----------
export type CostState = 'KNOWN' | 'UNKNOWN' | 'RELEASED' | null;

export interface Reservation {
  id: string; provider: string; estimateCny: number;
  phase: string; cellId: string | null; attempt: number; at: string;
}

export interface UnknownEntry {
  id: string; provider: string; phase: string; cellId: string | null;
  worstCny: number; reservationId: string; at: string;
  resolved: boolean;
  resolution?: UnknownResolution; actualCny?: number;
  evidence?: Evidence; authorizedBy?: string; resolvedAt?: string;
}

export type UnknownResolution = 'PROVEN_NOT_BILLED' | 'ACTUAL_COST' | 'ACCEPTED_AS_SPENT';

export interface Evidence {
  kind: 'PROVIDER_USAGE_EXPORT' | 'PROVIDER_COSTS_API' | 'OWNER_ATTESTATION' | 'RESPONSE_RETRIEVAL' | 'PRE_SEND_ERROR_CLASS' | 'HTTP_STATUS';
  reference: string; sha256: string; // 64hex，证据内容哈希，append-only 审计引用
}

export interface AuditEntry {
  seq: number; at: string; op: string; prevHash: string; hash: string;
  [detail: string]: unknown;
}

// ---------- 账本 v2 API（继承 v1 不变量，新增 phase 未知与对账） ----------
export interface LedgerV2 {
  readonly path: string;
  snapshot(): Promise<LedgerState>;
  /** 负债 = spent(含保守未知) + reserved */
  liability(provider?: string | null): Promise<number>;
  /** 本 phase 未裁定未知（实验门控只看自己阶段） */
  phaseUnknown(phase: string): Promise<{ calls: number; cny: number }>;
  reserve(input: { provider: string; estimateCny: number; phase: string; cellId?: string; attempt?: number }): Promise<{ id: string }>;
  /** costCny=null → 保守未知隔离；确定性拒绝/可证明未发出 → 0 */
  settle(input: { id: string; costCny: number | null }): Promise<void>;
  /** 未知唯一出口：证据 + 授权，绝不静默删除 */
  resolveUnknown(input: {
    entryId: string; resolution: UnknownResolution; actualCny?: number;
    evidence: Evidence; authorizedBy: string; requireSignature?: boolean; ownerSignature?: string;
  }): Promise<void>;
  /** 崩溃遗留开放预留 → 保守转未知，绝不释放预算 */
  reconcileOpenReservations(): Promise<number>;
  verifyAuditChain(): Promise<boolean>;
}

export interface LedgerState {
  schemaVersion: string; currency: 'CNY';
  caps: { totalCny: number | null; providers: Record<string, { maxCny: number }> };
  providers: Record<string, ProviderUsage>; total: ProviderUsage;
  reservations: Record<string, Reservation>;
  unknowns: Record<string, UnknownEntry>;
  breaches: Breach[]; audit: AuditEntry[]; updatedAt: string;
}
export interface ProviderUsage { spentCny: number; reservedCny: number; calls: number; unknownCny: number; unknownCalls: number }
export interface Breach { at: string; provider: string; kind: 'PROVIDER' | 'TOTAL'; capCny: number; actualCny: number; phase: string }

// ---------- 供应商故障域 ----------
export type DomainStatus = 'ACTIVE' | 'SUSPENDED' | 'CIRCUIT_OPEN';
export type DomainReason =
  | 'TRANSPORT_UNCERTAIN' | 'USAGE_ANOMALY' | 'SERVED_MODEL_DRIFT'
  | 'PROVIDER_AUTH_OR_BALANCE' | 'PROVIDER_REJECTED_FROZEN_BODY'
  | 'CIRCUIT_OPEN' | 'PROVIDER_CAP' | `LAUNCH_HEALTH_FAILED:${string}` | null;
export interface DomainState { status: DomainStatus; reason: DomainReason; consecutiveUncertain: number; skipped: number }

// ---------- 停止分类与政策 ----------
export type StopScope = 'GLOBAL' | 'DOMAIN' | 'CELL';
export type GlobalStop =
  | 'APPROVAL_EXPIRED' | 'TOTAL_LIABILITY_CAP' | 'LEDGER_BREACH' | 'OPENING_DRIFT'
  | 'CLAIM_CONFLICT' | 'JOURNAL_FAILURE' | 'BINDING_DRIFT' | 'UNKNOWN_GLOBAL_POLICY' | 'TRANSPORT_UNCERTAIN' | 'USAGE_UNVERIFIED';

export type UnknownPolicy = 'STOP_GLOBAL' | 'STOP_DOMAIN' | 'QUARANTINE_AND_CONTINUE_UNDER_CAP';

export interface ExperimentPolicyV2 {
  version: string;
  maxCalls: number; capCny: number;
  maxInFlightPerProvider: 1; maxRetries: 0; maxReplacementCalls: number;
  unknownPolicy: UnknownPolicy;
  domainCircuitThreshold: number;   // 默认 2
  preSendRelease: boolean;          // 可证明未发出 → 零费用释放
  schedule: 'PAIR_BLOCK' | 'HASH_ORDER';
}

// ---------- 票据 v2（新增字段，旧字段语义不变） ----------
export interface TicketV2 {
  approvedMaxCalls: number; approvedMaxSpendCny: number; expiresAt: string;
  manifestSha256: string; rubricSha256: string; sharedLedgerOpeningSha256: string;
  policy: ExperimentPolicyV2;
  randomizationCommitment: string;  // HMAC 盐承诺
  scheduleCommitment: string;       // SHA256(格ID序列) —— 新增
  launchProbePolicy: 'FREE_NON_GENERATION_REQUIRED'; // 新增：启动探针承诺
  priorJournalSha256?: string; priorCommitment?: string; // resume 票据绑定前次证据
  lane: 'FORMAL' | 'G0_DEV';        // 新增：开发车道标记
}

// ---------- 运行器注入钩子 ----------
export interface RunnerHooks {
  transport(cell: Cell): Promise<TransportOutcome>;
  meter(cell: Cell, parsed: unknown): { costCny: number | null; withinBound: boolean };
  validate(cell: Cell, parsed: unknown): CellOutcome;   // 确定性交付校验
  identity(cell: Cell, parsed: unknown): boolean;       // servedModel/service_tier
  healthProbes?(provider: string): Promise<{ ok: boolean; code: string }>;
  testFault?(event: { phase: 'after-reserve-before-response' | 'response-durable-before-settle'; index: number; cellId: string }): Promise<void>;
}

export interface Cell {
  id: string; taskId: string; model: 'M1' | 'M2'; arm: 'N3' | 'N1-R';
  provider: string; worstCny: number; bodySha256: string;
}

// ---------- 日志与恢复 ----------
export interface CellRow {
  id: string; state: RequestState; outcome: CellOutcome;
  costCny: number | null; costState: CostState;
  transport?: TransportOutcome; http?: number; durationMs?: number; domainReason?: DomainReason;
}

export type RecoveryStatus =
  | 'NOT_STARTED' | 'PRE_RESERVATION' | 'POSSIBLY_DISPATCHED' | 'RESPONSE_RECOVERABLE'
  | 'QUARANTINED' | 'SETTLED_NOT_FINALIZED' | 'FINALIZED' | 'SKIPPED_DOMAIN';

export type RecoveryAction =
  | 'DISPATCH_UNDER_NEW_TICKET' | 'RELEASE_UNDER_NEW_TICKET'
  | 'RECONCILE_TO_UNKNOWN_THEN_RESOLVE' | 'SETTLE_ONLY_UNDER_NEW_TICKET'
  | 'RESOLVE_UNKNOWN_WITH_EVIDENCE' | 'FINISH_JOURNAL_ONLY' | 'NEW_TICKET_ONLY' | 'NONE';

export interface RecoveryReport {
  id: string; status: RecoveryStatus; allowedAction: RecoveryAction;
  openReservation: string | null; unknownEntry: string | null; recoverableChargeCny: number | null;
}

export interface RunSummary {
  experimentId: string; runId: string; manifestSha: string; scheduleCommitment: string; policyVersion: string;
  planned: number; attempted: number; finalized: number; quarantined: number; skippedDomain: number; notRun: number;
  stop: GlobalStop | null; domains: Record<string, DomainState>;
  launchHealth: Record<string, { ok: boolean; code: string }> | null;
  liabilityCny: number; phaseUnknown: { calls: number; cny: number };
  cells: Array<Pick<CellRow, 'id' | 'state' | 'outcome' | 'costState'>>;
}

export interface StagingCommitment {
  summarySha: string; priorCommitment: string | null; commitment: string; sealedAt: string;
}

// ---------- 暴露登记册（盲评冻结完整性） ----------
export interface ExposureRecord {
  cellId: string; caseId: string; exposureKind: 'ACCIDENTAL_DEV_READ' | 'G0_DEV_LANE' | 'REJECTED_DRAFT_DIAGNOSIS';
  at: string; scope: string; disposition: 'NO_LONGER_INDEPENDENT_HOLDOUT';
}