// USD public tariff calculation. Invoice reconciliation is a separate fact.
const count = n => Number.isSafeInteger(n) && n >= 0;
function peak(date) {
  const d=new Date(date), day=d.getUTCDay(), h=d.getUTCHours();
  if (!Number.isFinite(d.getTime())) return null;
  if (day===0 || day===6 || !((h>=1 && h<4)||(h>=6 && h<10))) return false;
  // This run's checked calendar window contains no Chinese statutory holiday.
  return d.toISOString().startsWith('2026-12-') ? true : null;
}

export function usdMeter(e, cell, tariff, simulated) {
  const {inputTokens:i,outputTokens:o}=e;
  const unknown={actualUSD:null,localReservedUSD:null,basis:'UNKNOWN',invoiceUSD:null};
  if (!count(i) || !count(o) || e.identity!=='accepted' || e.protocolError || i>8192 || o>2048) return unknown;
  const maximum=(i*tariff.reservedInputPerMillion+o*tariff.outputPerMillion)*(tariff.regionalFactor??1)/1e6;
  if (simulated) return {actualUSD:0,localReservedUSD:maximum,basis:'SIMULATED_ZERO',invoiceUSD:null};
  let body;
  try {body=JSON.parse(e.raw.body);} catch {return unknown;}
  const usage=body.usage??{};
  if(usage.currency==='USD' && Number.isFinite(usage.cost) && usage.cost>=0)
    return {actualUSD:usage.cost,localReservedUSD:maximum,basis:'PROVIDER_REPORTED_USD',invoiceUSD:null};
  let cost;
  if(cell.model==='gpt-6-luna'){
    if(body.service_tier!=='default' || e.trace.endpoint!==tariff.endpoint) return unknown;
    const details=usage.input_tokens_details??{};
    const reads=details.cached_tokens ?? (i<1024?0:null);
    const writes=details.cache_write_tokens ?? (i<1024?0:null);
    const long=details.cache_write_tokens_details?.ttl_12h_tokens ?? (writes===0?0:null);
    const short=details.cache_write_tokens_details?.ttl_30m_tokens ?? (writes===0?0:null);
    if(![reads,writes,long,short].every(count) || long+short!==writes || reads+writes>i) return unknown;
    cost=((i-reads-writes)*0.10+reads*0.01+short*0.125+long*0.25+o*0.50)/1e6;
  }else{
    const hits=usage.prompt_cache_hit_tokens,misses=usage.prompt_cache_miss_tokens;
    const first=peak(e.trace.startedAt),last=peak(e.trace.completedAt);
    if(!count(hits)||!count(misses)||hits+misses!==i||first===null||first!==last || e.trace.endpoint!==tariff.endpoint) return unknown;
    cost=(hits*.006+misses*.30+o*1.20)*(first?1:.5)/1e6;
  }
  return {actualUSD:cost,localReservedUSD:maximum,basis:'USAGE_AT_PUBLISHED_USD_TARIFF',invoiceUSD:null};
}
