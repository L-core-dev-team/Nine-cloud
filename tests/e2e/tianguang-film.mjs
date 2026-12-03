import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chooseArt, digest, settleFrame } from './tianguang-art-review.mjs';

// Record only the game's Web Audio master, with no microphone or OS loopback access.
export async function installAudioRecorder(context) {
  await context.addInitScript(() => {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(...args) {
    if (args[0] instanceof AudioDestinationNode && !window.stopSceneAudio) {
      const tap = this.context.createMediaStreamDestination();
      connect.call(this,tap);
      const recorder = new MediaRecorder(tap.stream);
      const chunks = [];
      recorder.ondataavailable = event => chunks.push(event.data);
      window.stopSceneAudio = () => new Promise(resolve => {
        recorder.onstop = async () => {
          const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
          resolve(Array.from(bytes));
        };
        recorder.stop();
      });
      window.sceneAudioStartedAt=Date.now();
      recorder.start();
    }
    return Reflect.apply(connect,this,args);
  };
});
}

// A short reference marker before the published cut ties the Playwright
// video clock to the browser clock used by the game's audio master recorder.
function muxReview(dir, markerAfterAudioMs, holdMs) {
  const video=join(dir,'walk-video.webm'), audio=join(dir,'walk-audio.webm');
  const fps=25;
  const pixels=execFileSync('ffmpeg',['-v','error','-i',video,'-an','-vf',
    'fps=25,crop=8:8:1:1,scale=1:1,format=rgb24','-f','rawvideo','pipe:1'],{windowsHide:true});
  let frame=-1;
  for(let i=0;i<pixels.length;i+=3) {
    if(pixels[i]>205 && pixels[i+1]<45 && pixels[i+2]>195) {frame=i/3;break;}
  }
  assert.ok(frame>=0,'A/V synchronization marker missing');
  const trimAfterMarker=(holdMs+220)/1000;
  const videoCut=frame/fps+trimAfterMarker, audioCut=markerAfterAudioMs/1000+trimAfterMarker;
  const output=join(dir,'walk.mp4');
  execFileSync('ffmpeg',['-v','error','-y','-i',video,'-i',audio,'-filter_complex',
    '[0:v]trim=start='+videoCut+',setpts=PTS-STARTPTS[v];[1:a]atrim=start='+audioCut+',asetpts=PTS-STARTPTS[a]',
    '-map','[v]','-map','[a]','-c:v','libx264','-crf','22','-pix_fmt','yuv420p','-preset','veryfast',
    '-c:a','aac','-b:a','128k','-shortest','-movflags','+faststart',output],{windowsHide:true});
  const streams=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries',
    'stream=codec_name,codec_type,width,height,sample_rate,channels,duration','-of','json',output],{encoding:'utf8'})).streams;
  assert.ok(streams.some(s=>s.codec_type==='video') && streams.some(s=>s.codec_type==='audio'));
  return {markerFrameAt25fps:frame,markerAfterAudioMs,videoCut,audioCut,streams};
}

