import { describe, expect, it } from 'vitest';
import { addToken, changeValue, dueTokenMemories, eliminate, newGame, undo, updateTokenType } from '../src/model/game';
import { allCounterTypes } from '../src/model/counters';
import {
  BUILTIN_TOKENS,
  cleanDef,
  displayName,
  favoriteKeys,
  favoriteTokens,
  searchTokens,
  toggleFavorite,
  emptyTokenStore,
  forgetToken,
  knownTokens,
  loadTokenStore,
  rememberToken,
  saveTokenStore,
  suggestNames,
  TOKEN_REMEMBER_MS,
  tokenKey,
  type TokenDef,
} from '../src/model/tokens';
import type { KeyValueStore } from '../src/model/storage';

const T0 = 1_000_000;
const de: Record<string, string> = {
  'tokenType.vampire': 'Vampir',
  'tokenType.treasure': 'Schatz',
  'tokenType.elfWarrior': 'Elfenkrieger',
  'tokenType.sliver': 'Remasuri',
  'tokenType.goblin': 'Goblin',
  'color.G': 'Grün',
  'color.W': 'Weiß',
  'color.B': 'Schwarz',
  'color.R': 'Rot',
  'color.none': 'Farblos',
  'ability.lifelink': 'Lebensverknüpfung',
  'ability.flying': 'Flugfähigkeit',
  'ability.haste': 'Eile',
  'ability.decayed': 'Verwesung',
  'tokenType.zombie': 'Zombie',
  'tokenKind.creature': 'Kreatur',
  'tokenKind.artifact': 'Artefakt',
  'tokenKind.artifactCreature': 'Artefaktkreatur',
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

describe('artifact creatures and editing tokens', () => {
  const plain: TokenDef = { kind: 'creature', colors: [], power: 1, toughness: 1, abilities: [] };
  it('artifact flag is part of the identity and the name', () => {
    const art = { ...plain, artifact: true };
    expect(tokenKey(art)).not.toBe(tokenKey(plain));
    expect(cleanDef(art).artifact).toBe(true);
    expect(cleanDef({ ...art, kind: 'artifact' }).artifact).toBeUndefined();
    expect(suggestNames(art, w)[0]).toBe('Farblos Artefaktkreatur 1/1');
  });
  it('updateTokenType changes the definition in place, count stays', () => {
    let r = addToken(game(), 'p1', goblinHaste, T0);
    let s = changeValue(r.state, 'p1', r.typeId, 2, T0);
    s = updateTokenType(s, r.typeId, { ...goblinHaste, colors: [], artifact: true });
    const type = s.customTypes.find((c) => c.id === r.typeId)!;
    expect(type.token).toMatchObject({ colors: [], artifact: true, type: 'Goblin' });
    expect(s.players[0]!.counters.find((c) => c.typeId === r.typeId)!.value).toBe(3);
    expect(updateTokenType(s, 'nope', plain)).toBe(s);
  });
});

describe('favourites and search', () => {
  it('default favourites: green Elf Warrior, white lifelink Vampire, white Sliver, red Goblin (all 1/1)', () => {
    const favs = favoriteTokens(emptyTokenStore()).map((t) => t.def);
    expect(favs.map((d) => [d.typeKey, d.colors.join(''), d.power, d.toughness, d.abilities.join(',')])).toEqual([
      ['tokenType.elfWarrior', 'G', 1, 1, ''],
      ['tokenType.vampire', 'W', 1, 1, 'lifelink'],
      ['tokenType.sliver', 'W', 1, 1, ''],
      ['tokenType.goblin', 'R', 1, 1, ''],
    ]);
  });
  it('built-in tokens are unique', () => {
    const keys = BUILTIN_TOKENS.map((b) => tokenKey(b.def));
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(BUILTIN_TOKENS.map((b) => b.id)).size).toBe(BUILTIN_TOKENS.length);
  });
  it('toggle adds and removes, keeps custom favourites known, survives save/load', () => {
    let s = toggleFavorite(emptyTokenStore(), vampire);
    expect(favoriteKeys(s)).toHaveLength(5);
    s = toggleFavorite(s, vampire);
    expect(favoriteKeys(s)).toHaveLength(4);
    s = toggleFavorite(s, goblinHaste);
    expect(favoriteTokens(s).at(-1)!.def.abilities).toEqual(['haste']);
    const mem: Record<string, string> = {};
    const kv: KeyValueStore = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => void (mem[k] = v) };
    saveTokenStore(kv, s);
    expect(favoriteKeys(loadTokenStore(kv))).toEqual(favoriteKeys(s));
  });
  it('search matches every word across name, colour and abilities', () => {
    const all = knownTokens(emptyTokenStore());
    const hits = searchTokens(all, 'vampir weiß', w);
    expect(hits.map((h) => h.def.colors.join(''))).toEqual(['W', 'WB', 'WB']);
    expect(searchTokens(all, 'remasuri', w)).toHaveLength(1);
    expect(searchTokens(all, '', w)).toHaveLength(all.length);
    expect(searchTokens(all, 'xyz', w)).toHaveLength(0);
  });
  it('finds The Hobbit tokens by set tag and decayed zombies by keyword', () => {
    const all = knownTokens(emptyTokenStore());
    const hobbit = searchTokens(all, 'hobbit', w).map((t) => t.def.typeKey);
    expect(hobbit).toHaveLength(11);
    expect(hobbit).toEqual(expect.arrayContaining(['tokenType.dwarf', 'tokenType.birdSoldier', 'tokenType.wolf', 'tokenType.treasure']));
    const decayed = searchTokens(all, 'zombie verwesung', w);
    expect(decayed).toHaveLength(1);
    expect(decayed[0]!.def.abilities).toEqual(['decayed']);
  });
});

describe('planeswalkers', () => {
  const pw = (id: string) => BUILTIN_TOKENS.find((b) => b.id === `pw_${id}`)!.def;
  it('ships War of the Spark and well-known planeswalkers with printed loyalty', () => {
    const all = BUILTIN_TOKENS.filter((b) => b.def.kind === 'planeswalker');
    expect(all.length).toBe(74);
    expect(pw('sorinVengefulBloodlord')).toMatchObject({ colors: ['W', 'B'], loyalty: 4 });
    expect(pw('tamiyoCollectorOfTales')).toMatchObject({ colors: ['U', 'G'], loyalty: 5 });
  });
  it('tile starts at the starting loyalty; adding the same planeswalker again changes nothing', () => {
    let r = addToken(game(), 'p1', pw('sorinVengefulBloodlord'), T0);
    const value = () => r.state.players[0]!.counters.find((c) => c.typeId === r.typeId)!.value;
    expect(value()).toBe(4);
    r = { ...r, state: changeValue(r.state, 'p1', r.typeId, 2, T0 + 1000) };
    expect(value()).toBe(6);
    r = addToken(r.state, 'p1', pw('sorinVengefulBloodlord'), T0 + 2000);
    expect(value()).toBe(6);
  });
  it('is found by English or German name and by set', () => {
    const all = knownTokens(emptyTokenStore());
    expect(searchTokens(all, 'tamiyo geschichten', w).map((t) => t.def.typeKey)).toEqual(['pw.tamiyoCollectorOfTales']);
    expect(searchTokens(all, 'vengeful bloodlord', w)).toHaveLength(1);
    expect(searchTokens(all, 'krieg der funken', w)).toHaveLength(39);
  });
});
