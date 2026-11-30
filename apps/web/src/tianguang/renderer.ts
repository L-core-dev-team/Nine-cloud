/** A presentation-only frame. The API supplies time and the authorized location. */
export interface TianguangFrame {
  placeId: string;
  painted?: boolean;
  cleared?: boolean;
  sublocationId?: string | null;
  camera: 'wide' | 'approach' | 'interaction' | 'detail';
  gameMinute: number;
  sun: { altitudeDeg: number; azimuthDeg: number } | null;
}
// The ferry worksite and the observation platform see the same slide from different stands.
export function platePath(frame: Pick<TianguangFrame,'placeId'|'camera'|'cleared'|'sublocationId'>) {
  const worksite = frame.placeId === 'loc_luhuadu' && frame.sublocationId === 'subloc_ferry_berm';
  const cutaway = worksite && (frame.camera === 'detail' || frame.camera === 'interaction');
  const place = cutaway ? 'loc_wangqitai' : frame.placeId;
  return '/tianguang/' + encodeURIComponent(place) + (frame.cleared && place !== 'loc_zheguiping' ? '-cleared' : '') +
    '/' + (cutaway ? 'detail' : frame.camera);
}
export type TianguangTier = 'T0' | 'T1' | 'T2';
export interface RendererOptions {
  onTier: (tier: TianguangTier) => void;
  prefer?: 'auto' | 'webgl2' | 'text';
  signal?: AbortSignal;
}
export interface TianguangRenderer {
  update(frame: TianguangFrame): Promise<void>;
  dispose(): void;
}

const text: TianguangRenderer = { async update() {}, dispose() {} };

export async function mountTianguangRenderer(
  canvas: HTMLCanvasElement, frame: TianguangFrame, options: RendererOptions,
): Promise<TianguangRenderer> {
  if (options.signal?.aborted) return text;
  options.onTier('T0');
  if (options.prefer === 'text') return text;
  try {
    const { createPlateRenderer } = await import('./renderer-gpu');
    if (options.signal?.aborted) return text;
    return await createPlateRenderer(canvas, frame, options);
  } catch {
    if (!options.signal?.aborted) options.onTier('T0');
    return text;
  }
}
