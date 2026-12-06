import { describe, expect, it } from 'vitest';
import {
  addCounter,
  addInfo,
  addPlayer,
  canUndo,
  changeValue,
  defineCustomCounter,
  isDefeated,
  MERGE_WINDOW_MS,
  newGame,
  movePlayer,
  removeCounter,
  removePlayer,
  reorderCounters,
  restartGame,
  undo,
  updateCustomCounter,
} from '../src/model/game';
import { LIFE, type GameState } from '../src/model/types';
import { flipCoin, pickIndex, randomInt, rollDie } from '../src/model/random';
import { isGameState, loadGame, saveGame, type KeyValueStore } from '../src/model/storage';

const T0 = 1_000_000;

function game(players = 2, life = 20): GameState {
  return newGame({ playerCount: players, startLife: life }, [], T0);
}

describe('newGame', () => {
  it('creates the requested players with the start life', () => {
    const g = game(4, 40);
    expect(g.players).toHaveLength(4);
    expect(g.players.every((p) => p.life === 40)).toBe(true);
    expect(new Set(g.players.map((p) => p.id)).size).toBe(4);
  });

  it('clamps the player count to 1..6', () => {
    expect(game(0).players).toHaveLength(1);
    expect(game(9).players).toHaveLength(6);
  });

  it('uses given names and falls back for empty ones', () => {
    const g = newGame({ playerCount: 2, startLife: 20 }, [{ name: ' Anna ', color: '#000' }, { name: '  ', color: '#111' }], T0);
    expect(g.players[0]!.name).toBe('Anna');
    expect(g.players[1]!.name).toBe('P2');
  });

  it('restart keeps players and custom counters but resets values and history', () => {
    let g = game(2, 30);
    g = defineCustomCounter(g, { name: 'Rad', symbol: 'R', start: 0 }).state;
    g = changeValue(g, 'p1', LIFE, -5, T0);
    const r = restartGame(g, T0 + 10);
    expect(r.players[0]!.life).toBe(30);
    expect(r.history).toHaveLength(0);
    expect(r.customTypes).toHaveLength(1);
    expect(r.players.map((p) => p.name)).toEqual(g.players.map((p) => p.name));
  });
});

describe('changeValue and history merging', () => {
  it('merges rapid changes of the same value into one entry', () => {
    let g = game();
    g = changeValue(g, 'p1', LIFE, -1, T0);
    g = changeValue(g, 'p1', LIFE, -1, T0 + 500);
    g = changeValue(g, 'p1', LIFE, -1, T0 + 1000);
    expect(g.players[0]!.life).toBe(17);
    expect(g.history).toHaveLength(1);
    expect(g.history[0]).toMatchObject({ kind: 'value', from: 20, to: 17 });
  });

  it('starts a new entry after the merge window', () => {
    let g = game();
    g = changeValue(g, 'p1', LIFE, -1, T0);
    g = changeValue(g, 'p1', LIFE, -1, T0 + MERGE_WINDOW_MS + 1);
    expect(g.history).toHaveLength(2);
  });

  it('starts a new entry for another player or value', () => {
    let g = game();
    g = addCounter(g, 'p1', 'poison', T0);
    g = changeValue(g, 'p1', LIFE, -1, T0 + 10);
    g = changeValue(g, 'p2', LIFE, -1, T0 + 20);
    g = changeValue(g, 'p1', 'poison', 1, T0 + 30);
    expect(g.history.map((e) => e.kind)).toEqual(['counterAdd', 'value', 'value', 'value']);
  });

  it('drops an entry whose merged changes cancel out', () => {
    let g = game();
    g = changeValue(g, 'p1', LIFE, -2, T0);
    g = changeValue(g, 'p1', LIFE, 2, T0 + 100);
    expect(g.players[0]!.life).toBe(20);
    expect(g.history).toHaveLength(0);
  });

  it('allows negative life but respects counter minimums', () => {
    let g = game(2, 1);
    g = changeValue(g, 'p1', LIFE, -3, T0);
    expect(g.players[0]!.life).toBe(-2);
    g = addCounter(g, 'p1', 'poison', T0);
    g = changeValue(g, 'p1', 'poison', -1, T0 + 5000);
    expect(g.players[0]!.counters[0]!.value).toBe(0);
  });

  it('ignores unknown players and counters the player does not have', () => {
    const g = game();
    expect(changeValue(g, 'nope', LIFE, -1, T0)).toBe(g);
    expect(changeValue(g, 'p1', 'poison', 1, T0)).toBe(g);
  });
});

