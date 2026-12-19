import type { KeyValueStore } from './storage';

import { PLANESWALKERS, PW_PREFIX } from './planeswalkers';

export type ManaColor = 'W' | 'U' | 'B' | 'R' | 'G';
export const MANA_COLORS: readonly ManaColor[] = ['W', 'U', 'B', 'R', 'G'];

/**
 * Keyword abilities offered for creature tokens. German names checked against Wizards' German glossary
 * (magic.wizards.com/de/keyword-glossary) where possible; hexproof and indestructible only via a third-party list.
 */
export const ABILITIES = [
  'flying',
  'lifelink',
  'haste',
  'deathtouch',
  'vigilance',
  'trample',
  'menace',
  'reach',
  'firstStrike',
  'doubleStrike',
  'defender',
  'hexproof',
  'indestructible',
  'decayed',
] as const;
export type AbilityId = (typeof ABILITIES)[number];

export interface TokenDef {
  kind: 'creature' | 'artifact' | 'planeswalker';
  colors: ManaColor[];
  /** Creature that is also an artifact (artifact creature). */
  artifact?: boolean;
  power?: number;
  toughness?: number;
  abilities: AbilityId[];
  /** Built-in creature/artifact type as translation key (e.g. 'tokenType.vampire') … */
  typeKey?: string;
  /** … or a type typed by the user. */
  type?: string;
  /** Name chosen by the user; otherwise a suggestion is shown. */
  name?: string;
  /** Planeswalker: printed starting loyalty (the tile then counts loyalty, not tokens). */
  loyalty?: number;
}

export interface BuiltinToken {
  id: string;
  def: TokenDef;
  /** Extra search words, e.g. the set a token comes from ("Hobbit"). */
  tags?: string[];
}

const creature = (colors: ManaColor[], p: number, t: number, typeKey: string, abilities: AbilityId[] = [], artifact = false): TokenDef => ({
  kind: 'creature',
  colors,
  ...(artifact ? { artifact: true } : {}),
  power: p,
  toughness: t,
  abilities,
  typeKey,
});
const artifact = (typeKey: string): TokenDef => ({ kind: 'artifact', colors: [], abilities: [], typeKey });
const artCreature = (p: number, t: number, typeKey: string, abilities: AbilityId[] = []): TokenDef => creature([], p, t, typeKey, abilities, true);

