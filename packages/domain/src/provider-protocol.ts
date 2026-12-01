import { providerHttp } from './provider-http.js';

type Protocol='openai-chat'|'openai-responses'|'anthropic-messages'|'gemini-content';
export type ProviderConfig={protocol:Protocol;baseUrl:string;model:string;keyEnv:string;temperature?:number;top_p?:number;reasoning?:'none'|'low'|'medium'|'high'|'max';thinking?:'enabled'|'disabled';thinkingLevel?:'low'|'high';responseFormat?:'json_object';maxTokensField?:'max_tokens'|'max_completion_tokens'};
export type ProviderMessage={role:'user'|'assistant';content:string};
type ProviderInput={mode:'legacy';prompt:string;maxOutputTokens:number}|{mode:'card';system:string;messages:readonly ProviderMessage[];maxOutputTokens:number};
const protocols=['openai-chat','openai-responses','anthropic-messages','gemini-content'];

/**
 * Freeze files use null for "unset" sampling parameters, while the transport
 * uses undefined. Normalize exactly those nulls, accept the freeze-side `topP`
 * spelling, and reject conflicting or non-numeric values rather than dropping
 * them. The returned object can be hashed to reproduce the effective config.
 */
export function normalizeProviderConfig(config:ProviderConfig):ProviderConfig{
 if(!config||typeof config!=='object')throw new Error('INVALID_PROVIDER_CONFIG');
 const raw=config as unknown as Record<string,unknown>;
 const normalized={...raw};
 const temperature=raw.temperature;
 const topPUnderscore=raw.top_p;
 const topPAlias=raw.topP;
 if(temperature===null)delete normalized.temperature;
 else if(temperature!==undefined&&(typeof temperature!=='number'||!Number.isFinite(temperature)))throw new Error('INVALID_PROVIDER_PARAMETER');
 for(const value of [topPUnderscore,topPAlias]){
  if(value!==undefined&&value!==null&&(typeof value!=='number'||!Number.isFinite(value)))throw new Error('INVALID_PROVIDER_PARAMETER');
 }
 if(topPUnderscore!==undefined&&topPUnderscore!==null&&topPAlias!==undefined&&topPAlias!==null&&topPUnderscore!==topPAlias)throw new Error('INVALID_PROVIDER_PARAMETER');
 if(topPUnderscore===null||topPUnderscore===undefined){if(topPAlias===null||topPAlias===undefined)delete normalized.top_p;else normalized.top_p=topPAlias;}
 delete normalized.topP;
 return normalized as unknown as ProviderConfig;
}

export function effectiveProviderTransportConfig(config:ProviderConfig):Record<string,unknown>{
 const normalized=normalizeProviderConfig(config);
 return {protocol:normalized.protocol,baseUrl:normalized.baseUrl,model:normalized.model,keyEnv:normalized.keyEnv,temperature:normalized.temperature??null,topP:normalized.top_p??null,reasoning:normalized.reasoning??null,thinking:normalized.thinking??null,thinkingLevel:normalized.thinkingLevel??null,responseFormat:normalized.responseFormat??null,maxTokensField:normalized.maxTokensField??null,samplingOmitted:providerSamplingOmitted(normalized)};
}

/** True when the transport will omit temperature/top_p for this model/provider mode. */
export function providerSamplingOmitted(config:ProviderConfig):boolean{
 return ['claude-opus-5-5','claude-sonnet-5','claude-sonnet-5-5','gemini-3.8-flash'].includes(config.model.trim().toLowerCase())||config.reasoning!==undefined;
}


