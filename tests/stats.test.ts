import { describe, expect, it } from 'vitest';
import {
  addCounter,
  alivePlayers,
  changeValue,
  declareWin,
  eliminate,
  gameResult,
  isGameOver,
  newGame,
  placeOf,
  QUICK_REVIVE_MS,
  quickReviveUntil,
  revive,
  setEliminator,
  setProtected,
  undo,
} from '../src/model/game';
import { computeStats, emptyStats, mergeStats, parseStats, recordFromGame, syncGame } from '../src/model/stats';
import { LIFE, type GameState } from '../src/model/types';

const T0 = 1_000_000;
const names = (n: number) => Array.from({ length: n }, (_, i) => ({ name: ['Anna', 'Ben', 'Cem', 'Dana', 'Eli', 'Fe'][i]!, color: '#000' }));
const game = (n = 2, life = 20): GameState => newGame({ playerCount: n, startLife: life }, names(n), T0);
const place = (g: GameState, id: string) => placeOf(g, g.players.find((p) => p.id === id)!);

describe('automatic elimination', () => {
  it('at 0 life', () => {
    let g = game(3, 2);
    g = changeValue(g, 'p1', LIFE, -2, T0 + 1);
    expect(g.players[0]!.out).toMatchObject({ reason: 'auto', at: T0 + 1 });
    expect(g.history.map((e) => e.kind)).toEqual(['value', 'eliminate']);
  });

  it('only when crossing to 0, not for further changes while at or below 0', () => {
    let g = game(3, 1);
    g = setProtected(g, 'p1', true);
    g = changeValue(g, 'p1', LIFE, -2, T0);
    expect(g.players[0]!.out).toBeUndefined();
    g = setProtected(g, 'p1', false);
    g = changeValue(g, 'p1', LIFE, -1, T0 + 5000);
    expect(g.players[0]!.out).toBeUndefined();
  });

  it('at 10 poison', () => {
    let g = game(3);
    g = addCounter(g, 'p2', 'poison', T0);
    g = changeValue(g, 'p2', 'poison', 9, T0 + 1);
    expect(g.players[1]!.out).toBeUndefined();
    g = changeValue(g, 'p2', 'poison', 1, T0 + 2);
    expect(g.players[1]!.out?.reason).toBe('auto');
  });

  it('freezes the values of an eliminated player', () => {
    let g = changeValue(game(3, 1), 'p1', LIFE, -1, T0);
    expect(changeValue(g, 'p1', LIFE, -1, T0 + 100)).toBe(g);
  });

  it('not while protected', () => {
    let g = setProtected(game(2, 1), 'p1', true);
    g = changeValue(g, 'p1', LIFE, -1, T0);
    expect(g.players[0]!.out).toBeUndefined();
    expect(isGameOver(g)).toBe(false);
  });

  it('undo first reverts the elimination, then the life change', () => {
    let g = changeValue(game(3, 1), 'p1', LIFE, -1, T0);
    g = undo(g);
    expect(g.players[0]!.out).toBeUndefined();
    expect(g.players[0]!.life).toBe(0);
    g = undo(g);
    expect(g.players[0]!.life).toBe(1);
  });
});

describe('quick revive window', () => {
  it('is offered for 3 minutes', () => {
    const g = changeValue(game(3, 1), 'p1', LIFE, -1, T0);
    expect(quickReviveUntil(g, 'p1', T0 + 1000)).toBe(T0 + QUICK_REVIVE_MS);
    expect(quickReviveUntil(g, 'p1', T0 + QUICK_REVIVE_MS)).toBeUndefined();
  });

  it('ends with the next life or counter change of anyone', () => {
    let g = changeValue(game(3, 1), 'p1', LIFE, -1, T0);
    g = changeValue(g, 'p2', LIFE, -1, T0 + 2000);
    expect(quickReviveUntil(g, 'p1', T0 + 3000)).toBeUndefined();
  });

  it('revive brings the player back and is undoable', () => {
    let g = changeValue(game(3, 1), 'p1', LIFE, -1, T0);
    g = revive(g, 'p1', T0 + 10);
    expect(g.players[0]!.out).toBeUndefined();
    g = undo(g);
    expect(g.players[0]!.out?.reason).toBe('auto');
  });
});

