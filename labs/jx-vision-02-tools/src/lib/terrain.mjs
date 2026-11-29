// Deterministic terrain shared by the browser scenes and the Node physics sim.
// Pure JS, no dependencies; seeded value noise + fBm.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t) => t * t * (3 - 2 * t);

export function valueNoise2(x, y, seed = 1) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = smooth(x - ix), fy = smooth(y - iy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

export function fbm(x, y, octaves = 4, lacunarity = 2.03, gain = 0.5, seed = 1) {
  let amp = 0.5, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * (valueNoise2(x * freq, y * freq, seed + i * 17) * 2 - 1);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

export const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Height field: a flat ritual shelf at the origin, a ridge behind (-z),
// and a valley falling away to +x. Units are metres.
export function terrainHeight(x, z) {
  const n = fbm(x * 0.095, z * 0.095, 4, 2.03, 0.5, 7) * 2.0;
  const ridge = 5.4 * smoothstep(-2, -15, z) * (0.72 + 0.28 * fbm(x * 0.05, z * 0.05, 3, 2.1, 0.5, 23));
  const valley = -7.5 * smoothstep(3.5, 13, x);
  const shelf = smoothstep(0.4, 3.0, Math.hypot(x * 0.9, z));
  const h = (n + ridge + valley) * shelf;
  return h;
}

export function terrainNormal(x, z, eps = 0.05) {
  const hL = terrainHeight(x - eps, z), hR = terrainHeight(x + eps, z);
  const hD = terrainHeight(x, z - eps), hU = terrainHeight(x, z + eps);
  const n = [-(hR - hL) / (2 * eps), 1, -(hU - hD) / (2 * eps)];
  const len = Math.hypot(n[0], n[1], n[2]);
  return [n[0] / len, n[1] / len, n[2] / len];
}
