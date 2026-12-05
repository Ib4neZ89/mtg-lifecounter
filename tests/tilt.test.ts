import { describe, expect, it } from 'vitest';
import { holdRotation } from '../src/ui/tilt';

describe('holdRotation', () => {
  it('upright portrait faces the bottom edge', () => {
    expect(holdRotation(80, 0, 0, false, null)).toBe(0);
  });
  it('held upside down faces the top edge', () => {
    expect(holdRotation(-80, 0, 0, false, null)).toBe(180);
  });
  it('right edge down faces the right side, left edge down the left side', () => {
    expect(holdRotation(0, 70, 0, false, null)).toBe(270);
    expect(holdRotation(0, -70, 0, false, null)).toBe(90);
  });
  it('flat on the table keeps the seat rotation', () => {
    expect(holdRotation(5, -8, 0, false, null)).toBeNull();
  });
  it('screen in landscape: device turned counter-clockwise and held upright faces the bottom', () => {
    // top edge points left, the left device edge is down: gamma -90 territory
    expect(holdRotation(0, -75, 90, false, null)).toBe(0);
  });
  it('a turned app view shifts the result by 90°', () => {
    expect(holdRotation(80, 0, 0, true, null)).toBe(270);
  });
  it('near the diagonal the current edge is kept', () => {
    expect(holdRotation(35, 40, 0, false, 0)).toBe(0);
    expect(holdRotation(35, 40, 0, false, 270)).toBe(270);
  });
});