describe('counters', () => {
  it('adds a counter only once with its start value', () => {
    let g = game();
    g = addCounter(g, 'p1', 'energy', T0);
    g = addCounter(g, 'p1', 'energy', T0);
    expect(g.players[0]!.counters.map(({ typeId, value }) => ({ typeId, value }))).toEqual([{ typeId: 'energy', value: 0 }]);
  });

  it('rejects unknown counter types', () => {
    const g = game();
    expect(addCounter(g, 'p1', 'unknown', T0)).toBe(g);
  });

  it('defines custom counters with unique ids', () => {
    let g = game();
    const a = defineCustomCounter(g, { name: 'Rad', symbol: '', start: 3 });
    g = a.state;
    const b = defineCustomCounter(g, { name: '', symbol: 'X', start: 0, lethalAt: 5 });
    g = b.state;
    expect(a.typeId).not.toBe(b.typeId);
    expect(g.customTypes[0]).toMatchObject({ name: 'Rad', symbol: '●', start: 3, min: 0 });
    expect(g.customTypes[1]).toMatchObject({ symbol: 'X', lethalAt: 5 });
    g = addCounter(g, 'p2', a.typeId, T0);
    expect(g.players[1]!.counters[0]!.value).toBe(3);
  });

  it('custom counters may allow negative values', () => {
    let g = game();
    const r = defineCustomCounter(g, { name: 'Neg', symbol: 'N', start: 0, allowNegative: true });
    g = addCounter(r.state, 'p1', r.typeId, T0);
    g = changeValue(g, 'p1', r.typeId, -2, T0 + 10);
    expect(g.players[0]!.counters[0]!.value).toBe(-2);
  });
});

describe('undo', () => {
  it('reverts a merged value change in one step', () => {
    let g = game();
    g = changeValue(g, 'p1', LIFE, -1, T0);
    g = changeValue(g, 'p1', LIFE, -1, T0 + 100);
    g = undo(g);
    expect(g.players[0]!.life).toBe(20);
    expect(canUndo(g)).toBe(false);
  });

  it('undoes several steps in reverse order', () => {
    let g = game();
    g = changeValue(g, 'p1', LIFE, -3, T0);
    g = changeValue(g, 'p2', LIFE, -4, T0 + 10);
    g = undo(g);
    expect(g.players[1]!.life).toBe(20);
    expect(g.players[0]!.life).toBe(17);
    g = undo(g);
    expect(g.players[0]!.life).toBe(20);
  });

  it('restores a removed counter with its value and position', () => {
    let g = game();
    g = addCounter(g, 'p1', 'poison', T0);
    g = addCounter(g, 'p1', 'energy', T0 + 1);
    g = changeValue(g, 'p1', 'poison', 4, T0 + 2);
    g = removeCounter(g, 'p1', 'poison', T0 + 3);
    expect(g.players[0]!.counters.map((c) => c.typeId)).toEqual(['energy']);
    g = undo(g);
    expect(g.players[0]!.counters.map(({ typeId, value }) => ({ typeId, value }))).toEqual([
      { typeId: 'poison', value: 4 },
      { typeId: 'energy', value: 0 },
    ]);
  });

  it('removes an added counter', () => {
    let g = game();
    g = addCounter(g, 'p1', 'storm', T0);
    g = undo(g);
    expect(g.players[0]!.counters).toEqual([]);
  });

  it('skips info entries and keeps them', () => {
    let g = game();
    g = changeValue(g, 'p1', LIFE, -1, T0);
    g = addInfo(g, 'info.die', { sides: 20, result: 7 }, T0 + 10);
    g = undo(g);
    expect(g.players[0]!.life).toBe(20);
    expect(g.history.map((e) => e.kind)).toEqual(['info']);
    expect(canUndo(g)).toBe(false);
    expect(undo(g)).toBe(g);
  });

  it('a change after undo starts a fresh entry', () => {
    let g = game();
    g = changeValue(g, 'p1', LIFE, -1, T0);
    g = undo(g);
    g = changeValue(g, 'p1', LIFE, -1, T0 + 100);
    expect(g.history).toHaveLength(1);
    expect(g.history[0]).toMatchObject({ from: 20, to: 19 });
  });
});

