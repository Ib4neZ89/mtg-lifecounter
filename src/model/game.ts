import { findCounterType } from './counters';
import { cleanDef, TOKEN_REMEMBER_MS, tokenKey, type TokenDef } from './tokens';
import { LIFE, type CounterType, type GameSettings, type GameState, type HistoryEntry, type OutInfo, type Player, type ValueKey } from './types';

export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 6;
export const START_LIFE_PRESETS = [20, 30, 40] as const;
/** Consecutive changes to the same value within this window form one history entry. */
export const MERGE_WINDOW_MS = 1500;
export const HISTORY_LIMIT = 500;

export const PLAYER_COLORS = ['#c0392b', '#2471a3', '#1e8449', '#b9770e', '#7d3c98', '#117a65'] as const;

export interface PlayerSetup {
  name: string;
  color: string;
}

export function defaultPlayerSetup(index: number, nameFor: (n: number) => string): PlayerSetup {
  return { name: nameFor(index + 1), color: PLAYER_COLORS[index % PLAYER_COLORS.length]! };
}

export function newGame(settings: GameSettings, setups: PlayerSetup[], now: number, previous?: GameState): GameState {
  const count = clamp(Math.round(settings.playerCount), MIN_PLAYERS, MAX_PLAYERS);
  const startLife = Math.round(settings.startLife);
  const players: Player[] = [];
  for (let i = 0; i < count; i++) {
    const s = setups[i];
    players.push({
      id: `p${i + 1}`,
      name: s?.name.trim() || `P${i + 1}`,
      color: s?.color ?? PLAYER_COLORS[i % PLAYER_COLORS.length]!,
      life: startLife,
      counters: [],
    });
  }
  return {
    version: 1,
    settings: { playerCount: count, startLife },
    players,
    // custom counter types survive a new game so they can be reused
    customTypes: previous ? previous.customTypes.map((c) => ({ ...c })) : [],
    history: [],
    nextHistoryId: 1,
    startedAt: now,
    gameId: `g${now.toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`,
  };
}

/** Restart with the same players, settings and custom counters. */
export function restartGame(state: GameState, now: number): GameState {
  return newGame(state.settings, state.players.map((p) => ({ name: p.name, color: p.color })), now, state);
}

export function getValue(player: Player, key: ValueKey): number | undefined {
  if (key === LIFE) return player.life;
  return player.counters.find((c) => c.typeId === key)?.value;
}

function setValue(player: Player, key: ValueKey, value: number): Player {
  if (key === LIFE) return { ...player, life: value };
  return { ...player, counters: player.counters.map((c) => (c.typeId === key ? { ...c, value } : c)) };
}

function updatePlayer(state: GameState, playerId: string, fn: (p: Player) => Player): Player[] {
  return state.players.map((p) => (p.id === playerId ? fn(p) : p));
}

function pushHistory(state: GameState, entry: HistoryEntry): HistoryEntry[] {
  const h = [...state.history, entry];
  return h.length > HISTORY_LIMIT ? h.slice(h.length - HISTORY_LIMIT) : h;
}

/**
 * Change life or a counter by delta. Changes to the same value of the same player
 * within MERGE_WINDOW_MS of the previous change are merged into one history entry.
 */
export function changeValue(state: GameState, playerId: string, key: ValueKey, delta: number, now: number): GameState {
  const player = state.players.find((p) => p.id === playerId);
  // an eliminated player's values are frozen (also stops a running hold-to-repeat)
  if (!player || player.out || delta === 0) return state;
  const current = getValue(player, key);
  if (current === undefined) return state;
  let next = current + delta;
  if (key !== LIFE) {
    const type = findCounterType(state, key);
    if (type?.min !== undefined) next = Math.max(type.min, next);
  }
  if (next === current) return state;
  const changed = applyValueChange(state, playerId, key, current, next, now);
  return autoEliminate(changed, player, key, current, next, now);
}

