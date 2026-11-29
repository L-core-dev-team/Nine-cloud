/** A presentation-only frame. The API supplies time and the authorized location. */
export interface TianguangFrame {
  placeId: string;
  cleared?: boolean;
  camera: 'wide' | 'approach' | 'interaction' | 'detail';
  gameMinute: number;
  sun: { altitudeDeg: number; azimuthDeg: number } | null;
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