/** Shared protocol construction and parsing; no game or card semantics. */
export function createProviderTransport(config:ProviderConfig,env:Record<string,string|undefined>,fetcher:typeof fetch=fetch) {
 config=normalizeProviderConfig(config);
 if(!config||!protocols.includes(config.protocol)||typeof config.model!=='string'||!config.model.trim()||config.model.length>200||/[\r\n\0]/.test(config.model)||typeof config.keyEnv!=='string'||!/^NARRATIVE_KEY_[A-Z0-9_]+$/.test(config.keyEnv))throw new Error('INVALID_PROVIDER_CONFIG');
 const url=new URL(config.baseUrl);
 if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw new Error('PROVIDER_HTTPS_REQUIRED');
 const key=env[config.keyEnv];if(!key)throw new Error('PROVIDER_CREDENTIAL_MISSING');
 for(const [value,min,max] of [[config.temperature,0,2],[config.top_p,0,1]] as const)if(value!==undefined&&(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max))throw new Error('INVALID_PROVIDER_PARAMETER');
 if(config.reasoning!==undefined&&!['none','low','medium','high','max'].includes(config.reasoning))throw new Error('INVALID_PROVIDER_PARAMETER');
 if(config.thinking!==undefined&&!['enabled','disabled'].includes(config.thinking))throw new Error('INVALID_PROVIDER_PARAMETER');
 if(config.thinkingLevel!==undefined&&!['low','high'].includes(config.thinkingLevel))throw new Error('INVALID_PROVIDER_PARAMETER');
 if(config.responseFormat!==undefined&&config.responseFormat!=='json_object')throw new Error('INVALID_PROVIDER_PARAMETER');
 if(config.maxTokensField!==undefined&&!['max_tokens','max_completion_tokens'].includes(config.maxTokensField))throw new Error('INVALID_PROVIDER_PARAMETER');
 return async(input:ProviderInput,signal:AbortSignal)=>{
  const endpoint=new URL(url);let path=url.pathname.replace(/\/+$/,'').replace(/\/(chat\/completions|responses|messages)$/,'');
  const headers:Record<string,string>={'content-type':'application/json'};let body:unknown;
  const omitSampling=providerSamplingOmitted(config);
  const sample={...(omitSampling||config.temperature===undefined?{}:{temperature:config.temperature}),...(omitSampling||config.top_p===undefined?{}:{top_p:config.top_p})};
  const thinkingBody=config.thinking===undefined?{}:{thinking:{type:config.thinking}};
  const geminiThinking=config.thinkingLevel===undefined?{}:{thinkingConfig:{thinkingLevel:config.thinkingLevel}};
  // DeepSeek uses max_tokens even in thinking mode; OpenAI reasoning models use max_completion_tokens.
  const maxTokensField=config.maxTokensField??(config.reasoning===undefined?'max_tokens':'max_completion_tokens');
  // Adjacent messages of the same role are joined with explicit boundaries for providers requiring alternation.
  const turns:ProviderMessage[]=[];
  if(input.mode==='card') for(const m of input.messages) {
   if((m.role!=='user'&&m.role!=='assistant')||typeof m.content!=='string') throw new Error('INVALID_CARD_MESSAGE');
   const prior=turns[turns.length-1]; if(prior?.role===m.role) prior.content+='\n\n---\n\n'+m.content; else turns.push({...m});
  }
  if(input.mode==='card'&&(typeof input.system!=='string'||!input.system||!turns.length||turns[0]?.role!=='user'||turns[turns.length-1]?.role!=='user')) throw new Error('INVALID_CARD_MESSAGE');
  if(config.protocol==='gemini-content'){
   endpoint.pathname=path.replace(/\/v1(beta)?$/,'')+`/v1beta/models/${encodeURIComponent(config.model)}:generateContent`;headers['x-goog-api-key']=key;
   body=input.mode==='legacy'?{contents:[{role:'user',parts:[{text:input.prompt}]}],generationConfig:{maxOutputTokens:input.maxOutputTokens,...geminiThinking,...(sample.temperature===undefined?{}:{temperature:sample.temperature}),...(sample.top_p===undefined?{}:{topP:sample.top_p})}}:{systemInstruction:{parts:[{text:input.system}]},contents:turns.map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]})),generationConfig:{maxOutputTokens:input.maxOutputTokens,...geminiThinking,...(sample.temperature===undefined?{}:{temperature:sample.temperature}),...(sample.top_p===undefined?{}:{topP:sample.top_p})}};
  }else{
   if(!/\/v\d+(beta)?$/.test(path))path+='/v1';
   endpoint.pathname=path+(config.protocol==='openai-chat'?'/chat/completions':config.protocol==='openai-responses'?'/responses':'/messages');
   if(config.protocol==='anthropic-messages'){headers['x-api-key']=key;headers['anthropic-version']='2023-06-01';}
   else headers.authorization=`Bearer ${key}`;
   if(input.mode==='legacy') body=config.protocol==='openai-responses'?{model:config.model,input:input.prompt,...sample,...(config.reasoning===undefined?{}:{reasoning:{effort:config.reasoning}}),max_output_tokens:input.maxOutputTokens,store:false,stream:false}:{model:config.model,messages:[{role:'user',content:input.prompt}],...sample,...thinkingBody,...(config.reasoning===undefined?{}:{reasoning_effort:config.reasoning}),...(config.responseFormat==='json_object'?{response_format:{type:'json_object'}}:{}),[maxTokensField]:input.maxOutputTokens,stream:false};
   else if(config.protocol==='openai-responses') body={model:config.model,input:[{role:'system',content:input.system},...turns],...sample,...(config.reasoning===undefined?{}:{reasoning:{effort:config.reasoning}}),max_output_tokens:input.maxOutputTokens,store:false,stream:false};
   else if(config.protocol==='anthropic-messages') body={model:config.model,system:input.system,messages:turns,...sample,max_tokens:input.maxOutputTokens,stream:false};
   else if(config.model==='gpt-6-luna') {
    body={model:config.model,messages:[{role:'developer',content:input.system},...turns],
     reasoning_effort:config.reasoning??'none',max_completion_tokens:input.maxOutputTokens,store:false,stream:false};
   }
   else body={model:config.model,messages:[{role:'system',content:input.system},...turns],...sample,...thinkingBody,...(config.reasoning===undefined?{}:{reasoning_effort:config.reasoning}),...(config.responseFormat==='json_object'?{response_format:{type:'json_object'}}:{}),[maxTokensField]:input.maxOutputTokens,stream:false};
  }
  try{
   const data=await providerHttp(fetcher,endpoint,headers,body,signal) as any;
   if(!data||data.error)throw new Error('INVALID_PROVIDER_OUTPUT');
   const parts=(rows:unknown)=>Array.isArray(rows)?rows.filter(p=>p&&p.thought!==true&&(p.type===undefined||p.type==='text'||p.type==='output_text')).map(p=>typeof p.text==='string'?p.text:'').join(''):'';
   let output='',tokens:unknown;
   if(config.protocol==='openai-chat'){const c=data.choices?.[0];
    // Do not persist a partial or refused card reply as a completed turn.
    if(input.mode==='card' && config.model==='gpt-6-luna' && (c?.finish_reason!=='stop' || c.message?.refusal || c.message?.tool_calls))throw new Error('INVALID_PROVIDER_OUTPUT');
    output=typeof c?.message?.content==='string'?c.message.content:parts(c?.message?.content);tokens=data.usage?.completion_tokens;}
   else if(config.protocol==='openai-responses'){output=(Array.isArray(data.output)?data.output:[]).filter((p:{type?:string})=>p.type==='message').map((p:{content?:unknown})=>parts(p.content)).join('');tokens=data.usage?.output_tokens;}
   else if(config.protocol==='anthropic-messages'){output=parts(data.content);tokens=data.usage?.output_tokens;}
   else{output=parts(data.candidates?.[0]?.content?.parts);tokens=data.usageMetadata?.candidatesTokenCount;}
   if(!output.trim()||output.length>100_000||(tokens!==undefined&&tokens!==null&&(!Number.isSafeInteger(tokens)||Number(tokens)<0||Number(tokens)>input.maxOutputTokens)))throw new Error('INVALID_PROVIDER_OUTPUT');
   return {text:output,outputTokens:tokens===undefined||tokens===null?null:Number(tokens)};
  }catch{throw new Error(signal.aborted?'PROVIDER_CANCELLED':'PROVIDER_UNAVAILABLE');}
 };
}