/** Reaching 0 life or a counter's lethal value eliminates the player (CR 704.5a/c), unless out already or protected. */
function autoEliminate(state: GameState, before: Player, key: ValueKey, from: number, to: number, now: number): GameState {
  if (before.out || before.protected) return state;
  let lethal = false;
  if (key === LIFE) lethal = from > 0 && to <= 0;
  else {
    const at = findCounterType(state, key)?.lethalAt;
    lethal = at !== undefined && from < at && to >= at;
  }
  return lethal ? eliminate(state, before.id, 'auto', now) : state;
}

function applyValueChange(state: GameState, playerId: string, key: ValueKey, current: number, next: number, now: number): GameState {
  const players = updatePlayer(state, playerId, (p) => setValue(p, key, next));
  const last = state.history[state.history.length - 1];
  if (last && last.kind === 'value' && last.playerId === playerId && last.key === key && now - last.lastT <= MERGE_WINDOW_MS) {
    const history = state.history.slice(0, -1);
    if (last.from === next) {
      // the merged change cancels out completely: drop the entry
      return { ...state, players, history };
    }
    return { ...state, players, history: [...history, { ...last, to: next, lastT: now }] };
  }
  const entry: HistoryEntry = { kind: 'value', id: state.nextHistoryId, t: now, lastT: now, playerId, key, from: current, to: next };
  return { ...state, players, history: pushHistory(state, entry), nextHistoryId: state.nextHistoryId + 1 };
}

export function addCounter(state: GameState, playerId: string, typeId: string, now: number): GameState {
  const player = state.players.find((p) => p.id === playerId);
  const type = findCounterType(state, typeId);
  if (!player || !type || player.counters.some((c) => c.typeId === typeId)) return state;
  const index = player.counters.length;
  const players = updatePlayer(state, playerId, (p) => ({ ...p, counters: [...p.counters, { typeId, value: type.start, since: now }] }));
  const entry: HistoryEntry = { kind: 'counterAdd', id: state.nextHistoryId, t: now, playerId, typeId, index, value: type.start };
  return { ...state, players, history: pushHistory(state, entry), nextHistoryId: state.nextHistoryId + 1 };
}

export function removeCounter(state: GameState, playerId: string, typeId: string, now: number): GameState {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return state;
  const index = player.counters.findIndex((c) => c.typeId === typeId);
  if (index < 0) return state;
  const value = player.counters[index]!.value;
  const players = updatePlayer(state, playerId, (p) => ({ ...p, counters: p.counters.filter((c) => c.typeId !== typeId) }));
  const entry: HistoryEntry = { kind: 'counterRemove', id: state.nextHistoryId, t: now, playerId, typeId, index, value };
  return { ...state, players, history: pushHistory(state, entry), nextHistoryId: state.nextHistoryId + 1 };
}

/**
 * New order for a player's counter tiles (drag and drop). `visibleOrder` lists the tiles as shown; counters not in
 * the list (e.g. the one currently shown as the big value) keep their slot. Pure layout: no history entry.
 */
export function reorderCounters(state: GameState, playerId: string, visibleOrder: string[]): GameState {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return state;
  const shown = new Set(visibleOrder);
  const queue = visibleOrder.map((id) => player.counters.find((c) => c.typeId === id)).filter((c) => c !== undefined);
  if (queue.length !== player.counters.filter((c) => shown.has(c.typeId)).length) return state;
  const counters = player.counters.map((c) => (shown.has(c.typeId) ? queue.shift()! : c));
  if (counters.every((c, i) => c === player.counters[i])) return state;
  return { ...state, players: updatePlayer(state, playerId, (p) => ({ ...p, counters })) };
}

export interface CustomCounterInput {
  name: string;
  symbol: string;
  start: number;
  lethalAt?: number;
  allowNegative?: boolean;
  color?: CounterType['color'];
}