/** Common tokens; the order is the default suggestion order before anything has been used. */
export const BUILTIN_TOKENS: readonly BuiltinToken[] = [
  { id: 'soldier', def: creature(['W'], 1, 1, 'tokenType.soldier') },
  { id: 'vampire', def: creature(['B'], 1, 1, 'tokenType.vampire', ['lifelink']) },
  { id: 'goblin', def: creature(['R'], 1, 1, 'tokenType.goblin') },
  { id: 'spirit', def: creature(['W'], 1, 1, 'tokenType.spirit', ['flying']) },
  { id: 'zombie', def: creature(['B'], 2, 2, 'tokenType.zombie') },
  { id: 'saproling', def: creature(['G'], 1, 1, 'tokenType.saproling') },
  { id: 'beast', def: creature(['G'], 3, 3, 'tokenType.beast') },
  { id: 'thopter', def: creature([], 1, 1, 'tokenType.thopter', ['flying'], true) },
  { id: 'angel', def: creature(['W'], 4, 4, 'tokenType.angel', ['flying']) },
  { id: 'dragon', def: creature(['R'], 4, 4, 'tokenType.dragon', ['flying']) },
  { id: 'treasure', def: artifact('tokenType.treasure') },
  { id: 'food', def: artifact('tokenType.food') },
  { id: 'blood', def: artifact('tokenType.blood') },
  // frequently printed tokens (by colour); default favourites first in each colour
  { id: 'elfWarrior', def: creature(['G'], 1, 1, 'tokenType.elfWarrior') },
  { id: 'vampireWhite', def: creature(['W'], 1, 1, 'tokenType.vampire', ['lifelink']) },
  { id: 'sliver', def: creature(['W'], 1, 1, 'tokenType.sliver') },
  { id: 'human', def: creature(['W'], 1, 1, 'tokenType.human') },
  { id: 'humanSoldier', def: creature(['W'], 1, 1, 'tokenType.humanSoldier') },
  { id: 'cat', def: creature(['W'], 1, 1, 'tokenType.cat') },
  { id: 'bird', def: creature(['W'], 1, 1, 'tokenType.bird', ['flying']) },
  { id: 'knight', def: creature(['W'], 2, 2, 'tokenType.knight', ['vigilance']) },
  { id: 'faerie', def: creature(['U'], 1, 1, 'tokenType.faerie', ['flying']) },
  { id: 'bird_u', def: creature(['U'], 1, 1, 'tokenType.bird', ['flying']) },
  { id: 'rat', def: creature(['B'], 1, 1, 'tokenType.rat') },
  { id: 'bat', def: creature(['B'], 1, 1, 'tokenType.bat', ['flying']) },
  { id: 'germ', def: creature(['B'], 0, 0, 'tokenType.germ') },
  { id: 'demon', def: creature(['B'], 5, 5, 'tokenType.demon', ['flying']) },
  { id: 'devil', def: creature(['R'], 1, 1, 'tokenType.devil') },
  { id: 'elemental', def: creature(['R'], 1, 1, 'tokenType.elemental') },
  { id: 'dragon5', def: creature(['R'], 5, 5, 'tokenType.dragon', ['flying']) },
  { id: 'insect', def: creature(['G'], 1, 1, 'tokenType.insect') },
  { id: 'squirrel', def: creature(['G'], 1, 1, 'tokenType.squirrel') },
  { id: 'wolf', def: creature(['G'], 2, 2, 'tokenType.wolf') },
  { id: 'bear', def: creature(['G'], 2, 2, 'tokenType.bear') },
  { id: 'elephant', def: creature(['G'], 3, 3, 'tokenType.elephant') },
  { id: 'beast4', def: creature(['G'], 4, 4, 'tokenType.beast') },
  { id: 'wurm', def: creature(['G'], 6, 6, 'tokenType.wurm') },
  { id: 'spider', def: creature(['G'], 1, 2, 'tokenType.spider', ['reach']) },
  { id: 'plant', def: creature(['G'], 0, 1, 'tokenType.plant', ['defender']) },
  { id: 'servo', def: artCreature(1, 1, 'tokenType.servo') },
  { id: 'golem', def: artCreature(3, 3, 'tokenType.golem') },
  { id: 'eldraziSpawn', def: creature([], 0, 1, 'tokenType.eldraziSpawn') },
  { id: 'eldraziScion', def: creature([], 1, 1, 'tokenType.eldraziScion') },
  { id: 'clue', def: artifact('tokenType.clue') },
  { id: 'map', def: artifact('tokenType.map') },
  { id: 'powerstone', def: artifact('tokenType.powerstone') },
  { id: 'gold', def: artifact('tokenType.gold') },
  // zombies (data: Scryfall token search, Dec 2026)
  { id: 'zombieDecayed', def: creature(['B'], 2, 2, 'tokenType.zombie', ['decayed']) },
  { id: 'zombieArmy', def: creature(['B'], 0, 0, 'tokenType.zombieArmy') },
  { id: 'zombieKnight', def: creature(['B'], 2, 2, 'tokenType.zombieKnight', ['menace']) },
  { id: 'zombieBerserker', def: creature(['B'], 2, 2, 'tokenType.zombieBerserker') },
  { id: 'zombieWarrior', def: creature(['B'], 4, 4, 'tokenType.zombieWarrior', ['vigilance']) },
  { id: 'zombieGiant', def: creature(['B'], 5, 5, 'tokenType.zombieGiant') },
  { id: 'zombieWizard', def: creature(['U', 'B'], 1, 1, 'tokenType.zombieWizard') },
  { id: 'zombieRogue', def: creature(['U', 'B'], 2, 2, 'tokenType.zombieRogue') },
  { id: 'zombieArtifact', def: artCreature(3, 3, 'tokenType.zombie') },
  // elves
  { id: 'elf', def: creature(['G'], 1, 1, 'tokenType.elf'), tags: ['Hobbit'] },
  { id: 'elfBG', def: creature(['B', 'G'], 2, 2, 'tokenType.elf') },
  { id: 'elfDruid', def: creature(['G'], 1, 1, 'tokenType.elfDruid') },
  { id: 'elfKnight', def: creature(['G', 'W'], 2, 2, 'tokenType.elfKnight', ['vigilance']) },
  { id: 'elfWarriorGW', def: creature(['G', 'W'], 1, 1, 'tokenType.elfWarrior') },
  // vampires
  { id: 'vampirePlain', def: creature(['B'], 1, 1, 'tokenType.vampire') },
  { id: 'vampireFlyer', def: creature(['B'], 2, 2, 'tokenType.vampire', ['flying']) },
  { id: 'vampireFlyerLifelink', def: creature(['B'], 2, 3, 'tokenType.vampire', ['flying', 'lifelink']) },
  { id: 'vampireBR', def: creature(['B', 'R'], 3, 1, 'tokenType.vampire', ['trample', 'lifelink', 'haste']) },
  { id: 'vampireBW', def: creature(['W', 'B'], 1, 1, 'tokenType.vampire', ['lifelink']) },
  { id: 'vampireKnight', def: creature(['B'], 1, 1, 'tokenType.vampireKnight', ['lifelink']) },
  { id: 'vampireRogue', def: creature(['B'], 1, 1, 'tokenType.vampireRogue', ['lifelink']) },
  { id: 'vampireDemon', def: creature(['W', 'B'], 4, 3, 'tokenType.vampireDemon', ['flying']) },
  // The Hobbit (token set THOB, Aug 2026); Human Soldier, Bear, Wolf and Treasure are listed above
  { id: 'birdSoldier', def: creature(['W'], 4, 4, 'tokenType.birdSoldier', ['flying']), tags: ['Hobbit'] },
  { id: 'goblinArmy', def: creature(['B'], 0, 0, 'tokenType.goblinArmy'), tags: ['Hobbit'] },
  { id: 'dragon6', def: creature(['R'], 6, 6, 'tokenType.dragon', ['flying']), tags: ['Hobbit'] },
  { id: 'dwarf', def: creature(['R'], 2, 2, 'tokenType.dwarf'), tags: ['Hobbit'] },
  { id: 'stoneBoulder', def: artCreature(3, 1, 'tokenType.stoneBoulder', ['defender']), tags: ['Hobbit'] },
  { id: 'axe', def: artifact('tokenType.axe'), tags: ['Hobbit'] },
  // planeswalkers (src/model/planeswalkers.ts)
  ...PLANESWALKERS.map((p) => ({
    id: `pw_${p.id}`,
    def: { kind: 'planeswalker' as const, colors: [...p.colors], abilities: [], loyalty: p.loyalty, typeKey: `${PW_PREFIX}${p.id}` },
    tags: [p.en, p.de, ...(p.set === 'war' ? ['Krieg der Funken', 'War of the Spark'] : [])],
  })),
];

