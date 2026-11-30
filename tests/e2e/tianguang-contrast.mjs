// Measure foreground colors against both ends of the possible scene luminance
// range. Preserve CSS backgrounds, text layout and the real document cascade.
export async function contrastFrames(page,dir) {
  const fs=await import('node:fs/promises');
  const path=await import('node:path');
  const boxes=await page.evaluate(()=>{
    const rows=[];
    const walker=document.createTreeWalker(document.querySelector('.game-frame'),NodeFilter.SHOW_TEXT);
    for(let node=walker.nextNode();node;node=walker.nextNode()) {
      const el=node.parentElement;
      if(!node.textContent?.trim() || !el || el.closest('[hidden], select, svg, textarea, .story-save-feedback, .story-action-instruction'))continue;
      const style=getComputedStyle(el);
      if(style.visibility!=='visible')continue;
      const range=document.createRange();
      range.selectNodeContents(node);
      for(const box of range.getClientRects()){
        const x=box.x+box.width/2,y=box.y+box.height/2;
        if(box.width<1 || box.height<1 || !el.contains(document.elementFromPoint(x,y)))continue;
        let opacity=1;
        for(let p=el;p;p=p.parentElement)opacity*=Number(getComputedStyle(p).opacity);
        rows.push({label:node.textContent.trim().slice(0,24),x,y,color:style.color,opacity,
          minimum:parseFloat(style.fontSize)>=24 || (parseFloat(style.fontSize)>=18.67 && Number(style.fontWeight)>=700)?3:4.5});
      }
    }
    return rows;
  });
  const width=page.viewportSize().width;
  await fs.writeFile(path.join(dir,'contrast-'+width+'.json'),JSON.stringify(boxes,null,2));
  for(const tone of ['black','white']){
    const style=await page.addStyleTag({content:
      '.tg-stage{background:'+tone+'!important}.tg-frame,.tg-vignette,.tg-cut{visibility:hidden!important}.game-frame *{ -webkit-text-fill-color:transparent!important;text-shadow:none!important;}'});
    try {await page.screenshot({path:path.join(dir,'contrast-'+width+'-'+tone+'.png')});}
    finally{await style.evaluate(s=>s.remove());}
  }
}
