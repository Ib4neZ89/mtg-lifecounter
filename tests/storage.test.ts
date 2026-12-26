import { describe, expect, it } from 'vitest';
import { loadPrefs, savePrefs, PREFS_KEY, type KeyValueStore } from '../src/model/storage';

function memStore(init: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...init };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}

describe('prefs', () => {
  it('keeps a valid app icon choice', () => {
    const store = memStore();
    savePrefs(store, { appIcon: 'classic', orientation: 'portrait', view: 'large' });
    expect(loadPrefs(store)).toEqual({ appIcon: 'classic', orientation: 'portrait', view: 'large' });
  });

  it('drops unknown app icon values', () => {
    const store = memStore({ [PREFS_KEY]: JSON.stringify({ appIcon: 'gold', lang: 'en' }) });
    expect(loadPrefs(store)).toEqual({ lang: 'en' });
  });
});