/** Tokens of other sets that also appear in The Hobbit token set. */
const HOBBIT_ALSO = ['humanSoldier', 'bear', 'wolf', 'treasure'];

function builtinTags(b: BuiltinToken): string[] {
  return [...(b.tags ?? []), ...(HOBBIT_ALSO.includes(b.id) ? ['Hobbit'] : [])];
}

/** Favourites until the user changes them: 1/1 green Elf Warrior, 1/1 white Vampire with lifelink, 1/1 white Sliver, 1/1 red Goblin. */
export const DEFAULT_FAVORITES: readonly string[] = ['elfWarrior', 'vampireWhite', 'sliver', 'goblin'];

/** Normalized identity of a token definition (same stats, abilities, type and name = same token). */
export function tokenKey(def: TokenDef): string {
  return JSON.stringify([
    def.kind,
    [...def.colors].sort(),
    def.kind === 'creature' ? def.power ?? 0 : null,
    def.kind === 'creature' ? def.toughness ?? 0 : null,
    def.kind === 'creature' ? [...def.abilities].sort() : [],
    def.typeKey ?? null,
    ...(def.kind === 'creature' && def.artifact ? ['artifact'] : []),
    def.type?.trim().toLocaleLowerCase() || null,
    def.name?.trim().toLocaleLowerCase() || null,
    ...(def.kind === 'planeswalker' ? ['loyalty', def.loyalty ?? 0] : []),
  ]);
}

