import type { Camera, View } from './director';
import { clamp, ellipse, fern, fill, H, land, mix, mountains, noise, paperGrain, pigments, reeds, seeded, stroke, taper, W, willow, type Brush, type Pigments, type Point } from './scroll-world-brush';
import { farBankBirds, ferryman, lens, platform, punt, rocks, rope, ruin, visible, type Lens } from './scroll-world-props';

type Place = 'loc_luhuadu' | 'loc_wangqitai' | 'loc_zheguiping';
type Composition = { shore:number; peak:number; pan:number; seed:number };
const compositions:Record<Place,Record<Camera,Composition>> = {
  loc_luhuadu: {
    wide:{shore:365,peak:156,pan:-50,seed:14}, approach:{shore:332,peak:148,pan:75,seed:21},
    interaction:{shore:269,peak:131,pan:360,seed:32}, detail:{shore:20,peak:39,pan:440,seed:30},
  },
  loc_wangqitai: {
    wide:{shore:355,peak:125,pan:-153,seed:53}, approach:{shore:243,peak:174,pan:-4,seed:45},
    interaction:{shore:298,peak:83,pan:300,seed:49}, detail:{shore:70,peak:59,pan:600,seed:51},
  },
  loc_zheguiping: {
    wide:{shore:354,peak:156,pan:139,seed:71}, approach:{shore:329,peak:111,pan:-238,seed:72},
    interaction:{shore:226,peak:86,pan:230,seed:74}, detail:{shore:72,peak:64,pan:35,seed:76},
  },
};

function sky(g:Brush,p:Pigments,shot:Composition,l:Lens,view:View) {
  const {shore}=shot,gradient=g.createLinearGradient(0,0,0,H);
  gradient.addColorStop(0,p.sky); gradient.addColorStop(clamp(shore/H,.12,.92),p.paper);
  gradient.addColorStop(1,mix(p.paper,p.soil,.34));
  g.fillStyle=gradient;g.fillRect(0,0,W,H);
  const sun=view.spec.light.sun;
  if(sun){
    const v=l.direction(sun.altitudeDeg,sun.azimuthDeg);
    const strength=clamp((sun.altitudeDeg+12)/11)*clamp((40-sun.altitudeDeg)/29);
    // Atmospheric aureole extends beyond the edge of the sheet. The solar
    // disc itself is clipped by the mountains and the astronomical horizon.
    if(v&&strength>.01){
      const rad=360;
      const glow=g.createRadialGradient(v[0],v[1],3,v[0],v[1],rad);
      glow.addColorStop(0,p.glow);glow.addColorStop(.4,p.glow+'b0');glow.addColorStop(1,p.glow+'00');
      g.globalAlpha=strength*.72;g.fillStyle=glow;g.fillRect(0,0,W,H);g.globalAlpha=1;
      if(sun.altitudeDeg>-.83)ellipse(g,v[0],v[1],5.6,5.6,p.glow);
    }
  }
  const r=seeded(shot.seed+70);
  // Broken, nearly dry brush deposits across the high sky.
  for(let i=0;i<155;i++){
    const x=r()*W,y=r()*shore,dx=8+r()**3*98;
    if(noise(x/160+y/50,21)<.04)continue;
    g.globalAlpha=.035+r()*.065;
    taper(g,[x,y],[x+dx*.48,y-r()*2],[x+dx,y-2+r()*3],.4+r()*1.9,p.light);
  }
  g.globalAlpha=1;
}

