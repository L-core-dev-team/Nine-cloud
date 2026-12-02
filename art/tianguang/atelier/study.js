const $ = id => document.getElementById(id);
const sections = {
  arrive:['船底擦过沙洲，','芦花没到膝。','渡口那边本该有船。','岸上一行新脚印，','进去就没了。'],
  word:['渡口那边本该有船。'],bank:['渡口那边本该有船。','岸上一行新脚印，','进去就没了。'],
  stones:['石从上游下来，堆在渡槽口，最大的那块有门板高。','灰羽鸦在石上落着，几十只，一动不动。'],
  lookout:['台上没有人。木头朽了，踩上去还有声。','渡口一览无余。石从上游下来，堆在渡槽口，最大的那块有门板高。','灰羽鸦在石上落着，几十只，一动不动。'],
  voice:['船没坏。水浅了。'],light:['船底擦过沙洲，芦花没到膝。']
};
const names={scroll:'青绿山河手卷',light:'深蓝天光',words:'字境',field:'神识所及',dawn:'望气台',talk:'岑九'};
const requested = new URL(location.href).searchParams.get('study');
const study = Object.hasOwn(names,requested) ? requested : 'scroll';
document.body.dataset.study=study;
document.title='九霄 · '+names[study];
function exhibitPlate(mode){return '/tianguang/fidelity/'+(study==='talk'?'cenjiu-dawn.webp':study+'-study-'+mode+'.webp');}
$('portrait').srcset=exhibitPlate('phone');$('painting').src=exhibitPlate('desktop');
$('painting').alt=({scroll:'青绿山脊与两岸芦花之间，一舟正在渡河。',light:'一线夕光横过深蓝的河，舟在地平线下。',words:'山崖由山字叠成，水字铺成河道，舟、人、石和鸦指示景物。',field:'艺术化感知示意。金色环心与红色扰动之间，蓝色流线向东。',dawn:'从旧台两柱之间望见亮河与远岸。',talk:'岑九执篙立在岸边，望向晨雾中的渡槽。'})[study];
document.querySelector('h1').textContent=study==='field'||study==='dawn'||study==='talk'?names[study]:'芦花渡';
$('clock').textContent=study==='dawn'?'序章　第一日\n卯初二刻　05:30':study==='talk'?'芦花渡　卯初一刻':study==='field'?'芦花渡 · 序章 第一日 · 酉初':study==='light'?'序章　第一日\n—\n酉初　日落':'序章 · 第一日 · 酉初';
$('vitals').textContent=study==='words'||study==='talk'?'':study==='dawn'?'体力 92 / 100\n灵力 100 / 100\n炼体　修为 0 / 10000':'体 92　 灵 100';
$('receipt').textContent=study==='dawn'?'过一刻　05:15 → 05:30\n体力　95 → 92\n得　落石线索':'';
function show(key){$('passage').dataset.echo=sections[key][0].replace(/[。，]$/,'');$('passage').replaceChildren(...sections[key].map(line=>{const p=document.createElement('p');p.textContent=line;return p;}));}
show(({scroll:'arrive',light:'light',words:'word',field:'light',dawn:'lookout',talk:'voice'})[study]);
function mark(parent,text,key,x,y){
 const btn=document.createElement('button');btn.type='button';btn.textContent=text;
 if(x!=null){btn.style.left=x+'%';btn.style.top=y+'%';}
 btn.onclick=()=>{show(key);$('notice').textContent='';};parent.append(btn);
}
if(study==='field'){for(const [t,k,x,y] of [['河 · 向东','arrive',4,61],['岑九','voice',54,48],['灰羽鸦 · 几十只','stones',76,47],['落石 · 渡槽','stones',76,75]])mark($('marks'),t,k,x,y);}
if(study==='dawn'){for(const [t,k,x,y] of [['芦花渡','bank',59,45],['灰羽鸦','stones',66,42],['渡船','arrive',63,51]])mark($('marks'),t,k,x,y);}
if(study==='light'){mark($('marks'),'灰羽鸦在石上落着','stones',95,8);}
if(study==='scroll'||study==='dawn'){for(const [t,k] of (study==='scroll'?[['去渡口','bank'],['看那堆落石','stones'],['问岑九','voice']]:[['细察落石','stones'],['下到芦花渡','bank'],['远望渡口','lookout']]))mark($('suggest'),t,k);}
if(study==='words'){const ink=document.createElement('div');ink.id='flight';ink.setAttribute('aria-hidden','true');$('mount').append(ink);const draw=s=>{ink.replaceChildren(...Array.from(s).slice(0,16).map((ch,i,a)=>{const e=document.createElement('i'),t=i/Math.max(1,a.length-1);e.textContent=ch;e.style.left=(19+64*(1-t))+'%';e.style.top=(72+19*t-8*Math.sin(t*Math.PI))+'%';return e;}));};draw('去渡口看看那堆石头');$('line').addEventListener('input',e=>draw(e.target.value));}
document.querySelector('form').onsubmit=e=>{e.preventDefault();const s=$('line').value.trim();if(!s)return;
 const rule=[[/岑九|说|问/,'voice'],[/鸦|石/,'stones'],[/台|远望/,'lookout'],[/渡|船|岸/,'bank']].find(([re])=>re.test(s));
 if(rule){show(rule[1]);$('notice').textContent='已选读相关原文';}else{$('notice').textContent='未找到这段原文，可试「渡口」「落石」或「岑九」。';}};
if(study==='scroll'){
 const entries={'行囊':'行囊随存档记录。进入真实行旅后，可从「囊」查看持有物。','人物':'岑九。船没坏。水浅了。','舆图':'芦花渡　望气台　折桂坪','卷宗':sections.arrive.join('')};
 const dialog=$('leaf');
 for(const [title,body] of Object.entries(entries)){
   const button=document.createElement('button');button.type='button';button.textContent=title;
   button.onclick=()=>{dialog.querySelector('h2').textContent=title;dialog.querySelector('p').textContent=body;dialog.showModal();};
   $('leaves').append(button);
 }
 dialog.querySelector('button').onclick=()=>dialog.close();$('submit').textContent='落印';
}
if(study==='words')$('line').value='石头';
document.addEventListener('keydown',e=>{if(e.key==='Escape' && $('guide').open){$('guide').open=false;$('guide').querySelector('summary').focus();}});
