import { assetUrl } from './assetUrl';
import type { EnvironmentId } from '../types';

export interface EnvPreset {
  id: EnvironmentId;
  label: string;
  shortLabel: string;
  hdri: string;
  sunDir: [number, number, number];
  sunColor: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  envIntensity: number;
  exposure: number;
  contrast: number;
  fogColor: string;
  fogDensity: number;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  sunDiscColor: string;
  sunDiscSize: number;
  oceanDeep: string;
  oceanShallow: string;
  wetness: number;
  rain: boolean;
  neonBoost: number;
  streetLightsOn: boolean;
  headlightsDefault: boolean;
  bloomWeight: number;
  bloomThreshold: number;
  carEnvBoost: number;
}

export const ENV_PRESETS: Record<EnvironmentId, EnvPreset> = {
  day: {
    id: 'day',
    label: 'Tropical Daylight',
    shortLabel: 'DAY',
    hdri: assetUrl('/assets/hdris/day.hdr'),
    sunDir: [-0.48, -0.78, 0.38],
    sunColor: '#fff5e4',
    sunIntensity: 3.1,
    hemiSky: '#a8d8ff',
    hemiGround: '#4a4338',
    hemiIntensity: 0.72,
    envIntensity: 1.15,
    exposure: 1.08,
    contrast: 1.14,
    fogColor: '#b7daf2',
    fogDensity: 0.0014,
    skyTop: '#1666b8',
    skyMid: '#55a6e8',
    skyHorizon: '#cde7f7',
    sunDiscColor: '#fffbe6',
    sunDiscSize: 0.018,
    oceanDeep: '#043c5c',
    oceanShallow: '#149cb2',
    wetness: 0.0,
    rain: false,
    neonBoost: 0.12,
    streetLightsOn: false,
    headlightsDefault: false,
    bloomWeight: 0.16,
    bloomThreshold: 1.05,
    carEnvBoost: 1.45,
  },
  sunset: {
    id: 'sunset',
    label: 'Golden Sunset',
    shortLabel: 'SUNSET',
    hdri: assetUrl('/assets/hdris/sunset.hdr'),
    sunDir: [0.68, -0.22, 0.69],
    sunColor: '#ff9a52',
    sunIntensity: 2.95,
    hemiSky: '#ff9982',
    hemiGround: '#2e2230',
    hemiIntensity: 0.58,
    envIntensity: 1.18,
    exposure: 1.16,
    contrast: 1.22,
    fogColor: '#c9785d',
    fogDensity: 0.0022,
    skyTop: '#1f2658',
    skyMid: '#b84f6e',
    skyHorizon: '#ffb169',
    sunDiscColor: '#ffe0a3',
    sunDiscSize: 0.042,
    oceanDeep: '#0d1e3a',
    oceanShallow: '#3e5e78',
    wetness: 0.12,
    rain: false,
    neonBoost: 1.15,
    streetLightsOn: true,
    headlightsDefault: true,
    bloomWeight: 0.28,
    bloomThreshold: 0.90,
    carEnvBoost: 1.5,
  },
  night: {
    id: 'night',
    label: 'Neon City Night',
    shortLabel: 'NIGHT',
    hdri: assetUrl('/assets/hdris/night.hdr'),
    sunDir: [0.35, -0.58, -0.73],
    sunColor: '#6d90d6',
    sunIntensity: 0.65,
    hemiSky: '#233058',
    hemiGround: '#1a111f',
    hemiIntensity: 0.48,
    envIntensity: 0.88,
    exposure: 1.24,
    contrast: 1.24,
    fogColor: '#0e1428',
    fogDensity: 0.0028,
    skyTop: '#03060f',
    skyMid: '#0a142d',
    skyHorizon: '#232040',
    sunDiscColor: '#c8dfff',
    sunDiscSize: 0.012,
    oceanDeep: '#030a18',
    oceanShallow: '#0a223a',
    wetness: 0.22,
    rain: false,
    neonBoost: 2.35,
    streetLightsOn: true,
    headlightsDefault: true,
    bloomWeight: 0.32,
    bloomThreshold: 0.84,
    carEnvBoost: 1.55,
  },
  rain: {
    id: 'rain',
    label: 'Rainy Night (Wet)',
    shortLabel: 'RAIN',
    hdri: assetUrl('/assets/hdris/rain.hdr'),
    sunDir: [-0.25, -0.68, -0.68],
    sunColor: '#5c7fb0',
    sunIntensity: 0.55,
    hemiSky: '#223454',
    hemiGround: '#101622',
    hemiIntensity: 0.55,
    envIntensity: 1.0,
    exposure: 1.32,
    contrast: 1.24,
    fogColor: '#0c1624',
    fogDensity: 0.0042,
    skyTop: '#040810',
    skyMid: '#0c1728',
    skyHorizon: '#1d2b3e',
    sunDiscColor: '#7ea2c9',
    sunDiscSize: 0.0,
    oceanDeep: '#030912',
    oceanShallow: '#091c2a',
    wetness: 1.0,
    rain: true,
    neonBoost: 2.65,
    streetLightsOn: true,
    headlightsDefault: true,
    bloomWeight: 0.36,
    bloomThreshold: 0.80,
    carEnvBoost: 1.75,
  },
};

export const ENV_ORDER: EnvironmentId[] = ['day', 'sunset', 'night', 'rain'];
