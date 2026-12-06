import type { NarrativeRole, RoleAdapter } from './narrative-scheduler.js';
import { createProviderTransport, type ProviderConfig } from './provider-protocol.js';
export { createProviderTransport } from './provider-protocol.js';
export type { ProviderConfig } from './provider-protocol.js';
export type SlotConfig={enabled:boolean;required?:boolean;dependencies?:NarrativeRole[];timeoutMs:number;maxOutputTokens:number;retries:number;primary:ProviderConfig;fallback?:ProviderConfig};
export function providerAdapter(config:ProviderConfig,env:Record<string,string|undefined>,fetcher:typeof fetch=fetch):RoleAdapter {
 const transport=createProviderTransport(config,env,fetcher);
 return async(input,signal)=>{
  const temporalInstruction = input.context.memoryEvidence ? 'memoryEvidence 指明这些授权记忆所属的存档、规则和截至修订。每条 evidence 标明来源、NPC 获知时点与记忆类别：historical 只能作为过去发生的事；last-observed 只代表上次获知，不能据此断言现在未变；superseded 已被后续见证取代，只能作为带明确失效限定的历史回忆；belief 是角色看法；unclassified 不可作为事实证据。observedAtMinute 是获知时间，eventRevision 是授权事件修订，均不可冒充所述事实的实际发生时间。' : '';
  const prompt=JSON.stringify({instruction:'只叙述已提交回执中的结果。npcMemories 是按 NPC 授权和存档记忆策略过滤后的观察，只能帮助对应 NPC 表达，不得改变回执中的事实、规则结果或玩家状态。npcUtterances 是绑定当前直接发言 NPC 的作者文本，逐字保留，不得转给其他 NPC。playerConditionLines 是规则投影允许呈现的玩家身体状态，只用于描述，不可推断原因或改变事实。没有被检索出的记忆不代表事件没有发生。候选文本仅是表达建议，不得新增权威状态或规则。'+temporalInstruction,role:input.role,receipt:input.receipt,npcMemories:input.context.npcMemories,playerConditionLines:input.context.playerConditionLines??[],npcUtterances:input.context.npcUtterances??[],...(input.context.memoryEvidence?{memoryEvidence:input.context.memoryEvidence}:{}),candidates:input.candidates});
  if(prompt.length>100_000)throw new Error('NARRATIVE_CONTEXT_TOO_LARGE');
  return transport({mode:'legacy',prompt,maxOutputTokens:input.maxOutputTokens},signal);
 };
}
