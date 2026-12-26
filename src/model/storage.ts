import type { GameState } from './types';

export const STORAGE_KEY = 'mtglc:game:v1';
export const PREFS_KEY = 'mtglc:prefs:v1';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Minimal structural check so a corrupted or foreign entry never crashes the app. */
export function isGameState(v: unknown): v is GameState {
  if (!v || typeof v !== 'object') return false;
  const s = v as Partial<GameState>;
  return (
    s.version === 1 &&
    Array.isArray(s.players) &&
    s.players.length >= 1 &&
    s.players.every((p) => p && typeof p.id === 'string' && typeof p.life === 'number' && Array.isArray(p.counters)) &&
    Array.isArray(s.history) &&
    Array.isArray(s.customTypes) &&
    typeof s.nextHistoryId === 'number' &&
    !!s.settings &&
    typeof s.settings.startLife === 'number'
  );
}

export function loadGame(store: KeyValueStore): GameState | null {
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isGameState(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** Returns false if the store refused the write (e.g. storage full or disabled). */
export function saveGame(store: KeyValueStore, state: GameState): boolean {
  try {
    store.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export type OrientationPref = 'auto' | 'portrait' | 'landscape';
export type AppIconPref = 'default' | 'classic';
/** auto = by device (tablet/large screen → large, phone → compact) */
export type ViewPref = 'auto' | 'compact' | 'large';

export interface Prefs {
  lang?: 'de' | 'en';
  /** auto = follow the device; portrait/landscape = the app turns its view if the device is held the other way */
  orientation?: OrientationPref;
  /** compact = phone layout, large = life and chosen counter as big tiles */
  view?: ViewPref;
  /** icon used for the browser tab and when the app is added to the home screen */
  appIcon?: AppIconPref;
}

export function loadPrefs(store: KeyValueStore): Prefs {
  try {
    const p: unknown = JSON.parse(store.getItem(PREFS_KEY) ?? '{}');
    if (p && typeof p === 'object') {
      const out: Prefs = {};
      const lang = (p as Prefs).lang;
      if (lang === 'de' || lang === 'en') out.lang = lang;
      const o = (p as Prefs).orientation;
      if (o === 'auto' || o === 'portrait' || o === 'landscape') out.orientation = o;
      const v = (p as Prefs).view;
      if (v === 'auto' || v === 'compact' || v === 'large') out.view = v;
      const ic = (p as Prefs).appIcon;
      if (ic === 'default' || ic === 'classic') out.appIcon = ic;
      return out;
    }
  } catch {
    /* ignore */
  }
  return {};
}

export function savePrefs(store: KeyValueStore, prefs: Prefs): void {
  try {
    store.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}
