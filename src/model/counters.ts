import type { CounterType, GameState } from './types';

/** Built-in counter catalogue. Rules values: poison 10 loses (CR 104.3d). */
export const BUILTIN_COUNTERS: readonly CounterType[] = [
  { id: 'poison', nameKey: 'counter.poison', symbol: '☠', start: 0, min: 0, lethalAt: 10 },
  { id: 'energy', nameKey: 'counter.energy', symbol: '⚡', start: 0, min: 0 },
  { id: 'experience', nameKey: 'counter.experience', symbol: '★', start: 0, min: 0 },
  { id: 'loyalty', nameKey: 'counter.loyalty', symbol: '🛡', start: 0, min: 0 },
  { id: 'storm', nameKey: 'counter.storm', symbol: '🌪', start: 0, min: 0 },
  { id: 'treasure', nameKey: 'counter.treasure', symbol: '💰', start: 0, min: 0 },
  { id: 'tokens', nameKey: 'counter.tokens', symbol: '◆', start: 0, min: 0 },
  { id: 'plus1', nameKey: 'counter.plus1', symbol: '+1', start: 0, min: 0 },
  { id: 'manaW', nameKey: 'counter.manaW', symbol: 'W', start: 0, min: 0 },
  { id: 'manaU', nameKey: 'counter.manaU', symbol: 'U', start: 0, min: 0 },
  { id: 'manaB', nameKey: 'counter.manaB', symbol: 'B', start: 0, min: 0 },
  { id: 'manaR', nameKey: 'counter.manaR', symbol: 'R', start: 0, min: 0 },
  { id: 'manaG', nameKey: 'counter.manaG', symbol: 'G', start: 0, min: 0 },
  { id: 'manaC', nameKey: 'counter.manaC', symbol: 'C', start: 0, min: 0 },
];

export function findCounterType(state: GameState, typeId: string): CounterType | undefined {
  return BUILTIN_COUNTERS.find((c) => c.id === typeId) ?? state.customTypes.find((c) => c.id === typeId);
}

export function allCounterTypes(state: GameState): CounterType[] {
  return [...BUILTIN_COUNTERS, ...state.customTypes];
}