describe('places and game end', () => {
  it('ranks by order of elimination', () => {
    let g = game(4);
    g = eliminate(g, 'p3', 'manual', T0 + 1);
    g = eliminate(g, 'p1', 'auto', T0 + 2);
    expect(isGameOver(g)).toBe(false);
    g = eliminate(g, 'p4', 'auto', T0 + 3, 'p2');
    expect(isGameOver(g)).toBe(true);
    expect(['p1', 'p2', 'p3', 'p4'].map((id) => place(g, id))).toEqual([3, 1, 4, 2]);
    expect(gameResult(g)).toMatchObject({ winnerId: 'p2', draw: false, endedAt: T0 + 3 });
  });

  it('declared win: the others share the next place, undo reopens', () => {
    let g = game(4);
    g = eliminate(g, 'p4', 'auto', T0 + 1);
    g = declareWin(g, 'p2', T0 + 2);
    expect(['p1', 'p2', 'p3', 'p4'].map((id) => place(g, id))).toEqual([2, 1, 2, 4]);
    expect(gameResult(g)?.winnerId).toBe('p2');
    g = undo(g);
    expect(alivePlayers(g).map((p) => p.id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('simultaneous last eliminations are a draw', () => {
    let g = game(3);
    g = eliminate(g, 'p1', 'auto', T0 + 1);
    g = eliminate(g, 'p2', 'auto', T0 + 2);
    g = eliminate(g, 'p3', 'auto', T0 + 2);
    expect(gameResult(g)).toMatchObject({ draw: true });
    expect(['p1', 'p2', 'p3'].map((id) => place(g, id))).toEqual([3, 1, 1]);
  });

  it('a single-player game never ends', () => {
    expect(isGameOver(game(1))).toBe(false);
  });

  it('eliminator can be set afterwards', () => {
    let g = eliminate(game(3), 'p1', 'auto', T0);
    g = setEliminator(g, 'p1', 'p3');
    expect(g.players[0]!.out?.by).toBe('p3');
    g = setEliminator(g, 'p1', undefined);
    expect(g.players[0]!.out?.by).toBeUndefined();
  });
});

describe('statistics', () => {
  function finished(winner: string, order: string[], n = 3, startedAt = T0): GameState {
    let g = newGame({ playerCount: n, startLife: 20 }, names(n), startedAt);
    order.forEach((id, i) => {
      g = eliminate(g, id, 'auto', startedAt + 100 + i, winner);
    });
    return g;
  }

  it('records a finished game with names, places and eliminators', () => {
    const r = recordFromGame(finished('p2', ['p1', 'p3']))!;
    expect(r.playerCount).toBe(3);
    expect(r.draw).toBe(false);
    expect(r.players).toEqual([
      { name: 'Anna', place: 3, reason: 'auto', by: 'Ben' },
      { name: 'Ben', place: 1 },
      { name: 'Cem', place: 2, reason: 'auto', by: 'Ben' },
    ]);
  });

  it('sync stores finished games and removes reopened ones', () => {
    let g = finished('p2', ['p1', 'p3']);
    let s = syncGame(emptyStats(), g);
    expect(s.games).toHaveLength(1);
    expect(syncGame(s, g)).toBe(s);
    g = revive(g, 'p3', T0 + 500);
    s = syncGame(s, g);
    expect(s.games).toHaveLength(0);
  });

  it('computes wins, losses, rates, places and who defeated whom by name', () => {
    let s = emptyStats();
    s = syncGame(s, finished('p2', ['p1', 'p3'], 3, T0));
    s = syncGame(s, finished('p1', ['p2', 'p3'], 3, T0 + 10_000));
    s = syncGame(s, finished('p2', ['p1'], 2, T0 + 20_000));
    const all = computeStats(s);
    const ben = all.find((x) => x.name === 'Ben')!;
    expect(ben).toMatchObject({ games: 3, wins: 2, losses: 1, draws: 0 });
    expect(ben.winRate).toBeCloseTo(2 / 3);
    expect(ben.places).toEqual({ 1: 2, 3: 1 });
    expect(ben.defeated).toEqual({ Anna: 2, Cem: 1 });
    expect(ben.defeatedBy).toEqual({ Anna: 1 });
    expect(all[0]!.name).toBe('Ben');
    const twoPlayer = computeStats(s, 2);
    expect(twoPlayer.map((x) => [x.name, x.games])).toEqual([
      ['Ben', 1],
      ['Anna', 1],
    ]);
  });

  it('treats names case-insensitively', () => {
    let s = syncGame(emptyStats(), finished('p1', ['p2'], 2));
    const g = newGame({ playerCount: 2, startLife: 20 }, [{ name: ' anna ', color: '#0' }, { name: 'BEN', color: '#0' }], T0 + 50_000);
    s = syncGame(s, eliminate(g, 'p1', 'auto', T0 + 50_100));
    expect(computeStats(s).find((x) => x.name.toLowerCase() === 'anna')).toMatchObject({ games: 2, wins: 1, losses: 1 });
  });

  it('draws count as draws, not wins', () => {
    let g = game(2);
    g = eliminate(g, 'p1', 'auto', T0 + 1);
    g = eliminate(g, 'p2', 'auto', T0 + 1);
    const st = computeStats(syncGame(emptyStats(), g));
    expect(st.every((x) => x.draws === 1 && x.wins === 0)).toBe(true);
  });

  it('export/import round trip merges without duplicates and rejects garbage', () => {
    const s = syncGame(emptyStats(), finished('p2', ['p1', 'p3']));
    const parsed = parseStats(JSON.stringify(s))!;
    expect(parsed).toEqual(s);
    expect(mergeStats(s, parsed).added).toBe(0);
    const other = syncGame(emptyStats(), finished('p1', ['p2'], 2, T0 + 99_000));
    const m = mergeStats(s, other);
    expect(m.added).toBe(1);
    expect(m.stats.games).toHaveLength(2);
    expect(parseStats('{"version":1,"games":[{"id":1}]}')).toBeNull();
    expect(parseStats('nope')).toBeNull();
  });
});
