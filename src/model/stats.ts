import { gameResult } from './game';
import type { KeyValueStore } from './storage';
import type { GameState, OutInfo } from './types';

export const STATS_KEY = 'mtglc:stats:v1';

export interface GameRecordPlayer {
  name: string;
  place: number;
  reason?: OutInfo['reason'];
  /** Name of the eliminator, if recorded. */
  by?: string;
}

export interface GameRecord {
  id: string;
  startedAt: number;
  endedAt: number;
  playerCount: number;
  draw: boolean;
  players: GameRecordPlayer[];
}

export interface StatsStore {
  version: 1;
  games: GameRecord[];
}

/** Players are identified by name, ignoring case and surrounding spaces. */
export function nameKey(name: string): string {
  return name.trim().toLocaleLowerCase();
}

export function emptyStats(): StatsStore {
  return { version: 1, games: [] };
}

function isRecord(v: unknown): v is GameRecord {
  if (!v || typeof v !== 'object') return false;
  const r = v as Partial<GameRecord>;
  return (
    typeof r.id === 'string' &&
    typeof r.startedAt === 'number' &&
    typeof r.endedAt === 'number' &&
    typeof r.playerCount === 'number' &&
    typeof r.draw === 'boolean' &&
    Array.isArray(r.players) &&
    r.players.length >= 2 &&
    r.players.every((p) => p && typeof p.name === 'string' && typeof p.place === 'number')
  );
}

export function parseStats(raw: string): StatsStore | null {
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== 'object') return null;
    const s = v as Partial<StatsStore>;
    if (s.version !== 1 || !Array.isArray(s.games) || !s.games.every(isRecord)) return null;
    return { version: 1, games: s.games };
  } catch {
    return null;
  }
}

export function loadStats(store: KeyValueStore): StatsStore {
  const raw = store.getItem(STATS_KEY);
  return (raw && parseStats(raw)) || emptyStats();
}

export function saveStats(store: KeyValueStore, stats: StatsStore): boolean {
  try {
    store.setItem(STATS_KEY, JSON.stringify(stats));
    return true;
  } catch {
    return false;
  }
}

/** Builds the record of a finished game, or null if the game is not over. */
export function recordFromGame(state: GameState): GameRecord | null {
  const result = gameResult(state);
  if (!result || !state.gameId) return null;
  const nameOf = (id: string | undefined) => state.players.find((p) => p.id === id)?.name;
  return {
    id: state.gameId,
    startedAt: state.startedAt,
    endedAt: result.endedAt,
    playerCount: state.players.length,
    draw: result.draw,
    players: state.players.map((p) => {
      const rp: GameRecordPlayer = { name: p.name, place: result.places.find((x) => x.playerId === p.id)!.place };
      if (p.out) {
        rp.reason = p.out.reason;
        const by = nameOf(p.out.by);
        if (by) rp.by = by;
      }
      return rp;
    }),
  };
}

/** Keeps the statistics in line with the current game: finished games are stored, reopened ones removed. */
export function syncGame(stats: StatsStore, state: GameState): StatsStore {
  if (!state.gameId) return stats;
  const record = recordFromGame(state);
  const others = stats.games.filter((g) => g.id !== state.gameId);
  const before = stats.games.find((g) => g.id === state.gameId);
  if (!record) return before ? { ...stats, games: others } : stats;
  if (before && JSON.stringify(before) === JSON.stringify(record)) return stats;
  return { ...stats, games: [...others, record].sort((a, b) => a.endedAt - b.endedAt) };
}

/** Adds games from an import; games already present (same id) are kept as they are. */
export function mergeStats(stats: StatsStore, incoming: StatsStore): { stats: StatsStore; added: number } {
  const ids = new Set(stats.games.map((g) => g.id));
  const fresh = incoming.games.filter((g) => !ids.has(g.id));
  return {
    stats: { ...stats, games: [...stats.games, ...fresh].sort((a, b) => a.endedAt - b.endedAt) },
    added: fresh.length,
  };
}

export interface PlayerStats {
  name: string;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  /** Wins / games, 0..1. */
  winRate: number;
  avgPlace: number;
  /** place -> count */
  places: Record<number, number>;
  /** victim name -> count */
  defeated: Record<string, number>;
  /** eliminator name -> count */
  defeatedBy: Record<string, number>;
}

/** Statistics per player (by name), optionally only for games with the given number of players. */
export function computeStats(stats: StatsStore, playerCount?: number): PlayerStats[] {
  const map = new Map<string, PlayerStats & { placeSum: number }>();
  const get = (name: string) => {
    const k = nameKey(name);
    let s = map.get(k);
    if (!s) {
      s = { name: name.trim(), games: 0, wins: 0, losses: 0, draws: 0, winRate: 0, avgPlace: 0, places: {}, defeated: {}, defeatedBy: {}, placeSum: 0 };
      map.set(k, s);
    }
    return s;
  };
  const games = stats.games.filter((g) => playerCount === undefined || g.playerCount === playerCount);
  for (const g of games) {
    for (const p of g.players) {
      const s = get(p.name);
      s.name = p.name.trim(); // latest spelling wins
      s.games++;
      s.placeSum += p.place;
      s.places[p.place] = (s.places[p.place] ?? 0) + 1;
      if (g.draw && p.place === 1) s.draws++;
      else if (p.place === 1) s.wins++;
      else s.losses++;
      if (p.by) {
        s.defeatedBy[p.by.trim()] = (s.defeatedBy[p.by.trim()] ?? 0) + 1;
        const killer = get(p.by);
        killer.defeated[p.name.trim()] = (killer.defeated[p.name.trim()] ?? 0) + 1;
      }
    }
  }
  return [...map.values()]
    .filter((s) => s.games > 0)
    .map(({ placeSum, ...s }) => ({ ...s, winRate: s.wins / s.games, avgPlace: placeSum / s.games }))
    .sort((a, b) => b.winRate - a.winRate || b.wins - a.wins || a.avgPlace - b.avgPlace || a.name.localeCompare(b.name));
}