/** Defines a new custom counter type and returns the state and the new type id. */
export function defineCustomCounter(state: GameState, input: CustomCounterInput): { state: GameState; typeId: string } {
  let n = state.customTypes.length + 1;
  while (state.customTypes.some((c) => c.id === `custom${n}`)) n++;
  const type: CounterType = {
    id: `custom${n}`,
    name: input.name.trim() || `#${n}`,
    symbol: input.symbol.trim() || '●',
    start: Math.round(input.start) || 0,
    custom: true,
  };
  if (!input.allowNegative) type.min = Math.min(0, type.start);
  if (input.lethalAt !== undefined && Number.isFinite(input.lethalAt)) type.lethalAt = Math.round(input.lethalAt);
  if (input.color) type.color = input.color;
  return { state: { ...state, customTypes: [...state.customTypes, type] }, typeId: type.id };
}

/** Changes a custom counter's definition in place; current values stay as they are. */
export function updateCustomCounter(state: GameState, typeId: string, input: CustomCounterInput): GameState {
  const old = state.customTypes.find((c) => c.id === typeId);
  if (!old || !old.custom || old.token) return state;
  const type: CounterType = {
    id: old.id,
    name: input.name.trim() || old.name || old.id,
    symbol: input.symbol.trim() || '●',
    start: Math.round(input.start) || 0,
    custom: true,
  };
  if (!input.allowNegative) type.min = Math.min(0, type.start);
  if (input.lethalAt !== undefined && Number.isFinite(input.lethalAt)) type.lethalAt = Math.round(input.lethalAt);
  if (input.color) type.color = input.color;
  return { ...state, customTypes: state.customTypes.map((c) => (c.id === typeId ? type : c)) };
}

export function renamePlayer(state: GameState, playerId: string, name: string, color?: string): GameState {
  const trimmed = name.trim();
  return {
    ...state,
    players: updatePlayer(state, playerId, (p) => ({ ...p, name: trimmed || p.name, color: color ?? p.color })),
  };
}

/** Next free player id; also avoids ids of removed players that undo could restore. */
function nextPlayerId(state: GameState): string {
  let max = 0;
  const seen = (id: string) => {
    const n = Number.parseInt(id.replace(/^p/, ''), 10);
    if (Number.isFinite(n)) max = Math.max(max, n);
  };
  state.players.forEach((p) => seen(p.id));
  state.history.forEach((e) => {
    if (e.kind === 'playerRemove' || e.kind === 'playerAdd') seen(e.playerId);
  });
  return `p${max + 1}`;
}

/** Adds a player during the game with the game's start life; others keep their state. */
export function addPlayer(state: GameState, setup: PlayerSetup, now: number): GameState {
  if (state.players.length >= MAX_PLAYERS) return state;
  const id = nextPlayerId(state);
  const player: Player = {
    id,
    name: setup.name.trim() || id.toUpperCase(),
    color: setup.color,
    life: state.settings.startLife,
    counters: [],
  };
  const players = [...state.players, player];
  const entry: HistoryEntry = { kind: 'playerAdd', id: state.nextHistoryId, t: now, playerId: id, name: player.name };
  return {
    ...state,
    players,
    settings: { ...state.settings, playerCount: players.length },
    history: pushHistory(state, entry),
    nextHistoryId: state.nextHistoryId + 1,
  };
}

/** Removes a player during the game (at least one stays); undo restores them with all values. */
export function removePlayer(state: GameState, playerId: string, now: number): GameState {
  if (state.players.length <= MIN_PLAYERS) return state;
  const index = state.players.findIndex((p) => p.id === playerId);
  if (index < 0) return state;
  const player = state.players[index]!;
  const players = state.players.filter((p) => p.id !== playerId);
  const entry: HistoryEntry = { kind: 'playerRemove', id: state.nextHistoryId, t: now, playerId, name: player.name, index, player };
  return {
    ...state,
    players,
    settings: { ...state.settings, playerCount: players.length },
    history: pushHistory(state, entry),
    nextHistoryId: state.nextHistoryId + 1,
  };
}

