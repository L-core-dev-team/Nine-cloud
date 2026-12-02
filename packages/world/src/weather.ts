import { worldTimeAt } from './calendar.js';
import { createRandomStream } from './random.js';
import type { ProloguePlaceId } from './places.js';

/** A single small river valley shares one sky. These dimensionless channels
 * describe its appearance and sound. Nothing in the rules consumes them. */
export interface ValleyWeather {
  cloud: number;
  rain: number;
  mist: number;
  wind: number;
  /** Signed lateral drift in the region's reference view, not a compass bearing. */
  drift: number;
  /** Surface roughness and vegetation displacement, both in [0, 1]. */
  ripple: number;
  sway: number;
}

const terrain = {
  loc_luhuadu: { exposure: .74, damp: 1, water: 1, leaves: .92 },
  loc_wangqitai: { exposure: 1, damp: .52, water: .27, leaves: .52 },
  loc_zheguiping: { exposure: .84, damp: .68, water: 0, leaves: 1 },
} satisfies Record<ProloguePlaceId, object>;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
const lerp = (a: number, b: number, mix: number) => a + (b - a) * mix;
const stream = (system: string, key: number) => createRandomStream('prologue-river-valley', system, String(key));

// Seasonal probabilities vary smoothly with solar longitude. A travelling
// front renews the regional air mass once in each eight-day window. Between
// fronts the daily Markov transition retains yesterday's regime with p=.54.
// The renewal makes random access bounded, including very late restored saves.
function regimeAt(day: number) {
  const block = Math.floor(day / 8);
  const front = (index: number) => index * 8 + Math.floor(stream('front-v1', index).nextFloat() * 8);
  const current = front(block);
  const start = day >= current ? current : front(block - 1);
  let regime = 0;
  for (let d = start; d <= day; d++) {
    const random = stream('air-v1', d);
    if (random.nextFloat() < .54 && d !== start) continue;
    const longitude = worldTimeAt(Math.max(0, d * 1440)).solarLongitudeDeg * Math.PI / 180;
    const summer = (1 + Math.sin(longitude)) / 2;
    const sample = random.nextFloat();
    regime = sample < .4 - .16 * summer ? 0 : sample < .79 - .14 * summer ? 1 : 2;
  }
  return regime;
}

function sample(slot: number) {
  const regime = regimeAt(Math.floor(slot / 12));
  const r = stream('shichen-v1', slot);
  return {
    cloud: [0.06, .38, .74][regime]! + r.nextFloat() * .25,
    moisture: [0.06, .33, .64][regime]! + r.nextFloat() * .34,
    wind: .12 + .46 * r.nextFloat() + .13 * regime,
    drift: 2 * r.nextFloat() - 1,
  };
}

/** Two-hour weather knots interpolate through midnight; no wall clock, turn
 * count, camera, player identity, or hidden state enters the projection. */
export function valleyWeatherAt(gameMinute: number, place: ProloguePlaceId, solarAltitude: number): ValleyWeather {
  const slot = Math.floor(gameMinute / 120);
  const a = sample(slot), b = sample(slot + 1), t = smooth(gameMinute % 120 / 120);
  const land = terrain[place];
  const cloud = lerp(a.cloud, b.cloud, t);
  const moisture = lerp(a.moisture, b.moisture, t);
  const wind = lerp(a.wind, b.wind, t) * land.exposure;
  const rain = clamp((moisture * .64 + cloud * .36 - .53) / .40);
  const morningCooling = Math.exp(-((solarAltitude + 3) ** 2) / 230);
  const mist = clamp((.08 + .52 * moisture + .48 * morningCooling - .38 * wind) * land.damp);
  return { cloud, rain, mist, wind, drift: lerp(a.drift, b.drift, t),
    ripple: clamp((.1 + .75 * wind + .42 * rain) * land.water),
    sway: clamp((wind + .13 * rain) * land.leaves) };
}