export function cleanDef(def: TokenDef): TokenDef {
  const out: TokenDef = {
    kind: def.kind,
    colors: MANA_COLORS.filter((c) => def.colors.includes(c)),
    abilities: def.kind === 'creature' ? ABILITIES.filter((a) => def.abilities.includes(a)) : [],
  };
  if (def.kind === 'creature') {
    if (def.artifact) out.artifact = true;
    out.power = clampStat(def.power ?? 1);
    out.toughness = clampStat(def.toughness ?? 1);
  }
  if (def.kind === 'planeswalker') out.loyalty = clampStat(def.loyalty ?? 3);
  if (def.typeKey) out.typeKey = def.typeKey;
  else if (def.type?.trim()) out.type = def.type.trim().slice(0, 30);
  if (def.name?.trim()) out.name = def.name.trim().slice(0, 40);
  return out;
}

function clampStat(v: number): number {
  return Math.max(0, Math.min(99, Math.round(Number.isFinite(v) ? v : 0)));
}

// ---------- names ----------

export interface TokenWords {
  /** Resolves a translation key (types, abilities, colors). */
  tr: (key: string) => string;
}

export function typeLabel(def: TokenDef, w: TokenWords): string | undefined {
  if (def.typeKey) return w.tr(def.typeKey);
  return def.type?.trim() || undefined;
}

export function colorsLabel(def: TokenDef, w: TokenWords): string {
  return def.colors.length ? def.colors.map((c) => w.tr(`color.${c}`)).join('-') : w.tr('color.none');
}

export function statsLabel(def: TokenDef): string {
  return def.kind === 'creature' ? `${def.power ?? 0}/${def.toughness ?? 0}` : '';
}

/** Name suggestions from type, color, stats and abilities (most specific first, no duplicates). */
export function suggestNames(def: TokenDef, w: TokenWords): string[] {
  const type = typeLabel(def, w);
  const out: string[] = [];
  if (def.kind === 'planeswalker') {
    out.push(type ?? w.tr('tokenKind.planeswalker'));
    if (type) out.push(`${w.tr('tokenKind.planeswalker')} ${type}`);
  } else if (def.kind === 'artifact') {
    out.push(type ?? w.tr('tokenKind.artifact'));
    if (type) out.push(`${type} (${w.tr('tokenKind.artifact')})`);
  } else {
    const stats = statsLabel(def);
    const abil = def.abilities.map((a) => w.tr(`ability.${a}`));
    const kindWord = w.tr(def.artifact ? 'tokenKind.artifactCreature' : 'tokenKind.creature');
    const base = type ?? `${colorsLabel(def, w)} ${kindWord}`;
    if (abil.length) out.push(`${base} ${stats} · ${abil.join(', ')}`);
    out.push(`${base} ${stats}`);
    if (type) out.push(`${colorsLabel(def, w)} ${type} ${stats}`);
    out.push(`${stats} ${type ?? kindWord}`);
    if (type) out.push(type);
  }
  return [...new Set(out)];
}

export function displayName(def: TokenDef, w: TokenWords): string {
  return def.name?.trim() || suggestNames(def, w)[0]!;
}

// ---------- known tokens (learned on this device) ----------

export const TOKENS_KEY = 'mtglc:tokens:v1';
/** A token counts as used once it has been on the table this long (or when the game ends). */
export const TOKEN_REMEMBER_MS = 5 * 60 * 1000;

export interface KnownEntry {
  def: TokenDef;
  uses: number;
  lastUsed: number;
}

export interface TokenStore {
  version: 1;
  entries: Record<string, KnownEntry>;
  /** Token keys marked as favourites, in the user's order; missing = DEFAULT_FAVORITES. */
  favorites?: string[];
}

export function emptyTokenStore(): TokenStore {
  return { version: 1, entries: {} };
}

export function loadTokenStore(store: KeyValueStore): TokenStore {
  try {
    const v: unknown = JSON.parse(store.getItem(TOKENS_KEY) ?? 'null');
    if (v && typeof v === 'object' && (v as TokenStore).version === 1 && typeof (v as TokenStore).entries === 'object') {
      const entries: Record<string, KnownEntry> = {};
      for (const e of Object.values((v as TokenStore).entries)) {
        if (e && typeof e === 'object' && e.def && (e.def.kind === 'creature' || e.def.kind === 'artifact') && Array.isArray(e.def.colors)) {
          const def = cleanDef(e.def);
          entries[tokenKey(def)] = { def, uses: Number(e.uses) || 0, lastUsed: Number(e.lastUsed) || 0 };
        }
      }
      const out: TokenStore = { version: 1, entries };
      const fav = (v as TokenStore).favorites;
      if (Array.isArray(fav)) out.favorites = fav.filter((k): k is string => typeof k === 'string');
      return out;
    }
  } catch {
    /* ignore */
  }
  return emptyTokenStore();
}

