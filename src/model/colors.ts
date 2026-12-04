import type { CounterType } from './types';
import type { ManaColor } from './tokens';

/**
 * Colour of a feature (chip, label). The player's colour is the base ("theme"); a feature with a colour of its own
 * in Magic terms overrides it:
 * - tokens: their Magic colours (multicoloured = split), colourless creatures and artifacts grey
 * - poison and +1/+1 counters green, storm red, mana counters in their mana colour, colourless mana grey
 * - anything about death (elimination, lethal values) black
 * - everything else (energy, experience, loyalty, custom counters without a colour) follows the player
 */
export type FeatureColor = { kind: 'player' } | { kind: 'mana'; colors: ManaColor[] } | { kind: 'grey' } | { kind: 'death' };

const PLAYER: FeatureColor = { kind: 'player' };
const GREY: FeatureColor = { kind: 'grey' };
const mana = (...colors: ManaColor[]): FeatureColor => ({ kind: 'mana', colors });

const BY_COUNTER: Record<string, FeatureColor> = {
  poison: mana('G'),
  plus1: mana('G'),
  storm: mana('R'),
  manaW: mana('W'),
  manaU: mana('U'),
  manaB: mana('B'),
  manaR: mana('R'),
  manaG: mana('G'),
  manaC: GREY,
  treasure: GREY,
  tokens: GREY,
};

export type CustomColor = ManaColor | 'C' | 'death';

export function featureColor(type: CounterType | undefined): FeatureColor {
  if (!type) return PLAYER;
  if (type.token) return type.token.colors.length ? mana(...type.token.colors) : GREY;
  if (type.color) {
    if (type.color === 'C') return GREY;
    if (type.color === 'death') return { kind: 'death' };
    return mana(type.color);
  }
  return BY_COUNTER[type.id] ?? PLAYER;
}
