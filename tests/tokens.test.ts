import { describe, expect, it } from 'vitest';
import { addToken, changeValue, dueTokenMemories, eliminate, newGame, undo } from '../src/model/game';
import { allCounterTypes } from '../src/model/counters';
import {
  BUILTIN_TOKENS,
  cleanDef,
  displayName,
  emptyTokenStore,
  forgetToken,
  knownTokens,
  loadTokenStore,
  rememberToken,
  rememberTokens,
  saveTokenStore,
  suggestNames,
  TOKEN_REMEMBER_MS,
  tokenKey,
  variantColors,
  type TokenDef,
} from '../src/model/tokens';
import type { KeyValueStore } from '../src/model/storage';

const T0 = 1_000_000;
const de: Record<string, string> = {
  'tokenType.vampire': 'Vampir',
  'tokenType.treasure': 'Schatz',
  'color.W': 'Weiß',
  'color.B': 'Schwarz',
  'color.R': 'Rot',
  'color.none': 'Farblos',
  'ability.lifelink': 'Lebensverknüpfung',
  'ability.flying': 'Flugfähigkeit',
  'ability.haste': 'Eile',
  'tokenKind.creature': 'Kreatur',
  'tokenKind.artifact': 'Artefakt',
};
const w = { tr: (k: string) => de[k] ?? k };
const vampire = BUILTIN_TOKENS.find((b) => b.id === 'vampire')!.def;
const goblinHaste: TokenDef = { kind: 'creature', colors: ['R'], power: 1, toughness: 1, abilities: ['haste'], type: 'Goblin' };
const game = () => newGame({ playerCount: 2, startLife: 20 }, [], T0);

describe('token definitions', () => {
  it('identity ignores order and case but not stats or name', () => {
    const a: TokenDef = { kind: 'creature', colors: ['B', 'W'], power: 1, toughness: 1, abilities: ['lifelink', 'flying'], type: 'Vampir' };
    const b: TokenDef = { kind: 'creature', colors: ['W', 'B'], power: 1, toughness: 1, abilities: ['flying', 'lifelink'], type: ' vampir ' };
    expect(tokenKey(a)).toBe(tokenKey(b));
    expect(tokenKey(a)).not.toBe(tokenKey({ ...a, power: 2 }));
    expect(tokenKey(a)).not.toBe(tokenKey({ ...a, name: 'Blutsauger' }));
  });

  it('cleans artifacts (no stats/abilities) and clamps stats', () => {
    expect(cleanDef({ kind: 'artifact', colors: [], power: 3, toughness: 3, abilities: ['flying'], typeKey: 'tokenType.treasure' })).toEqual({
      kind: 'artifact',
      colors: [],
      abilities: [],
      typeKey: 'tokenType.treasure',
    });
    expect(cleanDef({ kind: 'creature', colors: ['R'], power: 500, toughness: -2, abilities: [] })).toMatchObject({ power: 99, toughness: 0 });
  });

  it('suggests names from type, stats and abilities', () => {
    expect(suggestNames(vampire, w)).toEqual(['Vampir 1/1 · Lebensverknüpfung', 'Vampir 1/1', 'Schwarz Vampir 1/1', '1/1 Vampir', 'Vampir']);
    const noType: TokenDef = { kind: 'creature', colors: ['W'], power: 2, toughness: 2, abilities: ['flying'] };
    expect(suggestNames(noType, w)[0]).toBe('Weiß Kreatur 2/2 · Flugfähigkeit');
    expect(suggestNames({ kind: 'artifact', colors: [], abilities: [], typeKey: 'tokenType.treasure' }, w)[0]).toBe('Schatz');
    expect(displayName({ ...vampire, name: 'Blutsauger' }, w)).toBe('Blutsauger');
  });
});

describe('known tokens and popularity', () => {
  it('starts with the built-ins in default order', () => {
    const k = knownTokens(emptyTokenStore());
    expect(k.slice(0, 4).map((t) => t.key)).toEqual(BUILTIN_TOKENS.slice(0, 4).map((b) => tokenKey(b.def)));
  });

  it('most used first; custom tokens join the list; built-ins stay unchanged', () => {
    let s = emptyTokenStore();
    s = rememberToken(s, goblinHaste, T0);
    s = rememberToken(s, goblinHaste, T0 + 1);
    s = rememberToken(s, vampire, T0 + 2);
    const k = knownTokens(s);
    expect(k[0]).toMatchObject({ uses: 2, builtin: false });
    expect(k[0]!.def.abilities).toEqual(['haste']);
    expect(k[1]).toMatchObject({ key: tokenKey(vampire), uses: 1, builtin: true });
    expect(k.length).toBe(BUILTIN_TOKENS.length + 1);
    expect(knownTokens(forgetToken(s, k[0]!.key)).length).toBe(BUILTIN_TOKENS.length);
  });

  it('persists and ignores garbage', () => {
    const data = new Map<string, string>();
    const store: KeyValueStore = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
    saveTokenStore(store, rememberToken(emptyTokenStore(), goblinHaste, T0));
    expect(Object.keys(loadTokenStore(store).entries)).toHaveLength(1);
    data.set('mtglc:tokens:v1', '{broken');
    expect(loadTokenStore(store)).toEqual(emptyTokenStore());
  });
});

