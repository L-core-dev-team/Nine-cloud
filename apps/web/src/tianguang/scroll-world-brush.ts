import type { View } from './director';

export type Point = [number, number];
export type Brush = CanvasRenderingContext2D;
export type Random = () => number;
export const W = 1200, H = 675;
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export function seeded(seed: number): Random {
  let s = seed >>> 0;
  return () => { s = (Math.imul(1664525, s) + 1013904223) >>> 0; return s / 4294967296; };
}

export function mix(a: string, b: string, weight: number) {
  const x = Number.parseInt(a.slice(1), 16), y = Number.parseInt(b.slice(1), 16);
  let result = 0;
  for (const shift of [16, 8, 0]) {
    const left = (x >>> shift) & 255, right = (y >>> shift) & 255;
    result |= Math.round(left + (right - left) * clamp(weight)) << shift;
  }
  return '#' + result.toString(16).padStart(6, '0');
}

export function pigments(sun: View['spec']['light']['sun']) {
  const alt = sun?.altitudeDeg ?? -18, az = sun?.azimuthDeg ?? 0;
  const night = clamp((-alt + 1) / 15), low = clamp(1 - Math.abs(alt) / 28);
  const west = clamp((-Math.sin(az * Math.PI / 180) + 1) / 2);
  const shade = (day: string, dawn: string, dusk: string, dark: string) =>
    mix(mix(day, mix(dawn, dusk, west), low), dark, night);
  return {
    sky: shade('#d6dcd5', '#e1cfaf', '#c48974', '#414c62'),
    paper: shade('#f3eedb', '#f4dfb4', '#eecc9b', '#809098'),
    glow: shade('#fff9e6', '#ffe7b7', '#ffe1a1', '#7a8999'),
    far: shade('#9db5ab', '#9aaea7', '#aaa0a0', '#606f83'),
    green: shade('#496d60', '#4f7265', '#665f60', '#3e5461'),
    blue: shade('#466e73', '#5b7877', '#6c6e78', '#384757'),
    moss: shade('#7b875c', '#89906b', '#88805a', '#536263'),
    soil: shade('#b7a77e', '#b8a076', '#a58467', '#62706f'),
    wood: shade('#786844', '#8b704d', '#6f5649', '#48545a'),
    reed: shade('#9d8f5e', '#ac9764', '#aa8a60', '#677878'),
    ink: shade('#273a37', '#293d3a', '#3b3437', '#202b36'),
    dark: shade('#182c2b', '#293431', '#312c2c', '#1d2631'),
    light: shade('#e6dfbf', '#ead8aa', '#e9c998', '#83928f'),
    west, night,
  };
}
export type Pigments = ReturnType<typeof pigments>;

export function stroke(g: Brush, pts: readonly Point[], color: string, width = 1) {
  if (pts.length < 2) return;
  g.beginPath(); g.moveTo(...pts[0]!);
  for (let i = 1; i < pts.length; i++) g.lineTo(...pts[i]!);
  g.strokeStyle = color; g.lineWidth = width; g.stroke();
}

export function fill(g: Brush, pts: readonly Point[], color: string | CanvasGradient) {
  if (pts.length < 3) return;
  g.beginPath(); g.moveTo(...pts[0]!);
  for (let i = 1; i < pts.length; i++) g.lineTo(...pts[i]!);
  g.closePath(); g.fillStyle = color; g.fill();
}

export function taper(g: Brush, a: Point, control: Point, tip: Point, width: number, color: string) {
  const dx = tip[0] - a[0], dy = tip[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const nx = -dy * width / len, ny = dx * width / len;
  g.beginPath(); g.moveTo(...a);
  g.quadraticCurveTo(control[0] + nx, control[1] + ny, ...tip);
  g.quadraticCurveTo(control[0] - nx, control[1] - ny, ...a);
  g.fillStyle = color; g.fill();
}

export function ellipse(g: Brush, x: number, y: number, rx: number, ry: number, color: string, tilt = 0) {
  g.beginPath(); g.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2); g.fillStyle = color; g.fill();
}

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 341.7) * 43758.5453;
  return s - Math.floor(s);
}

export function noise(x: number, seed: number) {
  const index = Math.floor(x), f = x - index, q = f * f * (3 - 2 * f);
  return hash(index + seed) * (1 - q) + hash(index + 1 + seed) * q - .5;
}

// Fibres and pulp occupy the paper surface across the washes. The same small
// tile is reused across all shots and never regenerated during idle frames.
let pulp: HTMLCanvasElement | undefined;
export function paperGrain(g: Brush) {
  if (!pulp) {
    pulp = document.createElement('canvas'); pulp.width = 311; pulp.height = 257;
    const p = pulp.getContext('2d')!;
    const pixels = p.createImageData(pulp.width, pulp.height), rand = seeded(31912);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const light = rand() > .55, strength = rand() * rand();
      pixels.data[i] = light ? 255 : 48; pixels.data[i + 1] = light ? 248 : 53;
      pixels.data[i + 2] = light ? 221 : 43; pixels.data[i + 3] = 3 + strength * 41;
    }
    p.putImageData(pixels, 0, 0);
    for (let i = 0; i < 440; i++) {
      const x = rand() * pulp.width, y = rand() * pulp.height;
      stroke(p, [[x,y],[x + 1 + rand() * 4,y + rand() * 2 - 1]], i % 3 ? '#654e3023' : '#fff4d838', .45);
    }
  }
  const pattern = g.createPattern(pulp, 'repeat');
  if (pattern) { g.fillStyle = pattern; g.fillRect(0, 0, W, H); }
}

