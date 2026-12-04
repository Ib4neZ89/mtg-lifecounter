import { describe, expect, it } from 'vitest';
import { featureColor } from '../src/model/colors';
import { BUILTIN_COUNTERS } from '../src/model/counters';
import { defineCustomCounter, defineTokenType, newGame } from '../src/model/game';
import { BUILTIN_TOKENS } from '../src/model/tokens';

const builtin = (id: string) => BUILTIN_COUNTERS.find((c) => c.id === id)!;
const tokenType = (id: string) => {
  const g = newGame({ playerCount: 2, startLife: 20 }, [], 0);
  const r = defineTokenType(g, BUILTIN_TOKENS.find((b) => b.id === id)!.def);
  return r.state.customTypes.find((c) => c.id === r.typeId)!;
};

describe('feature colours', () => {
  it('counters with a Magic colour override the player colour', () => {
    expect(featureColor(builtin('poison'))).toEqual({ kind: 'mana', colors: ['G'] });
    expect(featureColor(builtin('plus1'))).toEqual({ kind: 'mana', colors: ['G'] });
    expect(featureColor(builtin('storm'))).toEqual({ kind: 'mana', colors: ['R'] });
    expect(featureColor(builtin('manaU'))).toEqual({ kind: 'mana', colors: ['U'] });
    expect(featureColor(builtin('manaC'))).toEqual({ kind: 'grey' });
  });

  it('other counters follow the player', () => {
    for (const id of ['energy', 'experience', 'loyalty']) expect(featureColor(builtin(id))).toEqual({ kind: 'player' });
    expect(featureColor(undefined)).toEqual({ kind: 'player' });
  });

  it('tokens use their colours; multicoloured stays split; artifacts and colourless creatures are grey', () => {
    expect(featureColor(tokenType('goblin'))).toEqual({ kind: 'mana', colors: ['R'] });
    expect(featureColor(tokenType('treasure'))).toEqual({ kind: 'grey' });
    expect(featureColor(tokenType('thopter'))).toEqual({ kind: 'grey' });
    const g = newGame({ playerCount: 2, startLife: 20 }, [], 0);
    const r = defineTokenType(g, { kind: 'creature', colors: ['W', 'B'], power: 1, toughness: 1, abilities: ['lifelink'], type: 'Vampir' });
    expect(featureColor(r.state.customTypes.find((c) => c.id === r.typeId))).toEqual({ kind: 'mana', colors: ['W', 'B'] });
  });

  it('custom counters may pick a colour', () => {
    const g = newGame({ playerCount: 2, startLife: 20 }, [], 0);
    const a = defineCustomCounter(g, { name: 'Tod', symbol: '☠', start: 0, color: 'death' });
    expect(featureColor(a.state.customTypes[0])).toEqual({ kind: 'death' });
    const b = defineCustomCounter(g, { name: 'X', symbol: 'X', start: 0 });
    expect(featureColor(b.state.customTypes[0])).toEqual({ kind: 'player' });
  });
});
