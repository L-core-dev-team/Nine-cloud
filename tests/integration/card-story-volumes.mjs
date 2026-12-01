import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function verifyStoryVolumes({restartNodeHost,nodeOrigin,page,context,origin,uiId,uiGroupId,ui,uiEmail,dir,http,login,pool,mark,other,setReply}) {
  const label='渡口行记';
  await page.goto(origin+'/cards');
  const filter=page.getByLabel('搜索会话或角色');
  await filter.fill('Browser B');
  const row=page.locator('li').filter({has:page.getByRole('button',{name:'重命名'})}).filter({hasText:'Browser B'});
  page.once('dialog',d=>d.accept(label));
  await row.getByRole('button',{name:'重命名'}).click();
  await row.getByText(label,{exact:true}).waitFor();
  await row.getByRole('button',{name:'归档',exact:true}).click();
  await row.waitFor({state:'hidden'});
  assert.equal((await http('/api/auth/logout','POST',undefined,ui.cookie)).status,200);
  await pool.query("UPDATE auth_challenges SET issued_at=issued_at-interval '2 minutes' WHERE email=$1",[uiEmail]);
  const renewed=await login(uiEmail);
  assert.equal(renewed.owner,ui.owner);
  ui.cookie=renewed.cookie;
  await context.clearCookies();
  await context.addCookies([{name:'jx_session',value:ui.cookie.slice('jx_session='.length),url:origin,httpOnly:true}]);
  await page.reload();
  await page.getByLabel('查看归档').check();
  await filter.fill(label);
  await row.getByText(label,{exact:true}).waitFor();
  await row.getByRole('button',{name:'恢复归档'}).click();
  await row.waitFor({state:'hidden'});
  await page.getByLabel('查看归档').uncheck();
  await row.waitFor();
  await page.setViewportSize({width:1280,height:800});
  await page.getByRole('region',{name:'我的故事'}).screenshot({path:join(dir,'story-library.png')});
  const volumes=(await http('/api/card-import/sessions','GET',undefined,ui.cookie)).body;
  assert.equal(volumes[0].id,uiGroupId);
  const longReply='岸边的药师收起账簿。'.repeat(120);
  const sessionPath='/api/card-import/sessions/'+uiId;
  const status=(await http('/api/card-import/model','GET',undefined,ui.cookie)).body;
  setReply(longReply);
  try {
    const result=await http(sessionPath+'/actions','POST',{idempotencyKey:crypto.randomUUID(),expectedRevision:1,action:'中文长正文',modelBinding:status.binding},ui.cookie);
    assert.equal(result.body.status,'completed');
  } finally {setReply('local protocol reply');}
  assert.equal((await http(sessionPath+'/history','GET',undefined,other.cookie)).status,404);
  assert.equal((await http(sessionPath+'/settings','PUT',{archived:true},other.cookie)).status,404);
  for(const id of [uiGroupId,uiId]) {
    await page.goto(origin+'/cards/session/'+id);
    await page.getByRole('button',{name:'开启续卷'}).waitFor();
    for(const format of ['JSON','Markdown']) {
      const event=page.waitForEvent('download');
      await page.getByRole('button',{name:'导出 '+format}).click();
      const file=await event;
      const content=await readFile(await file.path(),'utf8');
      if(format==='JSON'){
        const story=JSON.parse(content);
        assert.equal(story.version,1);assert.equal(story.sessionId,id);
        assert.equal(story.turns.length,2);
        assert.ok(story.opening);
        if(id===uiId)assert.equal(story.turns[1].replies[0].text,longReply);
        if(id===uiGroupId) assert.deepEqual(story.turns.map(t=>t.replies[0].participantId),story.participants.map(m=>m.id));
      }else assert.ok(content.includes(id===uiGroupId?'forest after refresh':longReply));
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.route('**/sessions/'+uiId+'/continue',async route=>{
    const saved=await route.fetch();
    assert.equal(saved.status(),200);
    await route.abort('connectionreset');
  },{times:1});
  page.once('dialog',d=>d.accept());
  await page.getByRole('button',{name:'开启续卷'}).click();
  await page.getByRole('button',{name:'开启续卷'}).click({trial:true});
  page.once('dialog',d=>d.accept());
  await page.getByRole('button',{name:'开启续卷'}).click();
  await page.getByRole('button',{name:'阅读前卷'}).waitFor();
  const next=page.url();
  await restartNodeHost();
  const restarted=await fetch(nodeOrigin+sessionPath+'/continue',{method:'POST',
    headers:{cookie:ui.cookie,origin:nodeOrigin,'content-type':'application/json'},body:JSON.stringify({expectedRevision:2})});
  assert.equal(restarted.status,200);
  assert.equal((await restarted.json()).id,next.split('/').at(-1));
  await page.reload();
  await page.getByRole('button',{name:'阅读前卷'}).waitFor();
  await page.screenshot({path:join(dir,'story-continuation.png'),fullPage:true});
  await page.getByRole('button',{name:'阅读前卷'}).click();
  await page.getByRole('button',{name:'进入续卷'}).click();
  await page.waitForURL(next);
  await page.goto(origin+'/cards/session/'+uiGroupId);
  await page.getByText('从此处开启新故事',{exact:true}).click();
  await page.getByLabel('分叉回合').selectOption('1');
  await page.getByLabel('分支名称').fill('渡口另一条路');
  await page.route('**/branch',async route=>{const response=await route.fetch();assert.equal(response.status(),200);await route.abort('connectionreset');},{times:1});
  await page.getByRole('button',{name:'建立或核实分支'}).click();
  await page.getByRole('button',{name:'建立或核实分支'}).click({trial:true});
  await restartNodeHost();
  await page.reload();
  await page.getByText('从此处开启新故事',{exact:true}).click();
  await page.getByRole('button',{name:'建立或核实分支'}).click();
  await page.getByRole('button',{name:'查看分支来源 · 第 1 回合'}).waitFor();
  await page.screenshot({path:join(dir,'story-fork.png'),fullPage:true});
  const forkId=page.url().split('/').at(-1);
  const groupPath='/api/card-import/sessions/';
  const inherited=(await http(groupPath+forkId+'/group-history','GET',undefined,ui.cookie)).body;
  const original=(await http(groupPath+uiGroupId+'/group-history','GET',undefined,ui.cookie)).body;
  assert.deepEqual(inherited,original.filter(r=>r.resulting_revision===1));
  await page.goto(origin+'/cards');
  const forkRow=page.locator('li').filter({has:page.getByText('渡口另一条路',{exact:true})});
  await forkRow.getByText('备份与删除').click();
  const download=page.waitForEvent('download');
  await forkRow.getByText('备份整个故事').click();
  const path=await (await download).path();
  await page.setViewportSize({width:1280,height:800});
  await page.getByText('恢复完整故事备份',{exact:true}).click();
  await page.getByLabel('选择故事备份').setInputFiles({name:'渡口.jxstory.json',mimeType:'application/json',buffer:await readFile(path)});
  await page.getByRole('button',{name:'恢复为新故事'}).waitFor();
  await page.screenshot({path:join(dir,'story-restore.png'),fullPage:true});
  await page.getByRole('button',{name:'恢复为新故事'}).click();
  await page.getByLabel('角色卡行动').waitFor();
  const restoredId=page.url().split('/').at(-1);
  assert.notEqual(restoredId,uiGroupId);
  assert.deepEqual((await http(groupPath+restoredId+'/group-history','GET',undefined,ui.cookie)).body,original);
  mark('group branch cutoff, lost acknowledgement and restarted host, full archive browser download, desktop preview and restore');
  await page.goto(next);
  mark('story management, archive, original-key volume continuation and single/group downloads on desktop and mobile layouts');
}
