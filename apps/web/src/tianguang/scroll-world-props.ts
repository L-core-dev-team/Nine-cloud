import type { Camera, View } from './director';
import { ellipse, fill, H, mix, seeded, stroke, taper, W, type Brush, type Pigments, type Point } from './scroll-world-brush';

type Vec = [number, number, number];
type ShotFile = { fromMeters: Vec; lookAtMeters: Vec; lensMm: number; sensorWidthMm: number };
const files = import.meta.glob<ShotFile>('../../../../art/tianguang/runtime/{loc_luhuadu,loc_wangqitai,loc_zheguiping}/*.camera.json', { eager: true, import: 'default' });
const shots = new Map(Object.entries(files).map(([path,shot])=>[path.split('/').slice(-2).join('/'),shot]));

export function lens(place: string, camera: Camera) {
  const shot = shots.get(place+'/'+camera+'.camera.json');
  if (!shot) return null;
  const [x,y,z]=shot.fromMeters, [ax,ay,az]=shot.lookAtMeters;
  const dx=ax-x,dy=ay-y,dz=az-z, horizontal=Math.hypot(dx,dy);
  const length=Math.hypot(horizontal,dz), east=dx/horizontal,north=dy/horizontal;
  const flat=horizontal/length, up=dz/length, focal=W*shot.lensMm/shot.sensorWidthMm;
  function axes(vx:number,vy:number,vz:number):Vec {
    const along=vx*east+vy*north;
    return [vx*north-vy*east, vz*flat-along*up, along*flat+vz*up];
  }
  function screen([a,b,c]:Vec):Point { return [W*.5+focal*a/c,H*.5-focal*b/c]; }
  return {
    local([vx,vy,vz]:Vec) {return axes(vx-x,vy-y,vz-z);},
    project(v:Vec) { const a=axes(v[0]-x,v[1]-y,v[2]-z); return a[2]>.09?screen(a):null; },
    direction(alt:number,azimuth:number) {
      const a=alt*Math.PI/180,b=azimuth*Math.PI/180;
      const v=axes(Math.sin(b)*Math.cos(a),Math.cos(b)*Math.cos(a),Math.sin(a));
      return v[2]>.1?screen(v):null;
    },
    eye:shot.fromMeters, screen,
  };
}
export type Lens = NonNullable<ReturnType<typeof lens>>;

function poly3(g:Brush,l:Lens,points:Vec[],color:string) {
  const pts=points.map(l.local), clipped:Vec[]=[];
  for(let i=0;i<pts.length;i++){
    const a=pts[i]!,b=pts[(i+1)%pts.length]!;
    if(a[2]>=.12)clipped.push(a);
    if((a[2]>=.12)!==(b[2]>=.12)){
      const t=(.12-a[2])/(b[2]-a[2]);clipped.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,.12]);
    }
  }
  fill(g,clipped.map(l.screen),color);
}
function line3(g:Brush,l:Lens,list:Vec[],color:string,width:number) {
  const run:Point[]=[];
  for(const v of list){
    const q=l.project(v);
    if(q)run.push(q);else {stroke(g,run,color,width);run.length=0;}
  }
  stroke(g,run,color,width);
}

function timber(g:Brush,p:Pigments,a:Point,b:Point,width:number,seed:number,tone=p.wood) {
  const r=seeded(seed),dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
  const nx=-dy/len*width/2,ny=dx/len*width/2;
  const at=(t:number,s:number):Point=>[a[0]+dx*t+nx*s,a[1]+dy*t+ny*s];
  fill(g,[at(0,-.91),at(.54,-1.04),at(1,-.86),at(1,.74),at(.6,.94),at(0,1)],tone);
  fill(g,[at(0,.28),at(.36,.51),at(1,.18),at(1,.78),at(.6,.99),at(0,1)],mix(tone,p.ink,.5));
  for(let i=0;i<Math.min(80,5+len/5);i++){
    const t=r()*.96,s=r()*1.78-.9,t2=Math.min(1,t+.03+r()**2*.45);
    stroke(g,[at(t,s),at((t+t2)/2,s+(r()-.5)*.12),at(t2,s)],mix(tone,i%3?p.dark:p.light,i%3?.52:.47),Math.max(.4,r()*width*.055));
  }
}