export function saveTokenStore(store: KeyValueStore, s: TokenStore): void {
  try {
    store.setItem(TOKENS_KEY, JSON.stringify(s));
  } catch {
    /* ignore */
  }
}

/** Counts one use of a token (at most once per game, see dueTokenMemories). */
export function rememberToken(s: TokenStore, def: TokenDef, now: number): TokenStore {
  const clean = cleanDef(def);
  const key = tokenKey(clean);
  const prev = s.entries[key];
  return { ...s, entries: { ...s.entries, [key]: { def: clean, uses: (prev?.uses ?? 0) + 1, lastUsed: now } } };
}

export interface KnownToken {
  key: string;
  def: TokenDef;
  uses: number;
  builtin: boolean;
  /** Extra search words of a built-in token. */
  tags?: string[];
}

/** Built-in and learned tokens, most used first; unused built-ins keep their default order at the end. */
export function knownTokens(s: TokenStore): KnownToken[] {
  const list: (KnownToken & { lastUsed: number; order: number })[] = [];
  const seen = new Set<string>();
  BUILTIN_TOKENS.forEach((b, i) => {
    const key = tokenKey(b.def);
    seen.add(key);
    const e = s.entries[key];
    const tags = builtinTags(b);
    list.push({ key, def: b.def, uses: e?.uses ?? 0, lastUsed: e?.lastUsed ?? 0, builtin: true, order: i, ...(tags.length ? { tags } : {}) });
  });
  for (const [key, e] of Object.entries(s.entries)) {
    if (seen.has(key)) continue;
    list.push({ key, def: e.def, uses: e.uses, lastUsed: e.lastUsed, builtin: false, order: 1000 });
  }
  return list
    .sort((a, b) => b.uses - a.uses || b.lastUsed - a.lastUsed || a.order - b.order)
    .map(({ key, def, uses, builtin, tags }) => ({ key, def, uses, builtin, ...(tags ? { tags } : {}) }));
}

export function forgetToken(s: TokenStore, key: string): TokenStore {
  const entries = { ...s.entries };
  delete entries[key];
  return { ...s, entries };
}

// ---------- favourites ----------

export function favoriteKeys(s: TokenStore): string[] {
  if (s.favorites) return s.favorites;
  return DEFAULT_FAVORITES.map((id) => BUILTIN_TOKENS.find((b) => b.id === id)).filter((b) => b !== undefined).map((b) => tokenKey(b.def));
}

export function toggleFavorite(s: TokenStore, def: TokenDef): TokenStore {
  const key = tokenKey(cleanDef(def));
  const fav = favoriteKeys(s);
  const favorites = fav.includes(key) ? fav.filter((k) => k !== key) : [...fav, key];
  // a favourite that is not built in must stay known even if it was never used
  const entries = s.entries[key] || BUILTIN_TOKENS.some((b) => tokenKey(b.def) === key) ? s.entries : { ...s.entries, [key]: { def: cleanDef(def), uses: 0, lastUsed: 0 } };
  return { ...s, entries, favorites };
}

/** Favourite tokens in favourite order (unknown keys skipped). */
export function favoriteTokens(s: TokenStore): KnownToken[] {
  const all = knownTokens(s);
  return favoriteKeys(s).map((k) => all.find((t) => t.key === k)).filter((t) => t !== undefined);
}

/** Search over name, type, colours, kind, abilities and stats; every word must match. */
export function searchTokens(list: KnownToken[], query: string, w: TokenWords): KnownToken[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return list;
  return list.filter((t) => {
    const d = t.def;
    const hay = [
      displayName(d, w),
      typeLabel(d, w) ?? '',
      colorsLabel(d, w),
      w.tr(`tokenKind.${d.kind}`),
      d.kind === 'creature' && d.artifact ? w.tr('tokenKind.artifact') : '',
      statsLabel(d),
      d.kind === 'planeswalker' ? `${w.tr('tokens.loyalty')} ${d.loyalty ?? 0}` : '',
      ...d.abilities.map((a) => w.tr(`ability.${a}`)),
      ...(t.tags ?? []),
    ]
      .join(' ')
      .toLocaleLowerCase();
    return words.every((x) => hay.includes(x));
  });
}