/** Moves a player to another seat; the players in between shift by one (like apps on a home screen). */
export function movePlayer(state: GameState, playerId: string, toIndex: number, now: number): GameState {
  const from = state.players.findIndex((p) => p.id === playerId);
  if (from < 0) return state;
  const to = Math.min(Math.max(0, Math.round(toIndex)), state.players.length - 1);
  if (to === from) return state;
  const players = [...state.players];
  const [p] = players.splice(from, 1);
  players.splice(to, 0, p!);
  const entry: HistoryEntry = { kind: 'playerMove', id: state.nextHistoryId, t: now, playerId, from, to };
  return { ...state, players, history: pushHistory(state, entry), nextHistoryId: state.nextHistoryId + 1 };
}

// ---------- elimination, protection, winner ----------

export function isOut(p: Player): boolean {
  return !!p.out;
}

export function alivePlayers(state: GameState): Player[] {
  return state.players.filter((p) => !p.out);
}

export function eliminate(state: GameState, playerId: string, reason: OutInfo['reason'], now: number, by?: string): GameState {
  const player = state.players.find((p) => p.id === playerId);
  if (!player || player.out) return state;
  const out: OutInfo = { at: now, reason };
  if (by && by !== playerId) out.by = by;
  const players = updatePlayer(state, playerId, (p) => ({ ...p, out }));
  const entry: HistoryEntry = { kind: 'eliminate', id: state.nextHistoryId, t: now, playerId, out };
  return { ...state, players, history: pushHistory(state, entry), nextHistoryId: state.nextHistoryId + 1 };
}

export function revive(state: GameState, playerId: string, now: number): GameState {
  const player = state.players.find((p) => p.id === playerId);
  if (!player?.out) return state;
  const out = player.out;
  const players = updatePlayer(state, playerId, (p) => {
    const { out: _drop, ...rest } = p;
    return rest;
  });
  const entry: HistoryEntry = { kind: 'revive', id: state.nextHistoryId, t: now, playerId, out };
  return { ...state, players, history: pushHistory(state, entry), nextHistoryId: state.nextHistoryId + 1 };
}

/** Records who eliminated the player (or clears it); not part of the undo history. */
export function setEliminator(state: GameState, playerId: string, by: string | undefined): GameState {
  return {
    ...state,
    players: updatePlayer(state, playerId, (p) => {
      if (!p.out) return p;
      const out: OutInfo = { at: p.out.at, reason: p.out.reason };
      if (by && by !== playerId) out.by = by;
      return { ...p, out };
    }),
  };
}

export function setProtected(state: GameState, playerId: string, on: boolean): GameState {
  return { ...state, players: updatePlayer(state, playerId, (p) => ({ ...p, protected: on })) };
}

/** Alternative win: all other remaining players are out at the same moment and share the next place. */
export function declareWin(state: GameState, playerId: string, now: number): GameState {
  const winner = state.players.find((p) => p.id === playerId);
  if (!winner || winner.out) return state;
  const others = state.players.filter((p) => p.id !== playerId && !p.out).map((p) => p.id);
  if (others.length === 0) return state;
  const out: OutInfo = { at: now, reason: 'altwin', by: playerId };
  const players = state.players.map((p) => (others.includes(p.id) ? { ...p, out } : p));
  const entry: HistoryEntry = { kind: 'declareWin', id: state.nextHistoryId, t: now, playerId, others };
  return { ...state, players, history: pushHistory(state, entry), nextHistoryId: state.nextHistoryId + 1 };
}

/**
 * Place of a player: alive players share place 1 when the game is over; an eliminated player's place is
 * 1 + players still alive + players eliminated after them (simultaneous eliminations share the better place).
 */
export function placeOf(state: GameState, player: Player): number {
  if (!player.out) return 1;
  const at = player.out.at;
  const alive = state.players.filter((p) => !p.out).length;
  const later = state.players.filter((p) => p.out && p.out.at > at).length;
  return 1 + alive + later;
}

export function isGameOver(state: GameState): boolean {
  return state.players.length >= 2 && alivePlayers(state).length <= 1;
}