export function platform(g:Brush,p:Pigments,camera:Camera) {
  const wide=camera==='wide';
  if(!wide&&camera!=='interaction')return;
  const frontA:Point=wide?[55,735]:[-225,715],frontB:Point=wide?[1000,496]:[1110,718];
  const backA:Point=wide?[-101,568]:[280,346],backB:Point=wide?[812,410]:[1210,355];
  const row=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  const r=seeded(718);
  for(let i=0;i<26;i++){
    if(i===3||i===20)continue;
    const a=row(backA,frontA,i/26), b=row(backB,frontB,i/26), aj=row(backA,frontA,(i+.95)/26), bj=row(backB,frontB,(i+.95)/26);
    const color=mix(p.wood,p.soil,.22+r()*.48);
    fill(g,[a,b,bj,aj],color);
    for(let j=0;j<13;j++){
      const k=r(),t=r()*.88;
      const s=row(row(a,aj,k),row(b,bj,k),t),e=row(row(a,aj,k),row(b,bj,k),Math.min(1,t+.02+r()**3*.5));
      stroke(g,[s,e],mix(color,j%3?p.ink:p.light,.26),.55+r()*.65);
    }
    stroke(g,[aj,bj],mix(color,p.ink,.52),1.1);
  }
  if(wide) {
    timber(g,p,[126,557],[130,67],19,764);
    timber(g,p,[827,428],[831,168],12,727);
    timber(g,p,[1013,556],[1025,119],17,1128);
    timber(g,p,[233,675],[242,90],25,192);
    timber(g,p,[-26,20],[1045,128],29,113);
    timber(g,p,[84,52],[855,171],15,375);
    for(const x of [13,66,131,202,252,483,532,715,829,890])timber(g,p,[x,38+x*.095],[x+100,10+x*.15],9,Math.round(x));
    timber(g,p,[-15,451],[373,394],10,512);
    timber(g,p,[242,481],[1020,352],10,525);
  } else {
    timber(g,p,[612,438],[618,-70],28,649);
    timber(g,p,[1235,278],[790,309],13,217);
    timber(g,p,[-42,355],[424,289],24,385);
  }
}

export function ruin(g:Brush,p:Pigments,x:number,y:number,s:number) {
  g.save();g.translate(x,y);g.scale(s,s);
  timber(g,p,[-67,2],[-65,-109],10,140);
  timber(g,p,[66,4],[67,-104],13,305);
  timber(g,p,[-65,-67],[-33,-97],8,611);
  timber(g,p,[65,-69],[41,-93],7,431);
  timber(g,p,[-92,-109],[86,-102],16,772);
  g.restore();
}

export function punt(g:Brush,p:Pigments,l:Lens,showGear:boolean,camera:Camera) {
  const r=seeded(728);
  const width=(t:number)=>Math.pow(Math.max(.001,1-t*t),.73)*1.02;
  const side=(t:number,j:number,sign:number):Vec=>[-.6+t*4.35,3.3+sign*width(t)*(.42+.59*j),.047+.50*j+.38*Math.abs(t)**3];
  const panel=(j:number,sign:number):Vec[]=>Array.from({length:57},(_,i)=>side(i/28-1,j,sign));
  // Waterline reflection remains broken at the far gunwale.
  if(camera!=='detail'){
    const rh=panel(.7,-1).map(([x,y,z]):Vec=>[x,y,-z*.65]);
    g.save();g.globalAlpha=.13;
    poly3(g,l,[...panel(.03,-1),...rh.reverse()],mix(p.green,p.soil,.43));g.restore();
    for(let i=0;i<100;i++){
      const t=r()*1.9-.95, row=side(t,r()*.72,-1);
      const q=l.project([row[0],row[1],-row[2]*(.40+r()*.45)]);
      if(q){const wave=1+r()*6;stroke(g,[[q[0]-wave,q[1]],[q[0]+wave,q[1]-.2]],mix(p.paper,p.far,.33+r()*.2),.9);}
    }
  }
  const plankColor=mix(p.wood,p.dark,.21);
  const worldBand=(a:Vec,b:Vec,t:number):Vec=>a.map((n,k)=>n+(b[k]!-n)*t) as Vec;
  for(const sign of [1,-1]) {
    if(sign===-1) {
      for(let i=0;i<33;i++){
        const a=-.99+i*.06,b=a+.058;
        const v=(t:number,k:number):Vec=>[-.6+t*4.35,3.3+width(t)*k*.88,.24+.32*Math.abs(t)**3];
        const color=mix(p.wood,p.soil,.19+r()*.33);
        poly3(g,l,[v(a,-1),v(a,1),v(b,1),v(b,-1)],color);
        for(let k=0;k<8;k++){ const t=a+r()*.058,u=r()*.9-.92;
          line3(g,l,[v(t,u),v(t+.0006,u+r()*.75)],mix(color,p.ink,.31+r()*.37),.46+r()*.92); }
      }
      for(const t of [-.57,.12,.57]){
        const a=side(t,.93,-1),b=side(t,.93,1), da=side(t+.055,.93,-1),db=side(t+.055,.93,1);
        poly3(g,l,[a,b,db,da],mix(p.wood,p.light,.26));
        line3(g,l,[da,db],p.dark,1.2);
        for(let j=0;j<5;j++)line3(g,l,[worldBand(a,da,j/7),worldBand(b,db,j/7)],mix(p.wood,p.ink,.18),.55);
      }
      if(showGear) rope(g,p,l,camera);
    }
    for(let j=0;j<5;j++){
      const a=panel(j/5,sign),b=panel((j+1)/5,sign);
      poly3(g,l,[...a,...b.slice().reverse()],mix(plankColor,sign>0?p.dark:p.light,.08+r()*.21));
      line3(g,l,b,mix(plankColor,p.ink,.68),camera==='wide'?.65:1.15);
      for(let k=0;k<35;k++){
        const aT=-1+r()*1.94,q=(j+r())/5;
        line3(g,l,[side(aT,q,sign),side(Math.min(1,aT+.018+r()*.21),q+.006,sign)],mix(plankColor,k%3?p.light:p.ink,.27),.65);
      }
    }
    line3(g,l,panel(1,sign),mix(p.wood,p.light,.45),camera==='detail'?4:1.35);
  }
}