export function lineAt(nodes: readonly Point[], x: number) {
  let i = 1;
  while (i < nodes.length - 1 && nodes[i]![0] < x) i++;
  const a = nodes[i-1]!, b = nodes[i]!;
  return a[1] + (b[1] - a[1]) * clamp((x - a[0]) / (b[0] - a[0]));
}

/** Discontinuous ink at the crest, wet wash below it and dry strokes following
 * the change of slope. The opaque lower wash makes successive ridges recede. */
export function mountains(g: Brush, p: Pigments, nodes: readonly Point[], foot: number, pigment: string, seed: number, depth: number) {
  const r = seeded(seed), yAt = (x: number) => lineAt(nodes, x) +
    (noise(x/40,seed)*13 + noise(x/11,seed+3)*5 + noise(x/3,seed+8)*2.2) * depth;
  const crest: Point[] = [];
  for (let x=-10; x<=1210; x+=4) crest.push([x,yAt(x)]);
  const minY = Math.min(...nodes.map(n => n[1]));
  const wash = g.createLinearGradient(0,minY,0,Math.max(foot,minY+4));
  wash.addColorStop(0,mix(pigment,p.ink,.09*depth)); wash.addColorStop(.46,pigment);
  wash.addColorStop(.89,mix(pigment,p.paper,.40)); wash.addColorStop(1,mix(pigment,p.paper,.80));
  fill(g,[...crest,[1210,foot],[-10,foot]],wash);
  g.save(); g.clip();
  const relief = mix(pigment,p.ink,.62), light = mix(pigment,p.light,.57);
  for (let i=0;i<280;i++) {
    const x=r()*1280-40, top=yAt(x), d=Math.max(0,foot-top);
    const y=top+r()*d*.33, reach=(.10+r()*.67)*d;
    const side=Math.sign(yAt(x+9)-yAt(x-9))||1, dx=side*reach*(.13+r()*.55);
    g.globalAlpha=(.055+r()*.13)*depth;
    fill(g,[[x,y],[x+dx*.26,y+reach*.24],[x+dx*.18,y+reach*.37],
      [x+dx*.71,y+reach*.74],[x+dx,y+reach],[x+dx*.57-4-r()*13,y+reach*.7],[x-2-r()*8,y+reach*.22]],
      side*(p.west>.5?-1:1)>0?light:relief);
  }
  for(let i=0;i<1750*depth;i++) {
    const x=r()*1230-15, at=yAt(x), y=at+(foot-at)*r()**1.5;
    const side=Math.sign(yAt(x+8)-yAt(x-8))||1, dy=1+r()**3*24*depth;
    const dx=side*dy*(.21+r()*.76), k=r();
    g.globalAlpha=(.11+r()*.32)*(1-.68*clamp((y-at)/(foot-at||1)));
    stroke(g,[[x,y],[x+dx*.22,y+dy*.28],[x+dx*.62+r()*2-1,y+dy*.57],[x+dx,y+dy]], k>.66?light:relief, .38+r()*.85);
  }
  g.restore();
  for(let i=0;i<180*depth;i++) {
    const x=r()*1200, y=yAt(x);
    if(noise(x/45,seed+12)<-.07) continue;
    const radius=(.55+r()*1.8)*depth;
    ellipse(g,x,y+.3,radius,radius*(.65+r()*.55),mix(pigment,p.ink,.24));
  }
}

export function land(g: Brush, p: Pigments, nodes: readonly Point[], tint: string, seed: number, density=1) {
  const r=seeded(seed);
  const edge=(x:number)=>lineAt(nodes,x)+noise(x/20,seed)*4+noise(x/4,seed)*1.8;
  const top:Point[]=[];
  for(let x=-5;x<=1206;x+=5) top.push([x,edge(x)]);
  const grad=g.createLinearGradient(0,Math.min(...nodes.map(n=>n[1])),80,H+60);
  grad.addColorStop(0,tint);grad.addColorStop(.85,mix(tint,p.ink,.29));
  fill(g,[...top,[1210,H+300],[-10,H+300]],grad);
  g.save();g.clip();
  const dark=mix(tint,p.ink,.62), pale=mix(tint,p.light,.43);
  for(let i=0;i<1700*density;i++) {
    const x=r()*W,y=r()*H;
    if(y<edge(x))continue;
    const len=1+r()**3*18;
    g.globalAlpha=.25+r()*.52;
    taper(g,[x,y],[x+len*.53,y-.8-r()*1.7],[x+len,y+r()*.5],.35+r()**2*1.1,
      noise(x/14+y/30,seed)>.12?pale:dark);
  }
  g.restore();
  for(let i=0;i<190*density;i++){
    const x=r()*W,y=edge(x),dx=1+r()**2*13;
    stroke(g,[[x,y],[x+dx,yAtEnd(x+dx)]],dark,.45+r()*.6);
  }
  function yAtEnd(x:number){return edge(x)+r();}
}