describe('tokens in the game', () => {
  it('adds a token group with count 1, again = +1, same definition shared between players', () => {
    let g = game();
    let r = addToken(g, 'p1', vampire, T0);
    g = r.state;
    const id = r.typeId;
    expect(g.players[0]!.counters).toEqual([{ typeId: id, value: 1, since: T0 }]);
    g = addToken(g, 'p1', vampire, T0 + 5000).state;
    expect(g.players[0]!.counters[0]!.value).toBe(2);
    r = addToken(g, 'p2', vampire, T0 + 6000);
    expect(r.typeId).toBe(id);
    expect(r.state.customTypes.filter((c) => c.token)).toHaveLength(1);
  });

  it('token groups are not offered in the plain counter catalogue', () => {
    const g = addToken(game(), 'p1', vampire, T0).state;
    expect(allCounterTypes(g).some((c) => c.token)).toBe(false);
    expect(allCounterTypes(g).some((c) => c.id === 'treasure' || c.id === 'tokens')).toBe(false);
  });

  it('count can go to 0 but not below; undo removes the group', () => {
    let g = addToken(game(), 'p1', vampire, T0).state;
    const id = g.players[0]!.counters[0]!.typeId;
    g = changeValue(g, 'p1', id, -3, T0 + 5000);
    expect(g.players[0]!.counters[0]!.value).toBe(0);
    g = undo(undo(g));
    expect(g.players[0]!.counters).toEqual([]);
  });

  it('is remembered after 5 minutes on the table, once per game', () => {
    let g = addToken(game(), 'p1', goblinHaste, T0).state;
    expect(dueTokenMemories(g, T0 + TOKEN_REMEMBER_MS - 1).defs).toHaveLength(0);
    const r = dueTokenMemories(g, T0 + TOKEN_REMEMBER_MS);
    expect(r.defs).toHaveLength(1);
    g = r.state;
    expect(dueTokenMemories(g, T0 + 2 * TOKEN_REMEMBER_MS).defs).toHaveLength(0);
  });

  it('is remembered when the game ends, even before 5 minutes', () => {
    let g = addToken(game(), 'p1', goblinHaste, T0).state;
    g = eliminate(g, 'p2', 'auto', T0 + 1000);
    expect(dueTokenMemories(g, T0 + 1000).defs).toHaveLength(1);
  });

  it('a token removed early is not remembered', () => {
    let g = addToken(game(), 'p1', goblinHaste, T0).state;
    g = undo(g);
    g = eliminate(g, 'p2', 'auto', T0 + 1000);
    expect(dueTokenMemories(g, T0 + 1000).defs).toHaveLength(0);
  });
});

describe('suggestion list after game end (e2e flake: "Vampir" listed twice, Goblin pushed out)', () => {
  const goblinPlusHaste: TokenDef = { ...BUILTIN_TOKENS.find((b) => b.id === 'goblin')!.def, abilities: ['haste'] };
  const whiteVampire: TokenDef = { ...vampire, colors: ['W', 'B'] };

  function gameEndDefs(): TokenDef[] {
    let g = game();
    g = addToken(g, 'p1', vampire, T0).state;
    g = addToken(g, 'p1', goblinPlusHaste, T0).state;
    g = addToken(g, 'p1', whiteVampire, T0).state;
    g = eliminate(g, 'p2', 'auto', T0 + 1000);
    return dueTokenMemories(g, T0 + 1000).defs;
  }

  it('reproduces the flake: a clock tick between remembered tokens reorders the list', () => {
    let s = emptyTokenStore();
    gameEndDefs().forEach((d, i) => (s = rememberToken(s, d, T0 + 1000 + i))); // old app code: now() per token
    const top = knownTokens(s).slice(0, 2).map((k) => k.key);
    expect(top).toEqual([tokenKey(whiteVampire), tokenKey(goblinPlusHaste)]);
    expect(top).not.toContain(tokenKey(vampire));
  });

  it('tokens remembered together share one timestamp, so the order is stable', () => {
    for (let run = 0; run < 3; run++) {
      const s = rememberTokens(emptyTokenStore(), gameEndDefs(), T0 + 1000 + run);
      const list = knownTokens(s);
      expect(list.slice(0, 3).map((k) => k.key)).toEqual([tokenKey(vampire), tokenKey(goblinPlusHaste), tokenKey(whiteVampire)]);
      expect(new Set(list.map((k) => k.key)).size).toBe(list.length);
    }
  });

  it('a color variant of a preset is labelled with its colors, the preset is not', () => {
    expect(variantColors(vampire, w)).toBeUndefined();
    expect(variantColors(whiteVampire, w)).toBe('Weiß-Schwarz');
    expect(variantColors({ ...whiteVampire, name: 'Mein Vampir' }, w)).toBeUndefined();
    expect(variantColors(goblinPlusHaste, w)).toBeUndefined();
  });
});
