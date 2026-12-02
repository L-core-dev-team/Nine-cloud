import { useLayoutEffect, useRef, useState } from 'react';
import type { View } from './director';

type Props = {
  view: View;
  portrait: boolean;
  flock: boolean;
  onRock: (p: [number, number]) => void;
  onFailure: () => void;
};

export function Lookout({ view, portrait, flock, onRock, onFailure }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [painted, setPainted] = useState('');
  const alt = view.spec.light.sun?.altitudeDeg ?? -90;
  const az = view.spec.light.sun?.azimuthDeg ?? 0;
  const rocks = !view.spec.clearance && view.spec.visibleObjects.some(o => o.id === 'obstacle_rockslide');
  const boat = view.spec.visibleObjects.some(o => o.id === 'obj_ferry');
  const lighting = [alt, az, rocks, boat, flock].join('/');
  const frame = lighting + (portrait ? '/portrait' : '/landscape');
  const lastLighting = useRef<string | undefined>(undefined);

  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) { onFailure(); return; }
    if (lastLighting.current !== lighting) {
      // While scattering is calculated, show only the sky and river. Never
      // carry birds or the old illumination across a world-state change.
      const dawn = alt > -5;
      const wash = ctx.createLinearGradient(0, 0, 0, canvas.height);
      wash.addColorStop(0, dawn ? '#6e7978' : '#101929');
      wash.addColorStop(.42, dawn ? '#dfb477' : '#343b50');
      wash.addColorStop(.45, dawn ? '#9e805d' : '#202b3b');
      wash.addColorStop(1, dawn ? '#483627' : '#0e1720');
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    lastLighting.current = lighting;
    let worker: Worker;
    try { worker = new Worker(new URL('./lookout.worker.js', import.meta.url), { type: 'module' }); }
    catch { onFailure(); return; }
    let active = true;
    worker.onmessage = ({data}: MessageEvent<{bitmap: ImageBitmap; rock: [number, number]}>) => {
      if (active) {
        canvas.width = data.bitmap.width;
        canvas.height = data.bitmap.height;
        ctx.drawImage(data.bitmap, 0, 0);
        onRock(data.rock);
        setPainted(frame);
      }
      data.bitmap.close();
      worker.terminate();
    };
    worker.onerror = () => { if (active) onFailure(); worker.terminate(); };
    worker.postMessage({portrait, altitude: alt, azimuth: az, showBoat: boat, showRocks: rocks, showFlock: flock});
    return () => { active = false; worker.terminate(); };
  }, [alt, az, boat, rocks, flock, portrait, lighting, frame, onRock, onFailure]);

  return <canvas ref={ref} data-lookout-ready={painted === frame} data-portrait={portrait} aria-hidden="true"/>;
}