describe('players during the game', () => {
  it('adds a player with the start life and keeps the others', () => {
    let g = game(2, 40);
    g = changeValue(g, 'p1', LIFE, -7, T0);
    g = addPlayer(g, { name: 'Neu', color: '#000' }, T0 + 10);
    expect(g.players.map((p) => p.life)).toEqual([33, 40, 40]);
    expect(g.players[2]).toMatchObject({ id: 'p3', name: 'Neu' });
    expect(g.settings.playerCount).toBe(3);
  });

  it('does not exceed 6 players', () => {
    const g = game(6);
    expect(addPlayer(g, { name: 'X', color: '#000' }, T0)).toBe(g);
  });

  it('removes a player but never the last one', () => {
    let g = game(2);
    g = removePlayer(g, 'p1', T0);
    expect(g.players.map((p) => p.id)).toEqual(['p2']);
    expect(g.settings.playerCount).toBe(1);
    expect(removePlayer(g, 'p2', T0)).toBe(g);
  });

  it('undo restores a removed player with values and position', () => {
    let g = game(3, 20);
    g = addCounter(g, 'p2', 'poison', T0);
    g = changeValue(g, 'p2', 'poison', 3, T0 + 1);
    g = changeValue(g, 'p2', LIFE, -5, T0 + 2);
    g = removePlayer(g, 'p2', T0 + 3);
    g = undo(g);
    expect(g.players.map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
    expect(g.players[1]).toMatchObject({ life: 15, counters: [{ typeId: 'poison', value: 3 }] });
    expect(g.settings.playerCount).toBe(3);
  });

  it('undo removes an added player', () => {
    let g = game(2);
    g = addPlayer(g, { name: 'Neu', color: '#000' }, T0);
    g = undo(g);
    expect(g.players).toHaveLength(2);
    expect(g.settings.playerCount).toBe(2);
  });

  it('new ids never collide with removed players that undo could restore', () => {
    let g = game(3);
    g = removePlayer(g, 'p3', T0);
    g = addPlayer(g, { name: 'Neu', color: '#000' }, T0 + 1);
    expect(g.players.map((p) => p.id)).toEqual(['p1', 'p2', 'p4']);
  });
});

describe('movePlayer', () => {
  const ids = (g: GameState) => g.players.map((p) => p.id);

  it('moves forward and shifts the others back', () => {
    const g = movePlayer(game(4), 'p1', 2, T0);
    expect(ids(g)).toEqual(['p2', 'p3', 'p1', 'p4']);
  });

  it('moves backward and shifts the others forward', () => {
    const g = movePlayer(game(4), 'p4', 0, T0);
    expect(ids(g)).toEqual(['p4', 'p1', 'p2', 'p3']);
  });

  it('keeps all values and clamps the target', () => {
    let g = changeValue(game(3, 20), 'p1', LIFE, -4, T0);
    g = movePlayer(g, 'p1', 99, T0 + 1);
    expect(ids(g)).toEqual(['p2', 'p3', 'p1']);
    expect(g.players[2]!.life).toBe(16);
  });

  it('is a no-op for the same seat or unknown players', () => {
    const g = game(3);
    expect(movePlayer(g, 'p2', 1, T0)).toBe(g);
    expect(movePlayer(g, 'nope', 0, T0)).toBe(g);
  });

  it('undo puts the player back', () => {
    let g = movePlayer(game(5), 'p2', 4, T0);
    g = undo(g);
    expect(ids(g)).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
  });
});

describe('isDefeated', () => {
  it('at 0 life or less', () => {
    let g = game(2, 1);
    expect(isDefeated(g, g.players[0]!)).toBe(false);
    g = changeValue(g, 'p1', LIFE, -1, T0);
    expect(isDefeated(g, g.players[0]!)).toBe(true);
  });

  it('at 10 poison', () => {
    let g = game();
    g = addCounter(g, 'p1', 'poison', T0);
    g = changeValue(g, 'p1', 'poison', 9, T0 + 1);
    expect(isDefeated(g, g.players[0]!)).toBe(false);
    g = changeValue(g, 'p1', 'poison', 1, T0 + 2);
    expect(isDefeated(g, g.players[0]!)).toBe(true);
  });
});

describe('random', () => {
  it('maps the rng onto the full range', () => {
    expect(rollDie(20, () => 0)).toBe(1);
    expect(rollDie(20, () => 0.999999)).toBe(20);
    expect(flipCoin(() => 0.1)).toBe('heads');
    expect(flipCoin(() => 0.9)).toBe('tails');
    expect(pickIndex(4, () => 0.5)).toBe(2);
  });

  it('crypto path stays within range and hits every face', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const r = rollDie(6);
      expect(r).toBeGreaterThanOrEqual(1);
      expect(r).toBeLessThanOrEqual(6);
      seen.add(r);
    }
    expect(seen.size).toBe(6);
  });

  it('rejects invalid ranges', () => {
    expect(() => randomInt(0)).toThrow(RangeError);
    expect(() => randomInt(1.5)).toThrow(RangeError);
  });
});