export async function captureFilm(context, origin, out, request, route='observation') {
  await mkdir(out,{recursive:true});
  const film=await context.newPage();
  const scene=film.getByTestId('tianguang-scene');
  const panel=scene.getByRole('button',{name:'镜与声'});
  const takes=[];
  const video=film.video();
  let saveId, markerAfterAudioMs, holdMs;
  try {
    await film.setViewportSize({width:1600,height:900});
    await film.goto(origin+'/new?scene.tianguang=1');
    await film.getByRole('button',{name:'下一步'}).click();
    await film.getByRole('button',{name:'下一步'}).click();
    const created=film.waitForResponse(r=>new URL(r.url()).pathname==='/api/games'&&r.request().method()==='POST');
    await film.getByTestId('create-server-game').click();
    saveId=(await (await created).json()).save.saveId;
    await film.waitForURL('**/game/'+saveId+'*');
    await film.goto(origin+'/game/'+saveId+'?scene.tianguang=1');
    await scene.waitFor();
    await panel.click();
    await scene.getByRole('combobox',{name:'画面'}).selectOption('auto');
    await scene.getByRole('button',{name:'听山水'}).click();
    await scene.locator('[data-sound-status=on]').waitFor();
    await panel.click();
    await chooseArt(film,'fidelity');
    [markerAfterAudioMs,holdMs]=await film.evaluate(async ()=>{
      const marker=document.createElement('div');
      marker.style.cssText='position:fixed;top:0;left:0;width:48px;height:48px;background:#ff00ff;z-index:2147483647;pointer-events:none';
      document.body.append(marker);
      const start=Date.now();
      await new Promise(r=>setTimeout(r,700));
      marker.remove();
      return [start-window.sceneAudioStartedAt,Date.now()-start];
    });
    const game='/api/games/'+saveId;
    async function take(label,ms=1200) {
      await settleFrame(film);
      const view=await request(game+'/view');
      const timestamp=await film.evaluate(()=>Date.now()-window.sceneAudioStartedAt);
      takes.push({label,seconds:(timestamp-markerAfterAudioMs-holdMs-220)/1000,
        place:view.sceneSpec.stand.placeId,minute:view.sceneSpec.stand.gameMinute,revision:view.revision,
        direction:await scene.getAttribute('data-art'),camera:await scene.getAttribute('data-camera'),
        stateSha256:digest(JSON.stringify(view))});
      await film.waitForTimeout(ms);
    }
    async function compare(label,ms) {
      const start=takes.length;
      for(const direction of ['atlas','fidelity','afterlight']) {
        await chooseArt(film,direction);
        await take(label+'-'+direction,ms);
      }
      assert.equal(new Set(takes.slice(start).map(t=>t.stateSha256)).size,1,label);
      await chooseArt(film,'fidelity');
    }
    async function turn(text) {
      const revision=Number(await scene.getAttribute('data-revision'));
      await film.getByTestId('p2-action-input').fill('');
      await film.getByTestId('p2-action-input').pressSequentially(text,{delay:80});
      await film.getByTestId('p2-submit-action').click();
      await film.locator('[data-testid=tianguang-scene][data-revision="'+(revision+1)+'"]').waitFor();
    }
    async function suggestion(kind) {
      const {actions}=await request(game+'/action-suggestions');
      const item=actions.find(action=>action.kind===kind);
      assert.ok(item,'Missing suggestion '+kind);
      let choice=film.getByRole('button',{name:item.label,exact:true});
      if(!await choice.isVisible()){
        await film.getByRole('button',{name:'更多行动',exact:true}).click();
        choice=film.getByRole('dialog').getByRole('button',{name:item.label,exact:true});
      }
      const before=Number(await scene.getAttribute('data-revision'));
      await choice.click();
      await film.getByTestId('p2-submit-action').click();
      await film.locator('[data-testid=tianguang-scene][data-revision="'+(before+1)+'"]').waitFor();
    }
    if(route==='r3'){
      const arrival=await request(game+'/view');
      assert.equal(arrival.r3World,true);
      assert.ok(arrival.sceneSpec.light.weather);
      await take('ferry-air');await film.screenshot({path:join(out,'ferry.png')});
      await turn('对岑九说：这石头怎么办');
      await film.getByRole('button',{name:'渡口落石',exact:true}).click();
      await film.getByText('你问过落石挡道的事。',{exact:true}).waitFor();
      await take('remembered-exchange');
      await scene.getByRole('button',{name:'观',exact:true}).click();
      const practice=scene.getByRole('button',{name:'调息一刻',exact:true});
      const hits=await practice.evaluate(el=>{
        const {left,top,width,height}=el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(left+width/2,top+height/2));
      });
      assert.ok(hits,'Practice control must own its click target');
      await practice.click();
      assert.ok(await film.getByTestId('p2-action-input').evaluate(el=>el===document.activeElement));
      const before=Number(await scene.getAttribute('data-revision'));
      await film.getByTestId('p2-submit-action').click();
      await scene.locator('xpath=self::*[@data-revision="'+(before+1)+'"]').waitFor();
      const practiceView=await request(game+'/view');
      assert.ok(practiceView.gameMinute>arrival.gameMinute);
      const practiced=await request(game+'/story');
      assert.ok(practiced.items.some(row=>row.receipt.resultingRevision===before+1 &&
        row.receipt.decision.events.some(event=>event.type==='cultivate.attempted')));
      // Reopen and refresh in a second tab so the live recording keeps its original audio context.
      const resumed=await context.newPage();
      try {
        await resumed.goto(film.url());
        await resumed.reload();
        await resumed.locator('[data-testid="tianguang-scene"][data-revision="'+practiceView.revision+'"]').waitFor();
        assert.deepEqual(await request(game+'/view'),practiceView);
      } finally {await resumed.close();}
      await film.bringToFront();
      await take('breathing');await film.screenshot({path:join(out,'body.png')});
      await scene.getByRole('button',{name:'游',exact:true}).click();
      await turn('去望气台');await take('lookout');await film.screenshot({path:join(out,'lookout.png')});
      await turn('观察落石堵渡');await turn('细察落石堵渡');
      await turn('去芦花渡');await suggestion('quest');
      async function askPatrol() {
        await scene.getByRole('button',{name:'谈',exact:true}).click();
        const speaker=film.getByRole('combobox',{name:'问谁的旧事'});
        if(await speaker.count()) await speaker.selectOption('npc_ferry_envoy');
        const response=film.waitForResponse(r=>r.url().includes('/npcs/npc_ferry_envoy/memory-recall?'));
        await film.getByRole('button',{name:'渡口落石',exact:true}).click();
        const answer=await (await response).json();
        await film.getByRole('status').getByText(answer.reply,{exact:true}).waitFor();
        return answer;
      }
      let delivered;
      for (let dawn=0;dawn<18;dawn++) {
        await turn('等候查渡人');
        delivered=await askPatrol();
        if(delivered.basis==='reported') break;
        await scene.getByRole('button',{name:'游',exact:true}).click();
      }
      assert.equal(delivered?.basis,'reported','The ferry meeting produced a sourced report');
      assert.equal(delivered.sourceNpcId,'npc_cenjiu');
      await take('ferry-report');
      for(const [destination,tag] of [['去望气台','lookout-register'],['去折桂坪','ridge-register']]) {
        await scene.getByRole('button',{name:'游',exact:true}).click();
        await turn(destination);await turn('等候查渡人');
        const answer=await askPatrol();
        assert.equal(answer.reply,delivered.reply);
        assert.equal(answer.sourceEventId,delivered.sourceEventId);
        assert.ok(await scene.getByRole('img',{name:'分舵查渡人携着渡册'}).isVisible());
        await take(tag);
        await film.screenshot({path:join(out,tag+'.png')});
      }
      await scene.getByRole('button',{name:'游',exact:true}).click();
      const beforeArt=await request(game+'/view');
      await chooseArt(film,'afterlight');await take('ridge-afterlight');
      await chooseArt(film,'fidelity');await take('ridge');
      assert.deepEqual(await request(game+'/view'),beforeArt);
      await film.screenshot({path:join(out,'ridge.png')});
      await scene.getByRole('button',{name:'打开行旅卷宗'}).click();
      const dialog=film.getByRole('dialog');
      const download=film.waitForEvent('download');
      await dialog.getByRole('button',{name:'导出全卷'}).click();
      await (await download).saveAs(join(out,'folio.json'));
      assert.equal(await dialog.locator('article').count(),beforeArt.revision);
      await film.screenshot({path:join(out,'folio.png')});
      const exported=JSON.parse(await readFile(join(out,'folio.json'),'utf8'));
      await dialog.getByText('本机副本',{exact:true}).click();
      const imported=dialog.getByRole('region',{name:'导入的行旅副本'});
      async function rejectCopy(name, copy, message) {
        await dialog.locator('input[type=file]').setInputFiles({
          name: name + '.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(copy))
        });
        await dialog.getByRole('status').filter({hasText: name + '.json'}).filter({hasText: message}).waitFor();
        assert.equal(await imported.count(),0);
        assert.equal(await dialog.getByRole('button',{name:'删除本机副本'}).count(),0);
      }
      await rejectCopy('legacy',{format:'jiuxiao-folio-v1',throughRevision:exported.throughRevision,entries:exported.entries},'旧版文件');
      for (const field of ['ownerId','saveId','branchId','visibility']) {
        await rejectCopy(field,{...exported,[field]:'foreign'},'未能导入');
      }
      const tampered=structuredClone(exported);
      tampered.entries[0].text='未经此局公开记录确认的正文';
      await rejectCopy('altered-text',tampered,'未能导入');
      await dialog.locator('input[type=file]').setInputFiles(join(out,'folio.json'));
      await imported.waitFor();
      assert.deepEqual(await imported.locator('p').allTextContents(),exported.entries.map(e=>e.text??'未留存正文'));
      await dialog.getByRole('button',{name:'删除本机副本'}).click();
      await imported.waitFor({state:'detached'});
      await dialog.getByText('卷宗与个人资料',{exact:true}).click();
      await dialog.getByRole('button',{name:'删除本局存文'}).click();
      await dialog.getByRole('button',{name:'确认删除这些正文'}).click();
      await dialog.getByText('已删除此局截至这一刻的存文。',{exact:true}).waitFor();
      const redacted=await request(game+'/story');
      assert.equal(redacted.erasedThrough,beforeArt.revision);
      assert.equal(redacted.items.length,exported.entries.length);
      assert.ok(redacted.items.every(e=>e.text===null));
      await dialog.getByText('本机副本',{exact:true}).click();
      await rejectCopy('before-erasure',exported,'未能导入');
      assert.deepEqual(await request(game+'/view'),beforeArt);
      await film.keyboard.press('Escape');
    } else if(route==='combat'){
      await take('alternate-save-arrival');
      await turn('对岑九说：这石头怎么办');
      await suggestion('acquire_item');await take('ward-acquired');
      await turn('去渡口作业位');await take('berm');
      await turn('使用避水符在渡口作业位');await take('ward-used');
      await turn('赶走灰羽鸦');await take('combat');
      assert.equal(await scene.getAttribute('data-mode'),'dou');
      await suggestion('quest');await take('combat-reward');
      assert.equal((await request(game+'/view')).quest[0].rewardClaimed,true);
    } else {
    await compare('arrival',1550);
    await turn('对岑九说：这石头怎么办'); await compare('talk',1400);
    await film.screenshot({path:join(out,'cenjiu-shore.png')});
    await scene.getByRole('button',{name:'近看岑九'}).click();
    await scene.locator('[data-artwork=portrait]').waitFor();
    await take('cenjiu-close',1700);
    const prose = await film.getByTestId('p2-narrative').last().boundingBox();
    const settlement = await film.getByRole('group',{name:'本回合结算'}).boundingBox();
    assert.ok(prose && settlement && settlement.y >= prose.y + prose.height - 1, 'Settlement covers the dialogue');
    await film.screenshot({path:join(out,'cenjiu-close.png')});
    await scene.getByRole('button',{name:'回望河岸'}).click();
    await scene.locator('[data-artwork=dialogue]').waitFor();
    await scene.getByRole('button',{name:'镜与声'}).click();
    await scene.getByRole('button',{name:'跟随回合切镜'}).click();
    await scene.getByRole('button',{name:'镜与声'}).click();
    await turn('去望气台'); await take('travel');
    await turn('观察落石堵渡'); await compare('flock-and-fact',1000);
    await scene.locator('[data-anchor-object]').first().click();
    await scene.locator('[data-fact-id]').first().click();
    await film.locator('.tg-quote').first().click(); await take('quote');
    await turn('细察落石堵渡'); await take('receipt',1300);
    await turn('去芦花渡'); await compare('cleared',950);
    await suggestion('quest');
    await take('reward',1000);
    await chooseArt(film,'afterlight');
    await turn('去望气台'); await take('platform');
    await turn('去折桂坪'); await compare('ridge',1100);
    await scene.getByRole('button',{name:'读',exact:true}).click();
    await compare('reading',1300);
    await film.getByRole('region',{name:'剧情记录'}).evaluate(el=>el.scrollBy({top:-300,behavior:'smooth'}));
    await take('read-earlier',1400);
    }
    const beforeRefresh=await request(game+'/view');
    await writeFile(join(out,'walk-audio.webm'),Buffer.from(await film.evaluate(()=>window.stopSceneAudio())));
    await film.reload();await scene.waitFor();assert.equal(await scene.getAttribute('data-place'),beforeRefresh.sceneSpec.stand.placeId);
    assert.equal(digest(JSON.stringify(await request(game+'/view'))),digest(JSON.stringify(beforeRefresh)));
  } catch (error) {
    await film.screenshot({path:join(out,'film-failure.png')}).catch(()=>{});
    console.error('Film stopped after',takes.at(-1)?.label,await film.url(),(await film.locator('body').innerText()).slice(-1400));
    throw error;
  } finally {await film.close();}
  await video.saveAs(join(out,'walk-video.webm'));
  const recording=muxReview(out,markerAfterAudioMs,holdMs);
  await writeFile(join(out,'walk.json'),JSON.stringify({route,refreshVerified:true,viewport:[1600,900],source:'browser game audio master',takes,recording},null,2));
  return saveId;
}