export function reeds(g: Brush,p:Pigments,x:number,y:number,height:number,spread:number,count:number,seed:number,tint=p.reed) {
  const r=seeded(seed);
  for(let i=0;i<count;i++) {
    const bx=x+(r()-.5)*spread,by=y+(r()-.5)*height*.19,h=height*(.27+r()*.8);
    const lean=(r()-.64)*h*.79,tx=bx+lean,ty=by-h;
    const tone=mix(tint,r()>.43?p.ink:p.light,r()*.56);
    const bend:Point=[bx+lean*.73-3,by-h*.52];
    g.beginPath();g.moveTo(bx,by);g.quadraticCurveTo(...bend,tx,ty);g.strokeStyle=tone;g.lineWidth=Math.max(.45,h*.009);g.stroke();
    for(let j=0;j<3;j++) {
      const t=.23+j*.19,s=j%2===0?-1:1;
      const sx=bx+lean*t,sy=by-h*t,dx=s*h*(.07+r()*.23);
      taper(g,[sx,sy],[sx+dx*.56,sy-h*.19],[sx+dx,sy-h*.24+r()*h*.10],Math.max(.4,h*.016),tone);
    }
    if(i%3===1 || h<12)continue;
    const length=h*(.13+r()*.105),dx=(lean/h-.42)*length,tipY=ty-length*.58;
    const awn=mix(tint,p.light,.55+r()*.39);
    stroke(g,[[tx,ty],[tx+dx,tipY]],awn,Math.max(.5,h*.006));
    for(let k=0;k<17;k++) {
      const t=k/17,side=k%2?1:-1,sw=Math.sin(t*Math.PI)*length*.15;
      const sx=tx+dx*t,sy=ty+(tipY-ty)*t;
      taper(g,[sx,sy],[sx+dx*.19+side*sw,sy-2-sw*.4],[sx+dx*.32+side*sw*1.3,sy-length*.24],Math.max(.3,h*.0038),awn);
    }
  }
}

export function willow(g:Brush,p:Pigments,x:number,y:number,h:number,seed:number,tint:string) {
  const r=seeded(seed), limb=mix(tint,p.ink,.65);
  const root:Point=[x,y],fork:Point=[x+h*.023,y-h*.40];
  taper(g,[x-h*.046,y],[x+h*.04,y-h*.24],[x+h*.02,y-h*.64],h*.049,limb);
  for(let j=0;j<13;j++) {
    const side=(j%2===0?-1:1),reach=(.10+r()*.34)*side;
    const tip:Point=[x+h*reach,y-h*(.59+r()*.33)];
    const start=j%4===0?root:fork;
    taper(g,start,[x+.5*h*reach,y-h*(.37+r()*.22)],tip,h*(.009+r()*.012),limb);
    const mass=(.07+r()*.075)*h;
    for(let k=0;k<90;k++) {
      const angle=r()*Math.PI*2,rr=Math.sqrt(r()),fx=tip[0]+Math.cos(angle)*rr*mass*1.16;
      const fy=tip[1]+Math.sin(angle)*rr*mass*.72;
      const len=(.035+r()*.15)*h, shade=mix(tint,k%4===1?p.light:p.ink,k%4===1?.17+r()*.22:r()*.59);
      taper(g,[fx,fy],[fx+len*.12,fy+len*.35],[fx+len*(.17+r()*.32),fy+len],h*(.001+r()*.006),shade);
    }
  }
}

export function fern(g:Brush,p:Pigments,x:number,y:number,size:number,seed:number,tint:string) {
  const r=seeded(seed);
  for(let i=0;i<9;i++){
    const angle=(-1.48+i*.36)+(r()-.5)*.33,h=size*(.45+r()*.68),dx=Math.sin(angle)*h,dy=-Math.cos(angle)*h;
    const tone=mix(tint,i%3===0?p.light:p.ink,.09+r()*.36);
    taper(g,[x,y],[x+dx*.42,y+dy*.85-h*.13],[x+dx,y+dy],Math.max(.5,size*.012),tone);
    for(let j=1;j<=9;j++){
      const t=j/10,xx=x+dx*t,yy=y+dy*t-h*.12*Math.sin(t*Math.PI);
      const sw=h*(1-t*.80)*(.067+r()*.034);
      for(const sign of [-1,1]) taper(g,[xx,yy],[xx+dx*.02+sign*sw*.72,yy+dy*.035],
        [xx+dx*.10+sign*sw,yy+dy*.10+sign*dx/h*sw*.4],h*.019,tone);
    }
  }
}