export interface GameResult {
  winnerId?: string;
  draw: boolean;
  endedAt: number;
  places: { playerId: string; place: number }[];
}

export function gameResult(state: GameState): GameResult | null {
  if (!isGameOver(state)) return null;
  const alive = alivePlayers(state);
  const endedAt = Math.max(...state.players.map((p) => p.out?.at ?? 0));
  const places = state.players.map((p) => ({ playerId: p.id, place: placeOf(state, p) }));
  if (alive.length === 1) return { winnerId: alive[0]!.id, draw: false, endedAt, places };
  return { draw: true, endedAt, places };
}

export const QUICK_REVIVE_MS = 3 * 60 * 1000;

/**
 * The quick "undo" on an eliminated player's field is offered for 3 minutes after the elimination,
 * or until any life/counter value changes afterwards. Returns the expiry time, or undefined.
 */
export function quickReviveUntil(state: GameState, playerId: string, now: number): number | undefined {
  const player = state.players.find((p) => p.id === playerId);
  if (!player?.out) return undefined;
  for (let i = state.history.length - 1; i >= 0; i--) {
    const e = state.history[i]!;
    if (e.kind === 'value') return undefined;
    const hit = (e.kind === 'eliminate' && e.playerId === playerId) || (e.kind === 'declareWin' && e.others.includes(playerId));
    if (hit) {
      const until = e.t + QUICK_REVIVE_MS;
      return now < until ? until : undefined;
    }
  }
  return undefined;
}

// ---------- tokens ----------

/** Returns the counter type for a token definition, creating it if needed (same definition = same type). */
export function defineTokenType(state: GameState, def: TokenDef): { state: GameState; typeId: string } {
  const clean = cleanDef(def);
  const key = tokenKey(clean);
  const existing = state.customTypes.find((c) => c.token && tokenKey(c.token) === key);
  if (existing) return { state, typeId: existing.id };
  let n = 1;
  while (state.customTypes.some((c) => c.id === `tok${n}`)) n++;
  // a planeswalker tile counts loyalty and starts at its printed loyalty
  const start = clean.kind === 'planeswalker' ? clean.loyalty ?? 0 : 1;
  const type: CounterType = { id: `tok${n}`, symbol: '◆', start, min: 0, custom: true, token: clean };
  return { state: { ...state, customTypes: [...state.customTypes, type] }, typeId: type.id };
}

/** Changes the definition of an existing token group in place (count and position stay). */
export function updateTokenType(state: GameState, typeId: string, def: TokenDef): GameState {
  if (!state.customTypes.some((c) => c.id === typeId && c.token)) return state;
  const clean = cleanDef(def);
  return { ...state, customTypes: state.customTypes.map((c) => (c.id === typeId ? { ...c, token: clean } : c)) };
}

/**
 * Adds a token group with one token to the player (or +1 if the player already has this token).
 * A planeswalker the player already controls stays unchanged (one tile per planeswalker; legend rule).
 */
export function addToken(state: GameState, playerId: string, def: TokenDef, now: number): { state: GameState; typeId: string } {
  const r = defineTokenType(state, def);
  const player = r.state.players.find((p) => p.id === playerId);
  if (!player) return { state, typeId: r.typeId };
  if (player.counters.some((c) => c.typeId === r.typeId)) {
    if (r.state.customTypes.find((c) => c.id === r.typeId)?.token?.kind === 'planeswalker') return { state: r.state, typeId: r.typeId };
    return { state: changeValue(r.state, playerId, r.typeId, 1, now), typeId: r.typeId };
  }
  return { state: addCounter(r.state, playerId, r.typeId, now), typeId: r.typeId };
}

/**
 * Token definitions that count as "used" now: on the table for TOKEN_REMEMBER_MS, or still there when the game ends.
 * Each definition is counted at most once per game; the returned state remembers which ones were counted.
 */
