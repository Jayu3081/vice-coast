import { createDefaultCustomization } from './carCatalog';
import type { CarCustomization, CarId, ProgressionState } from '../types';

const STORAGE_KEY = 'vice_coast_progression_v1';

export function xpForNextLevel(level: number): number {
  return 1000 + (level - 1) * 750;
}

export function createInitialProgression(): ProgressionState {
  return {
    money: 120000, // Generous starter bankroll to customize immediately or buy a second car
    xp: 0,
    level: 1,
    ownedCars: ['ferrari458'],
    selectedCarId: 'ferrari458',
    customizations: {
      ferrari458: createDefaultCustomization('ferrari458'),
    },
    bestTimes: {},
    bestDrift: {},
    racesWon: 0,
    pursuitsEscaped: 0,
  };
}

export function loadProgression(): ProgressionState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProgression();
    const parsed = JSON.parse(raw) as Partial<ProgressionState>;
    const base = createInitialProgression();
    return {
      ...base,
      ...parsed,
      ownedCars: Array.isArray(parsed.ownedCars) && parsed.ownedCars.length > 0 ? parsed.ownedCars : ['ferrari458'],
      customizations: {
        ...base.customizations,
        ...(parsed.customizations || {}),
      },
      bestTimes: parsed.bestTimes || {},
      bestDrift: parsed.bestDrift || {},
    };
  } catch {
    return createInitialProgression();
  }
}

export function saveProgression(state: ProgressionState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // localStorage unavailable or full
  }
}

export function ensureCustomization(state: ProgressionState, carId: CarId): CarCustomization {
  if (!state.customizations[carId]) {
    state.customizations[carId] = createDefaultCustomization(carId);
  }
  return state.customizations[carId]!;
}

export function addReward(state: ProgressionState, cash: number, xp: number): { leveledUp: boolean; newLevel: number } {
  state.money = Math.max(0, Math.round(state.money + cash));
  state.xp += Math.round(xp);
  let leveledUp = false;
  while (state.xp >= xpForNextLevel(state.level)) {
    state.xp -= xpForNextLevel(state.level);
    state.level += 1;
    leveledUp = true;
  }
  saveProgression(state);
  return { leveledUp, newLevel: state.level };
}
