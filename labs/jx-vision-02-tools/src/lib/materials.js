// TSL node materials for the JX material study: jade, bronze, stone, rock, pine.
// All animation is driven by an explicit time uniform so frames are seekable.
import * as THREE from 'three/webgpu';
import {
  Fn, vec3, vec4, float, positionLocal, positionWorld, normalWorld, normalLocal,
  mx_fractal_noise_float, mx_noise_float, mx_worley_noise_float,
  smoothstep, mix, pow, max, min, abs, sin, cos, clamp, atan,
} from 'three/tsl';

export function jadeMaterial(t) {
  const mat = new THREE.MeshPhysicalNodeMaterial({
    color: 0x08281e,
    roughness: 0.16,
    metalness: 0.0,
    clearcoat: 0.34,
    clearcoatRoughness: 0.16,
    sheen: 0.28,
    sheenColor: new THREE.Color(0x7fe8bd),
    sheenRoughness: 0.7,
    transmission: 0.22,
    thickness: 0.7,
    ior: 1.66,
    attenuationColor: new THREE.Color(0x0d4534),
    attenuationDistance: 0.9,
    side: THREE.DoubleSide,
  });

  const warp = mx_fractal_noise_float(positionLocal.mul(1.6), 4, 2.0, 0.5);
  const field = mx_fractal_noise_float(positionLocal.mul(3.1).add(vec3(warp.mul(0.8))), 6, 2.15, 0.55);
  const vein = pow(max(float(1.0).sub(abs(field).mul(4.2)), 0.0), 6.0);

  mat.colorNode = mix(vec3(0.004, 0.036, 0.026), vec3(0.09, 0.27, 0.19), vein.mul(0.68));
  mat.roughnessNode = mix(float(0.09), float(0.27), vein);
  mat.emissiveNode = vec3(0.05, 0.22, 0.16).mul(vein.mul(0.07));

  // A slow luminous band travelling along the jade's vertical axis.
  const band = pow(max(sin(positionLocal.y.mul(8.0).sub(t.mul(1.25)).add(field.mul(4.0))), 0.0), 28.0);
  const bandMask = smoothstep(-0.85, 0.85, positionLocal.y).mul(band).mul(0.5);
  mat.emissiveNode = mat.emissiveNode.add(vec3(0.10, 0.78, 0.55).mul(bandMask));
  return mat;
}

export function bronzeMaterial(t) {
  const mat = new THREE.MeshStandardNodeMaterial({
    color: 0x7a4f26,
    metalness: 1.0,
    roughness: 0.3,
  });
  const patinaField = mx_fractal_noise_float(positionLocal.mul(5.6).add(vec3(11.3, 2.7, 8.1)), 5, 2.05, 0.55);
  const up = smoothstep(-0.15, 0.9, normalWorld.y);
  const low = smoothstep(0.62, -0.05, positionLocal.y);
  const patina = smoothstep(0.18, 0.78, patinaField).mul(low.mul(0.75).add(0.25)).mul(0.8);
  const soot = smoothstep(0.35, 0.9, mx_fractal_noise_float(positionLocal.mul(9.0), 4, 2.0, 0.5));

  mat.colorNode = mix(
    mix(vec3(0.33, 0.17, 0.06), vec3(0.66, 0.45, 0.18), soot.mul(0.55)),
    vec3(0.05, 0.19, 0.145),
    patina.mul(0.88),
  );
  mat.metalnessNode = mix(float(0.55), float(0.10), patina);
  mat.roughnessNode = mix(float(0.2), float(0.82), patina);

  // Glyph-like spirit circuit: thin rings + radial ticks, breathing.
  const p = positionLocal;
  const ring = pow(max(sin(p.y.mul(22.0).sub(t.mul(2.0))), 0.0), 32.0);
  const tick = pow(max(sin(atan(p.z, p.x).mul(12.0).add(t.mul(0.8))), 0.0), 48.0);
  const mask = smoothstep(0.05, 0.6, mx_noise_float(p.mul(3.0)));
  const glow = ring.mul(0.6).add(tick.mul(0.35)).mul(mask);
  mat.emissiveNode = vec3(1.0, 0.58, 0.18).mul(glow.mul(0.28));
  return mat;
}

