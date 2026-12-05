import type { KeyValueStore } from './storage';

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
] as const;
export type AbilityId = (typeof ABILITIES)[number];

export interface TokenDef {
  kind: 'creature' | 'artifact';
  colors: ManaColor[];
  power?: number;
  toughness?: number;
  abilities: AbilityId[];
  /** Built-in creature/artifact type as translation key (e.g. 'tokenType.vampire') … */
  typeKey?: string;
  /** … or a type typed by the user. */
  type?: string;
  /** Name chosen by the user; otherwise a suggestion is shown. */
  name?: string;
}

export interface BuiltinToken {
  id: string;
  def: TokenDef;
}

const creature = (colors: ManaColor[], p: number, t: number, typeKey: string, abilities: AbilityId[] = []): TokenDef => ({
  kind: 'creature',
  colors,
  power: p,
  toughness: t,
  abilities,
  typeKey,
});
const artifact = (typeKey: string): TokenDef => ({ kind: 'artifact', colors: [], abilities: [], typeKey });

/** Common tokens; the order is the default suggestion order before anything has been used. */
export const BUILTIN_TOKENS: readonly BuiltinToken[] = [
  { id: 'soldier', def: creature(['W'], 1, 1, 'tokenType.soldier') },
  { id: 'vampire', def: creature(['B'], 1, 1, 'tokenType.vampire', ['lifelink']) },
  { id: 'goblin', def: creature(['R'], 1, 1, 'tokenType.goblin') },
  { id: 'spirit', def: creature(['W'], 1, 1, 'tokenType.spirit', ['flying']) },
  { id: 'zombie', def: creature(['B'], 2, 2, 'tokenType.zombie') },
  { id: 'saproling', def: creature(['G'], 1, 1, 'tokenType.saproling') },
  { id: 'beast', def: creature(['G'], 3, 3, 'tokenType.beast') },
  { id: 'thopter', def: creature([], 1, 1, 'tokenType.thopter', ['flying']) },
  { id: 'angel', def: creature(['W'], 4, 4, 'tokenType.angel', ['flying']) },
  { id: 'dragon', def: creature(['R'], 4, 4, 'tokenType.dragon', ['flying']) },
  { id: 'treasure', def: artifact('tokenType.treasure') },
  { id: 'food', def: artifact('tokenType.food') },
  { id: 'blood', def: artifact('tokenType.blood') },
];

/** Normalized identity of a token definition (same stats, abilities, type and name = same token). */
export function tokenKey(def: TokenDef): string {
  return JSON.stringify([
    def.kind,
    [...def.colors].sort(),
    def.kind === 'creature' ? def.power ?? 0 : null,
    def.kind === 'creature' ? def.toughness ?? 0 : null,
    def.kind === 'creature' ? [...def.abilities].sort() : [],
    def.typeKey ?? null,
    def.type?.trim().toLocaleLowerCase() || null,
    def.name?.trim().toLocaleLowerCase() || null,
  ]);
}

export function cleanDef(def: TokenDef): TokenDef {
  const out: TokenDef = {
    kind: def.kind,
    colors: MANA_COLORS.filter((c) => def.colors.includes(c)),
    abilities: def.kind === 'creature' ? ABILITIES.filter((a) => def.abilities.includes(a)) : [],
  };
  if (def.kind === 'creature') {
    out.power = clampStat(def.power ?? 1);
    out.toughness = clampStat(def.toughness ?? 1);
  }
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
  if (def.kind === 'artifact') {
    out.push(type ?? w.tr('tokenKind.artifact'));
    if (type) out.push(`${type} (${w.tr('tokenKind.artifact')})`);
  } else {
    const stats = statsLabel(def);
    const abil = def.abilities.map((a) => w.tr(`ability.${a}`));
    const base = type ?? `${colorsLabel(def, w)} ${w.tr('tokenKind.creature')}`;
    if (abil.length) out.push(`${base} ${stats} · ${abil.join(', ')}`);
    out.push(`${base} ${stats}`);
    if (type) out.push(`${colorsLabel(def, w)} ${type} ${stats}`);
    out.push(`${stats} ${type ?? w.tr('tokenKind.creature')}`);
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
      return { version: 1, entries };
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

/**
 * Counts one use of each token, all with the same timestamp. Tokens remembered together (e.g. at game end)
 * then keep a stable order instead of depending on clock ticks between them.
 */
export function rememberTokens(s: TokenStore, defs: readonly TokenDef[], now: number): TokenStore {
  return defs.reduce((acc, d) => rememberToken(acc, d, now), s);
}

/**
 * Colors of a token that shares its built-in type with a preset but not its colors (e.g. a white-black vampire);
 * undefined otherwise. Used to tell such a variant apart from the preset in lists.
 */
export function variantColors(def: TokenDef, w: TokenWords): string | undefined {
  if (!def.typeKey || def.name?.trim()) return undefined;
  const preset = BUILTIN_TOKENS.find((b) => b.def.typeKey === def.typeKey);
  if (!preset) return undefined;
  const a = [...def.colors].sort().join('');
  const b = [...preset.def.colors].sort().join('');
  return a === b ? undefined : colorsLabel(def, w);
}

export interface KnownToken {
  key: string;
  def: TokenDef;
  uses: number;
  builtin: boolean;
}

/** Built-in and learned tokens, most used first; unused built-ins keep their default order at the end. */
export function knownTokens(s: TokenStore): KnownToken[] {
  const list: (KnownToken & { lastUsed: number; order: number })[] = [];
  const seen = new Set<string>();
  BUILTIN_TOKENS.forEach((b, i) => {
    const key = tokenKey(b.def);
    seen.add(key);
    const e = s.entries[key];
    list.push({ key, def: b.def, uses: e?.uses ?? 0, lastUsed: e?.lastUsed ?? 0, builtin: true, order: i });
  });
  for (const [key, e] of Object.entries(s.entries)) {
    if (seen.has(key)) continue;
    list.push({ key, def: e.def, uses: e.uses, lastUsed: e.lastUsed, builtin: false, order: 1000 });
  }
  return list
    .sort((a, b) => b.uses - a.uses || b.lastUsed - a.lastUsed || a.order - b.order)
    .map(({ key, def, uses, builtin }) => ({ key, def, uses, builtin }));
}

export function forgetToken(s: TokenStore, key: string): TokenStore {
  const entries = { ...s.entries };
  delete entries[key];
  return { ...s, entries };
}