export function rope(g:Brush,p:Pigments,l:Lens,camera:Camera) {
  const points:Vec[]=[];
  for(let i=0;i<=520;i++){
    const a=i/520*Math.PI*8,r=.255+.123*i/520;
    points.push([1.75+r*Math.cos(a),3.27+r*.66*Math.sin(a),.345+i/520*.07]);
  }
  const width=camera==='detail'?12:camera==='interaction'?3:camera==='approach'?1.8:.65;
  line3(g,l,points,mix(p.wood,p.dark,.73),width);
  line3(g,l,points,mix(p.reed,p.light,.34),width*.61);
  if(camera==='detail'){
    for(let i=1;i<points.length;i+=3){
      const a=l.project(points[i-1]!),b=l.project(points[i]!);
      if(a&&b)stroke(g,[[a[0]-2,a[1]+2],[b[0]+1,b[1]-2]],mix(p.reed,p.ink,.44),1);
    }
  }
}

export function ferryman(g:Brush,p:Pigments,l:Lens) {
  const foot=l.project([2.38,3.29,.43]),crown=l.project([2.38,3.29,2.14]);
  if(!foot||!crown)return;
  const h=foot[1]-crown[1];if(h<1)return;
  const poleA=l.project([3.23,3.03,.04]),poleB=l.project([1.54,3.17,2.51]);
  if(poleA&&poleB)timber(g,p,poleA,poleB,h*.013,724,mix(p.wood,p.ink,.35));
  const r=seeded(838);
  g.save();g.translate(foot[0],foot[1]);g.scale(h/100,h/100);
  const indigo=mix(p.blue,p.dark,.62),skin=mix(p.wood,p.soil,.31);
  fill(g,[[-9,-46],[9,-48],[8,-4],[3,-1],[0,-34],[-3,-2],[-10,-3]],indigo);
  ellipse(g,-8,-2,5,2,p.dark);ellipse(g,5,0,4.5,1.8,p.dark);
  fill(g,[[-9,-82],[4,-84],[8,-74],[5,-68],[1,-65],[-6,-67],[-8,-72],[-10,-72]],skin);
  stroke(g,[[-7,-76],[-3,-76]],p.ink,1.1);stroke(g,[[-7,-71],[-4,-71]],p.ink,.7);
  for(const [top,bottom] of [[-68,-33],[-74,-47],[-78,-59]] as const){
    fill(g,[[-5,top],[6,top+1],[13,top+7],[19,bottom-2],[12,bottom],[2,bottom-1],[-5,bottom+1],[-16,bottom+1],[-12,top+6]],mix(p.wood,p.ink,.43));
    for(let i=0;i<85;i++){
      const t=r(),a=-9+t*19,b=-16+t*35+r()*2;
      stroke(g,[[a,top+3+r()*6],[(a+b)*.51,top+(bottom-top)*.51],[b,bottom+r()*2]],
        mix(p.wood,i%3===0?p.ink:p.light,.21+r()*.5),.28+r()*.44);
    }
  }
  fill(g,[[-19,-82],[-5,-94],[1,-98],[5,-96],[21,-84],[14,-82],[-4,-83]],mix(p.reed,p.light,.30));
  stroke(g,[[-19,-82],[-2,-84],[21,-84]],p.dark,1.05);
  for(let i=0;i<18;i++)stroke(g,[[1,-97],[-18+i*2.1,-83]],mix(p.wood,p.ink,.14),.31);
  taper(g,[-8,-64],[-13,-60],[-16,-56],3,indigo);ellipse(g,-16,-56,2,2,skin);
  g.restore();
}