const peaks:Point[]=[
  [-1200,.9],[-1060,.8],[-900,.38],[-780,.85],[-620,.62],[-540,.35],[-365,.83],[-298,.60],[-220,.5],[-140,.2],[-72,.36],
  [-20,.56],[12,.58],[54,.66],[83,.58],[119,.95],[133,.86],[153,.87],[196,.66],[224,.77],[248,.62],
  [280,.48],[303,.55],[324,.37],[350,.31],[398,.36],[438,.26],[475,.29],[517,.16],[554,.13],[591,.17],[627,.13],
  [677,.25],[711,.26],[740,.39],[763,.36],[795,.57],[818,.53],[847,.74],[868,.77],[888,.88],[922,.67],
  [950,.72],[987,.54],[1022,.60],[1070,.42],[1116,.53],[1143,.73],[1175,.81],[1204,.72],[1238,.84],[1315,.56],
  [1375,.47],[1452,.63],[1540,.33],[1650,.76],[1780,.59],[1960,.4],[2250,.71],
];
function valley(g:Brush,p:Pigments,c:Composition) {
  const {shore,peak,pan}=c;
  const ranges=[
    {dx:-180,dy:-41,s:.88,a:.96,color:mix(p.far,p.paper,.46),depth:.37},
    {dx:185,dy:-16,s:1.21,a:1.20,color:mix(p.blue,p.paper,.57),depth:.60},
    {dx:8,dy:0,s:.97,a:1.06,color:mix(p.green,p.paper,.29),depth:.92},
  ];
  for(const [index,z] of ranges.entries()) {
    const nodes:Point[]=peaks.map(([x,y])=>[x*z.s+z.dx+pan,shore+z.dy-y*peak*z.a]);
    mountains(g,p,nodes,shore+z.dy+4,z.color,132+index*92,z.depth);
  }
  // A low but broken far bank separates mountain haze from reflected ink.
  const r=seeded(641);
  for(let k=0;k<69;k++){
    const x=r()*W,y=shore-4+noise(x/100,19)*5;
    if(noise(x/90,51)<-.11)continue;
    const size=2+r()*5;
    for(let j=0;j<9;j++)ellipse(g,x+(r()-.5)*size*3,y-r()*size*.5,r()*1.3+.35,r()*1.65+.5,mix(p.far,p.green,.25+r()*.27));
  }
}
function water(g:Brush,p:Pigments,shot:Composition) {
  const y=shot.shore, grad=g.createLinearGradient(0,y,140,H);
  grad.addColorStop(0,mix(p.paper,p.far,.21));grad.addColorStop(.46,mix(p.paper,p.far,.13));
  grad.addColorStop(1,mix(p.far,p.soil,.44));
  g.fillStyle=grad;g.fillRect(0,y,W,H-y);
  // Reflect the painted ridge in short, slightly misregistered horizontal
  // bands. The source crop is always above the waterline on the same canvas.
  const scale=g.canvas.width/W,r=seeded(129);
  for(let dy=0;dy<Math.min(y*.39,H-y-1);){
    const h=1+r()*3,src=Math.max(0,y-dy/.39-h/.39);
    g.globalAlpha=.25*(1-dy/(y*.39))**1.3;
    g.drawImage(g.canvas,0,src*scale,g.canvas.width,h/.39*scale,(r()-.5)*5,y+dy,W,h+.15);
    dy+=h;
  }
  g.globalAlpha=1;
  const muted=mix(p.far,p.soil,.49),sunken=mix(p.green,p.paper,.36);
  for(let i=0;i<1160;i++){
    const x=r()*W,yy=y+r()*(H-y),t=(yy-y)/(H-y);
    const length=(1+r()**3*(4+t*43))*(.6+r());
    g.globalAlpha=.12+r()*.40;
    taper(g,[x,yy],[x+length*.35,yy-.25-r()*.7*t],[x+length,yy+.14],.42+t*r()*.69,i%4===0?p.light:i%3?muted:sunken);
  }
  g.globalAlpha=1;
}
function reedBank(g:Brush,p:Pigments,cam:Camera) {
  if(cam==='detail')return;
  const wide=cam==='wide',near=cam==='interaction';
  const nodes:Point[]=wide?[[-12,819],[165,761],[392,668],[549,584],[657,531],[778,466],[894,419],[1022,370],[1220,342]]
    :near?[[-15,800],[720,790],[891,667],[1001,536],[940,406],[962,355],[875,295],[830,269],[870,244],[1050,214],[1220,160]]
    :[[-15,805],[298,704],[511,661],[657,590],[823,541],[916,405],[1012,370],[1107,304],[1210,271]];
  // The near shot looks along the opposite bank. A monotonically increasing
  // x contour keeps the shore a single continuous edge.
  const contour:Point[]=near?[[-10,870],[625,850],[755,717],[893,604],[963,498],[965,409],[932,352],[869,293],[826,270],[905,249],[1017,229],[1208,191]]:nodes;
  if(near){
    // The inlet doubles back in x: paint this bank as a polygon rather than a
    // heightfield. The stipple and shrubs follow its actual silhouette.
    fill(g,[...contour,[1220,710],[-10,710]],mix(p.soil,p.green,.37));
    stroke(g,contour.slice(2),mix(p.soil,p.ink,.25),1.4);
    const r=seeded(529);
    for(let i=0;i<400;i++){const x=1080+r()*200,y=246+r()*440,dx=1+r()*13;
      taper(g,[x,y],[x+dx*.25,y-1.4],[x+dx,y],.8,mix(p.soil,p.green,r()*.66));}
    for(let i=0;i<21;i++){
      const x=860+i*18,yy=260-(x-860)*.17;
      reeds(g,p,x,yy,17+i*.55,21,5,560+i,mix(p.reed,p.green,.4));
    }
    willow(g,p,1188,247,153,834,mix(p.green,p.moss,.25));
    willow(g,p,1108,246,90,832,mix(p.green,p.moss,.36));
  } else {
    land(g,p,nodes,mix(p.soil,p.moss,.34),36);
    const r=seeded(461);
    for(let i=0;i<(wide?48:35);i++){
      const x=wide?560+r()*650:827+r()*430;
      const y=wide?590-(x-540)*.4:524-(x-825)*.59;
      reeds(g,p,x,y+16+r()*24,10+r()*23,18+r()*24,3+Math.floor(r()*4),690+i,mix(p.reed,p.moss,.34));
    }
    if(!wide){
      willow(g,p,1206,298,124,983,mix(p.green,p.moss,.20));
      willow(g,p,1127,307,75,995,mix(p.green,p.moss,.29));
    }
  }
}
function bankForeground(g:Brush,p:Pigments,camera:Camera) {
  if(camera==='wide'){
    reeds(g,p,78,721,166,187,27,995,mix(p.reed,p.green,.30));
    reeds(g,p,1153,644,80,122,20,872);
    reeds(g,p,298,710,81,108,18,738,mix(p.reed,p.ink,.25));
  }else if(camera==='approach'){
    reeds(g,p,35,740,286,203,31,297,mix(p.reed,p.ink,.27));
    reeds(g,p,159,710,127,147,19,917);
    reeds(g,p,1167,719,151,142,22,398,mix(p.reed,p.ink,.36));
  }else if(camera==='interaction'){
    reeds(g,p,1193,720,93,86,12,917,mix(p.reed,p.ink,.22));
  }
}

