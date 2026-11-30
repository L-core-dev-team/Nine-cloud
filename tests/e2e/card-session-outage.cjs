const { after, before, test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

let server, browser, base;
before(async () => {
  const { createServer } = await import('../../apps/web/node_modules/vite/dist/node/index.js');
  server = await createServer({configFile:'apps/web/vite.config.ts', server:{host:'127.0.0.1', port:0}});
  await server.listen();
  base = 'http://127.0.0.1:' + server.httpServer.address().port;
  browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_BROWSER_EXECUTABLE});
});
after(async () => { await browser?.close(); await server?.close(); });

async function session(t, fault) {
  const page = await browser.newPage({viewport:{width:360,height:640}});
  t.after(() => page.close());
  page.setDefaultTimeout(4500);
  const actions = [], queries = [];
  let failIdentity = false, failStatus = fault === 'status';
  const saved = {id:'test-session',card_id:'test-card',revision:1,greeting:'一盏灯'};
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== base) return route.abort();
    const send = (json,status=200) => route.fulfill({status,json});
    if(url.pathname==='/api/auth/session'){
      if(failIdentity){failIdentity=false;return send({},503);}
      return send({account:{id:'owner-a'}});
    }
    if(!url.pathname.startsWith('/api/card-import/')) return route.continue();
    const path = url.pathname.slice('/api/card-import'.length);
    if(path==='/sessions') return send([saved]);
    if(path==='/library/page') return send({items:[],nextCursor:null});
    if(path==='/model') return fault==='model' ? send({},503) : send({mode:'synthetic',available:true});
    if(path==='/sessions/'+saved.id) return send(saved);
    if(fault==='multi' && path.endsWith('/group')) return send([{id:'a',display_name:'舟娘'},{id:'b',display_name:'药师'}]);
    if(path.endsWith('/group-strategy')) return send({strategy:'manual'});
    if(path.endsWith('/group-actions')){
      const data=route.request().postDataJSON(); actions.push(data);
      return send({key:data.idempotencyKey,status:'completed'});
    }
    if(path.endsWith('/group')) return send({error:'NOT_GROUP_SESSION'},409);
    if(path.endsWith('/history')) return send([{key:'original',action:'推窗',narrative:'窗外有雪',resulting_revision:1}]);
    if(path.endsWith('/actions')){
      const key = route.request().postDataJSON().idempotencyKey;
      actions.push(key);
      if (fault === 'session-limit') return send({error:'SESSION_LIMIT'},413);
      failIdentity = fault==='identity';
      return send({status:'completed',key});
    }
    if(path.includes('/requests/')){
      const key=path.split('/').pop(); queries.push(key);
      if(failStatus){failStatus=false; return send({},503);}
      return send({status:'completed',key});
    }
    return send([]);
  });
  await page.goto(base+'/apps/web/card-ui-fixture.html',{timeout:30000,waitUntil:'domcontentloaded'});
  const storageKey = 'jx-card-pending:'+base+':/api:owner-a:'+saved.id;
  if(fault==='status') await page.evaluate(key=>sessionStorage.setItem(key,JSON.stringify({key:'saved-key',action:'敲门',revision:1})),storageKey);
  await page.getByRole('button',{name:'继续',exact:true}).click();
  return {page,actions,queries,storageKey};
}

test('model status outage leaves saved history readable with generation disabled', async t=>{
  const {page,actions}=await session(t,'model');
  await page.getByText('窗外有雪',{exact:true}).waitFor();
  assert.equal(await page.getByRole('button',{name:'提交行动'}).isDisabled(),true);
  assert.equal(actions.length,0);
});
test('failed identity check after a submitted action retains the original key', async t=>{
  const {page,actions,queries,storageKey}=await session(t,'identity');
  await page.getByLabel('角色卡行动').fill('听雪');
  await page.getByRole('button',{name:'提交行动'}).click();
  await page.getByRole('button',{name:'查询原请求'}).click();
  await page.getByText('行动已完成，历史已更新。').waitFor();
  assert.equal(actions.length,1);
  assert.deepEqual(queries,actions);
  assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),storageKey),null);
});
test('a failed restore lookup can be retried by original key after reopening',async t=>{
  const {page,actions,queries}=await session(t,'status');
  await page.getByRole('button',{name:'查询原请求'}).click();
  await page.getByText('行动已完成，历史已更新。').waitFor();
  assert.deepEqual(queries,['saved-key','saved-key']);
  assert.equal(actions.length,0);
});


test('normal multi keeps the selected participants for the next turn', async t=>{
  const {page,actions}=await session(t,'multi');
  const mode=page.getByLabel('本次发言方式');
  await mode.selectOption('multi');
  await page.getByRole('checkbox',{name:'舟娘'}).check();
  await page.getByRole('checkbox',{name:'药师'}).check();
  await page.getByLabel('角色卡行动').fill('你们听见了吗');
  await page.getByRole('button',{name:'提交行动'}).click();
  await page.getByText('行动已完成，历史已更新。').waitFor();
  assert.equal(await mode.inputValue(),'multi');
  assert.equal(await page.getByRole('checkbox',{name:'舟娘'}).isChecked(),true);
  assert.deepEqual(actions[0].participantIds,['a','b']);
  assert.equal(actions.length,1);
});

test('a full session reports the limit without retaining an unrecorded request', async t=>{
  const {page,actions,queries,storageKey}=await session(t,'session-limit');
  await page.getByLabel('角色卡行动').fill('观雪');
  await page.getByRole('button',{name:'提交行动'}).click();
  await page.getByText('此会话已达上限，历史仍可阅读。请新建会话继续游玩。').waitFor();
  assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),storageKey),null);
  assert.equal(actions.length,1);
  assert.equal(queries.length,0);
  assert.equal(await page.getByText('窗外有雪',{exact:true}).isVisible(),true);
});