interface Perch { x:number; y:number; size:number }
const scree: Record<string, readonly Perch[]> = {
  'loc_luhuadu/wide':[{x:.741,y:.580,size:10},{x:.718,y:.598,size:6},{x:.710,y:.568,size:4},{x:.758,y:.600,size:5}],
  'loc_wangqitai/approach':[{x:.50,y:.50,size:40},{x:.443,y:.522,size:31},{x:.541,y:.534,size:18},{x:.403,y:.540,size:15},{x:.555,y:.499,size:16}],
  'loc_wangqitai/detail':[{x:.30,y:.40,size:125},{x:.518,y:.405,size:189},{x:.75,y:.317,size:139},{x:.09,y:.55,size:149},{x:.89,y:.46,size:179},{x:.41,y:.599,size:150},{x:.60,y:.63,size:135}],
};
export function rocks(g:Brush,p:Pigments,place:string,camera:Camera,point:Point,flock:boolean) {
  const r=seeded(725),set=scree[place+'/'+camera]??[{x:point[0],y:point[1],size:2}];
  for(const item of set){
    const x=item.x*W,y=item.y*H,s=item.size;
    const pts:Point[]=[[-.9,.2],[-.71,-.33],[-.32,-.63],[.20,-.73],[.72,-.54],[.96,-.06],[.73,.35],[.07,.47],[-.58,.42]].map(([a,b])=>[x+a!*s,y+b!*s]);
    const base=mix(p.blue,p.soil,.55);
    fill(g,pts,base);
    fill(g,[pts[0]!,pts[1]!,pts[3]!,[x-.22*s,y-.22*s],pts[7]!,pts[8]!],mix(base,p.light,.31));
    fill(g,[pts[3]!,pts[4]!,pts[5]!,pts[6]!,pts[7]!,[x+.11*s,y+.02*s]],mix(base,p.ink,.39));
    g.save();fill(g,pts,'#00000000');g.clip();
    for(let j=0;j<Math.min(460,s*4);j++){
      const sx=x+(r()*2-1)*s,sy=y+(r()-.62)*s,l=(.02+r()**2*.23)*s;
      stroke(g,[[sx,sy],[sx+l*.27,sy+l*.28],[sx+l*.19,sy+l*.39],[sx+l*.83,sy+l]],
        mix(base,j%3===0?p.light:p.ink,.22+r()*.5),.45+r()*s*.009);
    }
    g.restore();
    if(flock && s>2)bird(g,p,x-s*.12,y-s*.66,s*(camera==='detail'?.61:.42),r()>.5?1:-1);
  }
}
function bird(g:Brush,p:Pigments,x:number,y:number,s:number,flip:number) {
  g.save();g.translate(x,y);g.scale(s*flip,s);
  stroke(g,[[-.03,-.2],[-.02,0],[.08,-.01]],p.ink,.023);
  stroke(g,[[.08,-.20],[.1,-.01],[.18,0]],p.ink,.024);
  ellipse(g,-.04,-.31,.26,.14,mix(p.ink,p.paper,.22),-.22);
  fill(g,[[.09,-.37],[-.18,-.41],[-.58,-.18],[-.39,-.19],[-.55,-.12],[-.13,-.18]],p.ink);
  ellipse(g,.145,-.44,.13,.13,p.dark);
  fill(g,[[.20,-.47],[.42,-.44],[.23,-.412]],p.dark);
  if(s>15)ellipse(g,.18,-.473,.014,.014,p.paper);
  g.restore();
}
export function farBankBirds(g:Brush,p:Pigments,camera:Camera) {
  // Only these two non-empty alpha plates show birds beyond the cropped centre
  // of the rock pile. The projection table deliberately omits that centre.
  const pts= camera==='approach'?[[.766,.59,16],[.851,.412,16],[.969,.591,17]]:
    camera==='interaction'?[[.86,.374,58],[.883,.565,38],[.937,.342,22]]:[];
  for(const [x,y,s] of pts) bird(g,p,x!*W,y!*H,s!,1);
}
export function visible(view:View,id:string) {return view.spec.visibleObjects.some(item=>item.id===id);}
