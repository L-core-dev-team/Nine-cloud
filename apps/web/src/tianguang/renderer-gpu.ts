import {
  ClampToEdgeWrapping, Mesh, MeshBasicNodeMaterial, OrthographicCamera, PlaneGeometry, Scene,
  SRGBColorSpace, Texture, TextureLoader, Vector2, Vector3, WebGPURenderer,
} from 'three/webgpu';
import { clamp, dot, float, max, mix, texture, uniform, uv, vec3 } from 'three/tsl';
import { PROLOGUE_PLACES, sunAtGameMinute } from '@jiuxiao/world';
import { platePath } from './renderer';
import type { RendererOptions, TianguangFrame, TianguangRenderer } from './renderer';

const minutes = [300, 350, 570, 840, 1010, 1055, 1170] as const;
const cameras = new Set(['wide', 'approach', 'interaction', 'detail']);
type PlaceId = keyof typeof PROLOGUE_PLACES;

function sunVector(sun: NonNullable<TianguangFrame['sun']>) {
  const alt = sun.altitudeDeg * Math.PI / 180;
  const az = sun.azimuthDeg * Math.PI / 180;
  return new Vector3(Math.cos(alt) * Math.sin(az), Math.cos(alt) * Math.cos(az), Math.sin(alt));
}

function weights(minute: number) {
  const t = minute % 1440;
  const next = minutes.findIndex(value => value > t);
  const hi = next < 0 ? 0 : next;
  const lo = (hi + minutes.length - 1) % minutes.length;
  const span = (minutes[hi]! - minutes[lo]! + 1440) % 1440;
  const phase = ((t - minutes[lo]! + 1440) % 1440) / span;
  // The direct solar disc disappears near the beginning of the evening interval.
  // In linear light its loss precedes the slower fade of indirect skylight.
  const blend = minutes[lo] === 1010 ? 1 - (1 - phase) ** 1.9 : phase;
  return minutes.map((_, i) => i === lo ? 1 - blend : i === hi ? blend : 0);
}

async function loadPlate(prefix: string, painted: boolean) {
  const loader = new TextureLoader();
  // The color plates passed through the same AgX view in Blender. RGB data maps bypass sRGB.
  const files = ['.webp', '.normal.png', '.albedo.webp', '.depth.png', '.mask.png',
    ...minutes.map(t => '.light-' + String(t).padStart(4, '0') + '.webp')];
  if (painted) files.push('.paint.webp');
  const settled = await Promise.allSettled(files.map(suffix => loader.loadAsync(prefix + suffix)));
  const textures = settled.flatMap(result => result.status === 'fulfilled' ? [result.value] : []);
  if (textures.length !== files.length) {
    textures.forEach(map => map.dispose());
    throw Error('Incomplete Tianguang plate');
  }
  for (const [i, map] of textures.entries()) {
    if (i === 0 || i === 2 || i >= 5) map.colorSpace = SRGBColorSpace;
    map.wrapS = map.wrapT = ClampToEdgeWrapping;
    map.generateMipmaps = false;
    map.minFilter = map.magFilter;
  }
  return textures;
}