function track(g:Brush,p:Pigments,camera:Camera) {
  const macro=camera==='detail', mid=camera==='interaction';
  const r=seeded(728);
  const y=macro?2:mid?239:camera==='wide'?357:305;
  const edge:Point[]=[[-15,y+95],[162,y+41],[352,y+41],[591,y+9],[815,y+17],[979,y-21],[1220,y-40]];
  land(g,p,edge,mix(p.moss,p.soil,.46),234);
  if(!macro){
    for(let i=0;i<(mid?9:16);i++){
      const x=(mid?240:118)+i*(mid?109:70)+(r()-.5)*47;
      const group=mid||x<570||x>770;
      if(!group)continue;
      const yy=y+46-x*.049+r()*23,h=(mid?137:camera==='wide'?67:99)*(.48+r()*.90);
      willow(g,p,x,yy,h,190+i,mix(p.green,p.far,.19+r()*.30));
    }
    if(camera==='approach')ruin(g,p,481,378,.82);
    if(mid)ruin(g,p,12,312,1.66);
  }
  const near=macro?340:mid?225:120;
  for(let i=0;i<(macro?30:45);i++){
    const x=r()*W,yy=y+(H-y)*r();
    fern(g,p,x,yy,(macro?76:mid?57:28)*(.38+(yy-y)/(H-y)),511+i,mix(p.moss,p.green,r()*.7));
  }
  // Paving changes from a tapering run of ochre slabs to fragments cut by
  // the lower frame. Above the abandoned track, its wall is lost in plants.
  if(!macro){
    const steps=camera==='wide'?16:12;
    for(let i=0;i<steps;i++){
      const t=(i+.25)/steps,s=t*t;
      const x=(camera==='wide'?746:514)+(camera==='wide'?-410:318)*s+Math.sin(t*4)*29;
      const yy=y+71+s*(H-y+11),sw=5+s*near,sh=1.3+s*(mid?22:12);
      fill(g,[[x-sw,yy],[x-sw*.34,yy-sh],[x+sw*.92,yy-sh*.79],[x+sw,yy+sh*.53],[x-sw*.77,yy+sh*.8]],mix(p.soil,p.ink,.10+r()*.17));
      stroke(g,[[x-sw,yy],[x-sw*.34,yy-sh],[x+sw*.92,yy-sh*.79]],mix(p.soil,p.light,.52),.8);
    }
  }
  if(macro||mid){
    const x=macro?534:643, yy=macro?321:436, len=macro?990:355,thick=macro?75:21;
    const a:Point=[x-len*.56,yy+len*.11],b:Point=[x+len*.46,yy-len*.14];
    fill(g,[[a[0],a[1]-thick*.4],[x-len*.15,yy-thick*.9],[x+len*.12,yy-thick*.82],[b[0],b[1]-thick*.45],
      [b[0]+6,b[1]+thick*.35],[x+len*.12,yy+thick*.31],[x-len*.19,yy+thick*.40],[a[0],a[1]+thick*.39]],mix(p.wood,p.dark,.46));
    for(let i=0;i<Math.min(540,len/2);i++){
      const t=r(),sx=a[0]+t*(b[0]-a[0]),sy=a[1]+t*(b[1]-a[1])+(r()-.5)*thick*.73;
      const dx=(.006+r()**2*.13)*len;
      stroke(g,[[sx,sy],[sx+dx*.24,sy-dx*.04],[sx+dx*.56,sy-dx*.12],[sx+dx,sy-dx*.22]],mix(p.wood,i%4?p.ink:p.soil,.52),.56+r()*1.1);
    }
    for(let i=0;i<(macro?24:11);i++){
      const x=r()*W,yy=macro?H*.46+r()*H*.55:460+r()*250;
      fern(g,p,x,yy,(macro?119:58)*(.25+r()),881+i,mix(p.green,p.moss,r()*.6));
    }
  } else {
    for(let i=0;i<16;i++){
      const x=r()>.46?r()*290:864+r()*370;
      fern(g,p,x,590+r()*125,23+r()*44,445+i,mix(p.green,p.moss,r()*.7));
    }
  }
}
function terrace(g:Brush,p:Pigments,camera:Camera) {
  if(camera==='wide'||camera==='interaction'){
    const y=camera==='wide'?369:332;
    land(g,p,[[-10,y+89],[167,y+59],[306,y+57],[516,y+41],[683,y+28],[818,y+37],[970,y+13],[1210,y-2]],mix(p.soil,p.moss,.43),178);
    for(let i=0;i<17;i++)fern(g,p,i*80,495+Math.sin(i)*30,13+i%4*3,354+i,mix(p.moss,p.green,.51));
    platform(g,p,camera);
  } else if(camera==='approach'){
    land(g,p,[[-10,426],[150,386],[337,367],[575,337],[817,328],[1060,290],[1210,255]],mix(p.soil,p.moss,.42),446);
    reeds(g,p,1064,382,94,275,46,131,mix(p.reed,p.green,.23));
    reeds(g,p,156,437,42,227,35,265,mix(p.reed,p.green,.35));
    for(let i=0;i<13;i++)fern(g,p,i*110,579+Math.sin(i)*44,41+i%3*9,315+i,p.moss);
  } else {
    land(g,p,[[-10,166],[240,129],[460,143],[776,90],[1040,79],[1210,48]],mix(p.soil,p.moss,.34),938);
    reeds(g,p,219,174,68,360,45,919);
    reeds(g,p,1019,115,82,450,81,517,mix(p.reed,p.green,.35));
  }
}

