import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';

export async function checkExternalConsumers(first,page,origin,read) {
  const load=name=>import(pathToFileURL(resolve(process.env.OMEGA_CONSUMERS_ROOT,'Nine-cloud-'+name,'packages/runtime-r06/index.mjs')).href);
  const visual=await load('Yingjie'),genesis=await load('Genesis-of-Destiny');
  const request={sessionGeneration:1,sequence:1,taskId:randomUUID()};
  const plan=visual.projectOmegaVisual(first,first.scope,request);
  assert.equal(plan.eligible,true);
  assert.equal(visual.acceptsOmegaVisual(plan.token,plan),true);
  assert.equal(visual.acceptsOmegaVisual(plan.token,visual.projectOmegaVisual(first,first.scope,{...request,sessionGeneration:2})),false);
  assert.throws(()=>genesis.projectOmegaExperience(first,{...first.scope,deletionEpoch:first.scope.deletionEpoch+1}));
  const projection=genesis.projectOmegaExperience(first,first.scope);
  const chosen=projection.opportunities.find(row=>row.actionId==='omega.ferry.waive');
  assert.ok(chosen);
  const activation=genesis.prepareActivation(projection,chosen.id,randomUUID());
  assert.equal(activation.request.requestNarrative,false);
  assert.equal(genesis.matchReceipt(activation,null).status,'unknown');
  const result=await page.evaluate(async ({route,request})=>{
    const res=await fetch(route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request)});
    return {status:res.status,body:await res.json()};
  },activation);
  assert.equal(result.status,200);
  // Simulate a lost acknowledgement at the consumer. Reconciliation resubmits the original unmodified action.
  const duplicate=await page.request.post(origin+activation.route,{headers:{Origin:origin},data:activation.request});
  assert.equal(duplicate.status(),200);
  assert.deepEqual((await duplicate.json()).receipt,result.body.receipt);
  const receipt=result.body.receipt;
  assert.equal(genesis.matchReceipt(activation,receipt).decision,'accepted');
  const next=await read();
  assert.equal(next.revision,first.revision+1);
  assert.equal(next.story.items[0].presentation.status,'not_requested');
  assert.equal(next.story.items[0].text,null);
  assert.ok(next.story.items[0].feedback.some(line=>line.includes('好，这绳子照常分。')));
  assert.ok(!next.actions.some(action=>action.id==='omega.ferry.waive'));
  const history=await page.request.get(origin+'/api/games/'+next.scope.saveId+'/experience/history?before='+first.revision+'&epoch='+next.scope.deletionEpoch);
  assert.equal(history.status(),200);
  const historical=await history.json();
  assert.equal(historical.revision,next.revision);
  assert.deepEqual(historical.story.items.map(row=>row.presentation.turnId),[first.story.items[0].presentation.turnId]);
  assert.equal(historical.story.items[0].text,first.story.items[0].text);
  assert.equal(historical.story.nextBefore,null);
  assert.equal(visual.acceptsOmegaVisual(plan.token,visual.projectOmegaVisual(next,next.scope,request)),false);
}