function shading(maps: Texture[], placeId: PlaceId) {
  const crop = uniform(new Vector2(1, 1));
  const coords = uv().sub(0.5).mul(crop).add(0.5);
  const rgb = (index: number) => texture(maps[index]!, coords).rgb;
  const normal = rgb(1).mul(2).sub(1).normalize();
  const albedo = rgb(2);
  const depth = rgb(3).r;
  const mask = rgb(4).r;
  const sun = uniform(new Vector3(0, 0, 1));
  const gains = minutes.map(() => uniform(0));
  const basis = minutes.map(t => sunVector(sunAtGameMinute(t, PROLOGUE_PLACES[placeId])));
  const basisLight = (i: number) => rgb(i + 5).mul(gains[i]!);
  const objectLight = minutes.slice(1).reduce((sum,_,index)=>sum.add(basisLight(index+1)),basisLight(0));
  // The solar disc fades faster than the luminous sky. Preserve sky radiance
  // on the dome, distant slopes and water as the near geometry loses its sun.
  const skyRestore = uniform(0);
  const skyFraction = max(clamp(depth.sub(.68).div(.24),0,1),clamp(float(1).sub(mask.mul(255).sub(2).abs()),0,1));
  const evening = minutes.indexOf(1010) + 5;
  const indirectAndShadow = objectLight.add(rgb(evening).sub(rgb(evening+1)).mul(skyRestore).mul(skyFraction));
  // Spatial detail from the full-resolution plate is transferred only within a bounded
  // gain. This is a display-referred approximation of low-frequency light transport.
  const detail = clamp(rgb(0).add(.004).div(rgb(5).add(.004)), .45, 2.1);
  const basisCosine = (i: number) => max(dot(normal, vec3(basis[i]!)), 0).mul(gains[i]!).mul(basis[i]!.z > 0 ? 1 : 0);
  const bakedCos = minutes.slice(1).reduce((sum,_,index)=>sum.add(basisCosine(index+1)),basisCosine(0));
  const currentCos = max(dot(normal, sun), 0).mul(clamp(sun.z.mul(15), 0, 1));
  // Signed local direct term restores angular detail between adjacent lighting samples.
  // Depth attenuates the correction on distant mountains. Sky uses only the baked dome.
  const direct = currentCos.sub(bakedCos).mul(float(1).sub(depth)).mul(.14);
  const lit = indirectAndShadow.mul(detail).mul(vec3(1).add(albedo.mul(direct)));
  const material = new MeshBasicNodeMaterial();
  material.colorNode = mix(indirectAndShadow.mul(detail), lit, clamp(mask.mul(255), 0, 1));
  const dawn = uniform(1);
  const exposure = uniform(1);
  const day = uniform(0);
  const night = uniform(0);
  const eveningHue = uniform(0);
  const paintIndex = 5 + minutes.length;
  if (maps[paintIndex]) {
    const pigment = rgb(paintIndex);
    const luma = dot(pigment, vec3(.2126,.7152,.0722));
    // The painting is an authored positive in the dawn light. Neutralize amber sky
    // outside twilight, then borrow low-frequency transport from the matching Cycles view.
    const sky = clamp(depth.mul(1.8).sub(.55),0,1);
    const orange = clamp(pigment.r.sub(pigment.b).mul(3.8),0,1).mul(sky);
    const neutral = mix(pigment,vec3(luma.mul(.91),luma,luma.mul(1.16)), orange.mul(float(1).sub(dawn)));
    const warmth = vec3(float(1).add(eveningHue.mul(.22)),float(1).add(day.mul(.035)),float(1).sub(eveningHue.mul(.15)));
    const bounce = clamp(objectLight.add(.032).div(rgb(5).add(.032)),.37,2.7);
    const paperLight = neutral.mul(warmth).mul(exposure).mul(mix(vec3(1),bounce,float(.40).sub(sky.mul(.21))));
    const nocturne = vec3(luma.mul(.52),luma.mul(.74),luma.mul(1.30)).mul(exposure);
    material.colorNode = mix(paperLight,nocturne,night.mul(.84));
  }
  material.depthWrite = material.depthTest = false;
  material.toneMapped = false;
  return { material, crop, update(frame: TianguangFrame) {
    const altitude = frame.sun?.altitudeDeg ?? -12;
    const solarDay = Math.min(1,Math.max(0,(altitude+2)/28));
    day.value = solarDay;
    dawn.value = Math.exp(-((altitude-1)**2)/110);
    night.value = Math.min(1,Math.max(0,(-altitude-3)/11));
    eveningHue.value = frame.gameMinute % 1440 >= 720 ? dawn.value : 0;
    exposure.value = .13 + .81*(1-night.value) + .55*solarDay;
    const phase = (frame.gameMinute % 1440 - 1010)/45;
    skyRestore.value = phase>0 && phase<1 ? 1-(1-phase)**1.9-phase : 0;
    weights(frame.gameMinute).forEach((weight, i) => { gains[i]!.value = weight; });
    if (frame.sun) sun.value.copy(sunVector(frame.sun));
  } };
}