export function dueTokenMemories(state: GameState, now: number): { state: GameState; defs: TokenDef[] } {
  const done = new Set(state.rememberedTokens ?? []);
  const over = isGameOver(state);
  const defs: TokenDef[] = [];
  for (const p of state.players) {
    for (const c of p.counters) {
      const type = findCounterType(state, c.typeId);
      if (!type?.token) continue;
      const key = tokenKey(type.token);
      if (done.has(key)) continue;
      const since = c.since ?? state.startedAt;
      if (over || now - since >= TOKEN_REMEMBER_MS) {
        done.add(key);
        defs.push(type.token);
      }
    }
  }
  if (defs.length === 0) return { state, defs };
  return { state: { ...state, rememberedTokens: [...done] }, defs };
}

/** Suggests a color not used by the current players. */
export function freeColor(state: GameState): string {
  return PLAYER_COLORS.find((c) => !state.players.some((p) => p.color === c)) ?? PLAYER_COLORS[state.players.length % PLAYER_COLORS.length]!;
}

export function addInfo(state: GameState, textKey: string, params: Record<string, string | number>, now: number): GameState {
  const entry: HistoryEntry = { kind: 'info', id: state.nextHistoryId, t: now, textKey, params };
  return { ...state, history: pushHistory(state, entry), nextHistoryId: state.nextHistoryId + 1 };
}

export function canUndo(state: GameState): boolean {
  return state.history.some((e) => e.kind !== 'info');
}

/** Reverts the most recent undoable entry; info entries above it are kept. */
export function undo(state: GameState): GameState {
  let idx = state.history.length - 1;
  while (idx >= 0 && state.history[idx]!.kind === 'info') idx--;
  if (idx < 0) return state;
  const e = state.history[idx]!;
  const history = [...state.history.slice(0, idx), ...state.history.slice(idx + 1)];
  let players = state.players;
  switch (e.kind) {
    case 'value':
      players = updatePlayer(state, e.playerId, (p) => setValue(p, e.key, e.from));
      break;
    case 'counterAdd':
      players = updatePlayer(state, e.playerId, (p) => ({ ...p, counters: p.counters.filter((c) => c.typeId !== e.typeId) }));
      break;
    case 'counterRemove':
      players = updatePlayer(state, e.playerId, (p) => {
        const counters = p.counters.filter((c) => c.typeId !== e.typeId);
        counters.splice(Math.min(e.index, counters.length), 0, { typeId: e.typeId, value: e.value });
        return { ...p, counters };
      });
      break;
    case 'playerAdd':
      players = state.players.filter((p) => p.id !== e.playerId);
      break;
    case 'playerRemove': {
      const rest = state.players.filter((p) => p.id !== e.playerId);
      rest.splice(Math.min(e.index, rest.length), 0, e.player);
      players = rest;
      break;
    }
    case 'playerMove': {
      const rest = state.players.filter((p) => p.id !== e.playerId);
      const moved = state.players.find((p) => p.id === e.playerId);
      if (moved) rest.splice(Math.min(e.from, rest.length), 0, moved);
      players = rest;
      break;
    }
    case 'eliminate':
      players = updatePlayer(state, e.playerId, (p) => {
        const { out: _drop, ...rest } = p;
        return rest;
      });
      break;
    case 'revive':
      players = updatePlayer(state, e.playerId, (p) => ({ ...p, out: e.out }));
      break;
    case 'declareWin':
      players = state.players.map((p) => {
        if (!e.others.includes(p.id)) return p;
        const { out: _drop, ...rest } = p;
        return rest;
      });
      break;
    case 'info':
      break;
  }
  return { ...state, players, history, settings: { ...state.settings, playerCount: players.length } };
}

/** A player is marked defeated at 0 life or less, or when a counter reaches its lethal value. */
export function isDefeated(state: GameState, player: Player): boolean {
  if (player.life <= 0) return true;
  return player.counters.some((c) => {
    const t = findCounterType(state, c.typeId);
    return t?.lethalAt !== undefined && c.value >= t.lethalAt;
  });
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}
