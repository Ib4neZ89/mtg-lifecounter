import { describe, expect, it } from 'vitest';
import { tableLayout } from '../src/ui/layout';

/** every grid cell is used exactly once */
function covers(n: number, landscape: boolean): boolean {
  const l = tableLayout(n, landscape);
  const used = new Set<string>();
  for (const seat of l.seats) {
    for (let r = seat.row; r < seat.row + seat.rowSpan; r++)
      for (let c = seat.col; c < seat.col + seat.colSpan; c++) {
        const k = `${r},${c}`;
        if (used.has(k)) return false;
        used.add(k);
      }
  }
  return used.size === l.rows * l.cols;
}

describe('table layouts', () => {
  for (let n = 1; n <= 6; n++) {
    it(`${n} players: one seat each, grid fully covered (portrait and landscape)`, () => {
      expect(tableLayout(n).seats).toHaveLength(n);
      expect(tableLayout(n, true).seats).toHaveLength(n);
      expect(covers(n, false)).toBe(true);
      expect(covers(n, true)).toBe(true);
    });
  }

  it('landscape: players only at the long sides, bottom facing up (0°), top upside down (180°)', () => {
    for (let n = 2; n <= 6; n++) {
      for (const seat of tableLayout(n, true).seats) {
        expect([0, 180]).toContain(seat.rot);
        expect(seat.rot === 0 ? seat.row === 2 : seat.row === 1).toBe(true);
      }
    }
    expect(tableLayout(3, true).seats.map((x) => [x.row, x.col, x.colSpan])).toEqual([
      [2, 1, 3],
      [2, 4, 3],
      [1, 1, 6],
    ]);
    expect(tableLayout(5, true).seats.map((x) => [x.row, x.col, x.colSpan])).toEqual([
      [2, 1, 2],
      [2, 3, 2],
      [2, 5, 2],
      [1, 4, 3],
      [1, 1, 3],
    ]);
  });
});