export async function createPlateRenderer(canvas: HTMLCanvasElement, initial: TianguangFrame, options: RendererOptions): Promise<TianguangRenderer> {
  const gpu = new WebGPURenderer({canvas, forceWebGL: options.prefer === 'webgl2',
    powerPreference: 'high-performance', antialias:false, alpha:false, depth:false, stencil:false});
  try { await gpu.init(); } catch (error) { gpu.dispose(); throw error; }
  const scene = new Scene();
  const camera = new OrthographicCamera(-1,1,1,-1,0,1);
  const geometry = new PlaneGeometry(2,2);
  let active: {maps:Texture[]; shader:ReturnType<typeof shading>; mesh:Mesh} | undefined;
  let ended = false;
  let key = '';
  let sequence = 0;
  let frame = initial;
  let loading: Promise<void> = Promise.resolve();

  function clear() {
    if (!active) return;
    scene.remove(active.mesh);
    active.shader.material.dispose();
    active.maps.forEach(map => map.dispose());
    active = undefined;
  }
  const drawingSize = {width:0,height:0,dpr:0};
  function draw() {
    if (!active || ended) return;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!(width && height)) return;
    const image = active.maps[0]!.image as HTMLImageElement;
    const ratio = width / height / (image.width / image.height);
    active.shader.crop.value.set(Math.min(1,ratio), Math.min(1,1/ratio));
    const dpr = Math.min(window.devicePixelRatio || 1, 2, image.width/width, image.height/height);
    if(width!==drawingSize.width || height!==drawingSize.height || dpr!==drawingSize.dpr) {
      gpu.setDrawingBufferSize(width,height,dpr);
      Object.assign(drawingSize,{width,height,dpr});
    }
    gpu.render(scene,camera);
    options.onTier('isWebGPUBackend' in gpu.backend ? 'T2' : 'T1');
  }
  function safelyDraw() {
    try { draw(); } catch { dispose(); }
  }
  const resize = new ResizeObserver(safelyDraw);
  resize.observe(canvas);
  function dispose() {
    if (ended) return;
    ended = true;
    sequence++;
    resize.disconnect();
    options.signal?.removeEventListener('abort',dispose);
    clear();
    geometry.dispose();
    gpu.dispose();
    if (!options.signal?.aborted) options.onTier('T0');
  }
  gpu.onDeviceLost = dispose;
  options.signal?.addEventListener('abort',dispose,{once:true});
  if (options.signal?.aborted) dispose();

  async function update(next: TianguangFrame) {
    if (ended) return;
    frame = next;
    const valid = Object.hasOwn(PROLOGUE_PLACES,frame.placeId) && cameras.has(frame.camera) &&
      Number.isSafeInteger(frame.gameMinute) && frame.gameMinute >= 0 && frame.sun !== null;
    const newKey = valid ? platePath(frame) : '';
    if (newKey === key) {
      await loading;
      if (active && !ended) {active.shader.update(frame); safelyDraw();}
      return;
    }
    const version = ++sequence;
    key = newKey;
    clear();
    options.onTier('T0');
    if (!key) return;
    const id = frame.placeId as PlaceId;
    loading = loadPlate(key,initial.painted === true).then(maps=>{
      if(ended || version!==sequence){ maps.forEach(map=>map.dispose()); return; }
      const shader = shading(maps,id);
      const mesh = new Mesh(geometry,shader.material);
      mesh.frustumCulled = false;
      active = {maps,shader,mesh};
      scene.add(mesh);
      shader.update(frame);
      safelyDraw();
    }).catch(()=>{if (!ended && version===sequence) {key='';options.onTier('T0');}});
    await loading;
  }
  await update(initial);
  if (!ended && 'isWebGPUBackend' in gpu.backend) {
    // Three omits deliberate device destruction from its onDeviceLost callback.
    // The canvas is configured after the first draw. Keep the same text fallback.
    const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
    void context?.getConfiguration?.()?.device.lost.then(dispose);
  }
  return {update,dispose};
}
