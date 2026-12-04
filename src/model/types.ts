/** Key of a tracked value on a player: 'life' or the id of a counter type. */
import type { TokenDef } from './tokens';

export type ValueKey = string;

export const LIFE: ValueKey = 'life';

export interface CounterType {
  id: string;
  /** Built-in counters carry a translation key; custom counters carry a literal name. */
  nameKey?: string;
  name?: string;
  /** Short symbol or emoji shown on the chip. */
  symbol: string;
  start: number;
  /** Optional lower bound (e.g. 0 for counters that cannot go negative). */
  min?: number;
  /** Reaching this value marks the player as defeated (e.g. poison 10). */
  lethalAt?: number;
  custom?: boolean;
  /** Set for token groups: the token definition; the counter value is the number of tokens. */
  token?: TokenDef;
  /** Colour chosen for a custom counter (otherwise it follows the player's colour). */
  color?: import('./colors').CustomColor;
  /** Not offered in the counter catalogue any more (kept so old saved games still work). */
  hidden?: boolean;
}

export interface Player {
  id: string;
  name: string;
  color: string;
  life: number;
  /** Values of the counters the player has added, in display order. */
  counters: { typeId: string; value: number; since?: number }[];
  /** An effect like "you can't lose the game" is active: no automatic elimination. */
  protected?: boolean;
  /** Set when the player is out of the game. */
  out?: OutInfo;
}

export interface OutInfo {
  at: number;
  /** auto = reached 0 life or a lethal counter; manual = conceded/eliminated by hand; altwin = another player declared a win. */
  reason: 'auto' | 'manual' | 'altwin';
  /** Player id of the eliminator, if known. */
  by?: string;
}

export type HistoryEntry =
  | {
      kind: 'value';
      id: number;
      t: number;
      playerId: string;
      key: ValueKey;
      from: number;
      to: number;
      /** Timestamp of the last change merged into this entry. */
      lastT: number;
    }
  | { kind: 'counterAdd'; id: number; t: number; playerId: string; typeId: string; index: number; value: number }
  | { kind: 'counterRemove'; id: number; t: number; playerId: string; typeId: string; index: number; value: number }
  | { kind: 'playerAdd'; id: number; t: number; playerId: string; name: string }
  | { kind: 'playerRemove'; id: number; t: number; playerId: string; name: string; index: number; player: Player }
  | { kind: 'playerMove'; id: number; t: number; playerId: string; from: number; to: number }
  | { kind: 'eliminate'; id: number; t: number; playerId: string; out: OutInfo }
  | { kind: 'revive'; id: number; t: number; playerId: string; out: OutInfo }
  | { kind: 'declareWin'; id: number; t: number; playerId: string; others: string[] }
  | { kind: 'info'; id: number; t: number; textKey: string; params: Record<string, string | number> };

export interface GameSettings {
  playerCount: number;
  startLife: number;
}

export interface GameState {
  version: 1;
  settings: GameSettings;
  players: Player[];
  customTypes: CounterType[];
  history: HistoryEntry[];
  nextHistoryId: number;
  startedAt: number;
  /** Identifies the game in the statistics. */
  gameId?: string;
  /** Token definitions already counted as used in this game (see dueTokenMemories). */
  rememberedTokens?: string[];
}
