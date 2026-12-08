import assert from 'node:assert/strict';
import test from 'node:test';
import {usdMeter} from './lv01-meter.mjs';

const tariff={reservedInputPerMillion:.25,outputPerMillion:.5,regionalFactor:1.1,endpoint:'https://api.openai.com/v1/responses'};
function usage(model, rate, details, tokens=2000, time='2026-12-08T08:05:00Z'){
  const evidence={identity:'accepted',inputTokens:tokens,outputTokens:10,
    trace:{endpoint:rate.endpoint,startedAt:time,completedAt:time},raw:{body:JSON.stringify({service_tier:'default',usage:details})}};
  return usdMeter(evidence,{model},rate,false);
}
test('USD usage separates input, cache read and writes by lifetime',()=>{
  const fee=usage('gpt-6-luna',tariff,{input_tokens_details:{cached_tokens:500,cache_write_tokens:500,
    cache_write_tokens_details:{ttl_30m_tokens:300,ttl_12h_tokens:200}}});
  assert.equal(fee.actualUSD,(1000*.1+500*.01+300*.125+200*.25+10*.5)/1e6);
  assert.equal(fee.invoiceUSD,null);
  assert.equal(usage('gpt-6-luna',tariff,{}).actualUSD,null);
  assert.equal(usage('gpt-6-luna',tariff,{},500).actualUSD,(500*.1+10*.5)/1e6);
});
test('DeepSeek reconciles hit/miss counts at the served time; unknown metering retains exposure',()=>{
  const ds={endpoint:'https://api.deepseek.com/chat/completions',reservedInputPerMillion:.3,outputPerMillion:1.2};
  const details={prompt_cache_hit_tokens:200,prompt_cache_miss_tokens:1800};
  const peak=usage('deepseek-flash',ds,details).actualUSD;
  assert.equal(peak,(200*.006+1800*.3+10*1.2)/1e6);
  assert.equal(usage('deepseek-flash',ds,details,2000,'2026-12-08T21:00:00Z').actualUSD,peak/2);
  assert.equal(usage('deepseek-flash',ds,{prompt_cache_hit_tokens:100,prompt_cache_miss_tokens:3}).actualUSD,null);
});