describe('storage', () => {
  function memStore(): KeyValueStore & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
  }

  it('round-trips a game', () => {
    const s = memStore();
    const g = changeValue(game(3, 40), 'p2', LIFE, -7, T0);
    expect(saveGame(s, g)).toBe(true);
    expect(loadGame(s)).toEqual(g);
  });

  it('returns null for missing, corrupt or foreign data', () => {
    const s = memStore();
    expect(loadGame(s)).toBeNull();
    s.data.set('mtglc:game:v1', '{not json');
    expect(loadGame(s)).toBeNull();
    s.data.set('mtglc:game:v1', JSON.stringify({ version: 2 }));
    expect(loadGame(s)).toBeNull();
    expect(isGameState(null)).toBe(false);
  });

  it('reports a failed write instead of throwing', () => {
    const s: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
    };
    expect(saveGame(s, game())).toBe(false);
  });
});

describe('reorderCounters', () => {
  const T = 1_000;
  const base = () => {
    let g = newGame({ playerCount: 2, startLife: 20 }, [{ name: 'A', color: '#f00' }, { name: 'B', color: '#00f' }], T);
    for (const id of ['poison', 'energy', 'experience']) g = addCounter(g, 'p1', id, T);
    return g;
  };
  const ids = (g: GameState) => g.players[0]!.counters.map((c) => c.typeId);

  it('applies the shown order without a history entry', () => {
    const g = base();
    const r = reorderCounters(g, 'p1', ['experience', 'poison', 'energy']);
    expect(ids(r)).toEqual(['experience', 'poison', 'energy']);
    expect(r.history.length).toBe(g.history.length);
  });

  it('keeps hidden counters (the big value) in their slot', () => {
    const r = reorderCounters(base(), 'p1', ['experience', 'poison']);
    expect(ids(r)).toEqual(['experience', 'energy', 'poison']);
  });

  it('ignores unknown ids and unchanged orders', () => {
    const g = base();
    expect(reorderCounters(g, 'p1', ['poison', 'energy', 'experience'])).toBe(g);
    expect(ids(reorderCounters(g, 'p1', ['storm', 'poison']))).toEqual(['poison', 'energy', 'experience']);
  });
});

describe('updateCustomCounter', () => {
  it('changes name, symbol and colour, keeps id and values', () => {
    const g = newGame({ playerCount: 2, startLife: 20 }, [], 0);
    const r = defineCustomCounter(g, { name: 'Rad', symbol: 'R', start: 2 });
    let s = addCounter(r.state, 'p1', r.typeId, 0);
    s = updateCustomCounter(s, r.typeId, { name: 'Rad2', symbol: 'Q', start: 2, allowNegative: true, color: 'U' });
    const t = s.customTypes.find((c) => c.id === r.typeId)!;
    expect(t).toMatchObject({ name: 'Rad2', symbol: 'Q', color: 'U', custom: true });
    expect(t.min).toBeUndefined();
    expect(s.players[0]!.counters.find((c) => c.typeId === r.typeId)!.value).toBe(2);
    expect(updateCustomCounter(s, 'poison', { name: 'x', symbol: 'x', start: 0 })).toBe(s);
  });
});