export function stoneMaterial() {
  const mat = new THREE.MeshStandardNodeMaterial({ color: 0x3a3a35, roughness: 0.9, metalness: 0.0 });
  const big = mx_fractal_noise_float(positionLocal.mul(1.1), 5, 2.0, 0.55);
  const fine = mx_noise_float(positionLocal.mul(16.0));
  const n = big.mul(0.65).add(fine.mul(0.35));
  const moss = smoothstep(0.25, 0.85, normalWorld.y).mul(smoothstep(0.0, 0.55, big));
  mat.colorNode = mix(vec3(0.060, 0.058, 0.053), vec3(0.165, 0.156, 0.138), smoothstep(-0.45, 0.55, n));
  mat.colorNode = mix(mat.colorNode, vec3(0.055, 0.095, 0.05), moss.mul(0.5));
  mat.roughnessNode = mix(float(0.8), float(0.97), smoothstep(-0.2, 0.6, n));
  return mat;
}

export function rockMaterial() {
  const mat = new THREE.MeshStandardNodeMaterial({ color: 0x2a2723, roughness: 0.92, metalness: 0.0 });
  const n = mx_fractal_noise_float(positionLocal.mul(4.0), 5, 2.1, 0.55);
  const strata = sin(positionLocal.y.mul(18.0).add(n.mul(3.0)));
  mat.colorNode = mix(vec3(0.07, 0.068, 0.062), vec3(0.22, 0.195, 0.16), smoothstep(-0.4, 0.55, n).mul(0.85));
  mat.roughnessNode = mix(float(0.8), float(0.98), smoothstep(-0.3, 0.7, strata).mul(0.5));
  return mat;
}

export function pineMaterial() {
  const mat = new THREE.MeshStandardNodeMaterial({ color: 0x0f2417, roughness: 0.85, metalness: 0.0 });
  const n = mx_fractal_noise_float(positionLocal.mul(3.2), 4, 2.0, 0.55);
  mat.colorNode = mix(vec3(0.028, 0.072, 0.042), vec3(0.085, 0.165, 0.082), smoothstep(-0.5, 0.6, n));
  return mat;
}

export function skyMaterial() {
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  const h = smoothstep(-0.35, 0.5, positionWorld.y.mul(0.02));
  mat.colorNode = mix(vec4(0.014, 0.026, 0.034, 1), vec4(0.030, 0.055, 0.075, 1), h);
  return mat;
}






export function terrainMaterial() {
  const mat = new THREE.MeshStandardNodeMaterial({ color: 0x2c2a24, roughness: 0.96, metalness: 0.0 });
  const big = mx_fractal_noise_float(positionLocal.mul(0.22), 5, 2.0, 0.55);
  const mid = mx_fractal_noise_float(positionLocal.mul(1.4), 5, 2.1, 0.55);
  const fine = mx_noise_float(positionLocal.mul(11.0));
  const n = big.mul(0.5).add(mid.mul(0.35)).add(fine.mul(0.15));
  const up = smoothstep(0.45, 0.95, normalWorld.y);
  const grass = up.mul(smoothstep(0.05, 0.55, mid)).mul(0.75);
  mat.colorNode = mix(vec3(0.040, 0.038, 0.032), vec3(0.150, 0.140, 0.108), smoothstep(-0.45, 0.55, n));
  mat.colorNode = mix(mat.colorNode, vec3(0.055, 0.095, 0.045), grass);
  mat.roughnessNode = mix(float(0.88), float(1.0), smoothstep(-0.2, 0.7, n));
  return mat;
}