export interface ScrollWorldProps {view:View; camera:Camera; points:Record<string,Point>; flockVisible:boolean}
export function paintScroll(g:Brush,props:ScrollWorldProps) {
  const {view,points,flockVisible}=props;
  const worksite=view.spec.stand.placeId==='loc_luhuadu' && view.spec.stand.sublocationId==='subloc_ferry_berm';
  const cutaway=worksite && (props.camera==='interaction'||props.camera==='detail');
  const place=cutaway?'loc_wangqitai':view.spec.stand.placeId as Place;
  const camera=cutaway?'detail':props.camera;
  const c=compositions[place]?.[camera],l=lens(place,camera); if(!c||!l)return;
  const p=pigments(view.spec.light.sun);
  sky(g,p,c,l,view);valley(g,p,c);water(g,p,c);
  const stone=points.obstacle_rockslide;
  const showStone=stone&&!view.spec.clearance&&visible(view,'obstacle_rockslide');
  const showFlock=flockVisible&&!view.spec.clearance;
  if(place==='loc_luhuadu'){
    reedBank(g,p,camera);
    const hasBoat=visible(view,'obj_ferry'),hasGear=!!points.obj_ferry_gear&&visible(view,'obj_ferry_gear');
    if(hasBoat&&(points.obj_ferry||camera==='detail'&&hasGear))punt(g,p,l,hasGear,camera);
    else if(hasGear)rope(g,p,l,camera);
    if(showStone)rocks(g,p,place,camera,stone,showFlock);
    if(showFlock)farBankBirds(g,p,camera);
    if(view.npcs.some(n=>n.id==='npc_cenjiu'))ferryman(g,p,l);
    bankForeground(g,p,camera);
  } else if(place==='loc_wangqitai'){
    terrace(g,p,camera);
    if(showStone)rocks(g,p,place,camera,stone,showFlock);
  } else track(g,p,camera);
  paperGrain(g);
}
