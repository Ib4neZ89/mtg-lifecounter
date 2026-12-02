/** Seat of a player panel on a CSS grid; rot is the panel rotation in degrees (text "up" faces the player). */
export interface Seat {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  rot: 0 | 90 | 180 | 270;
}

export interface TableLayout {
  rows: number;
  cols: number;
  seats: Seat[];
}

const s = (row: number, col: number, rot: Seat['rot'], rowSpan = 1, colSpan = 1): Seat => ({ row, col, rowSpan, colSpan, rot });

/**
 * Players sit around the device, numbered clockwise starting at the bottom (or bottom-left).
 * Left column faces left (90°), right column faces right (270°), the top seat is upside down.
 */
export function tableLayout(count: number): TableLayout {
  switch (count) {
    case 1:
      return { rows: 1, cols: 1, seats: [s(1, 1, 0)] };
    case 2:
      return { rows: 2, cols: 1, seats: [s(2, 1, 0), s(1, 1, 180)] };
    case 3:
      return { rows: 3, cols: 2, seats: [s(3, 1, 0, 1, 2), s(1, 1, 90, 2), s(1, 2, 270, 2)] };
    case 4:
      return { rows: 2, cols: 2, seats: [s(2, 1, 90), s(1, 1, 90), s(1, 2, 270), s(2, 2, 270)] };
    case 5:
      return { rows: 3, cols: 2, seats: [s(3, 1, 0, 1, 2), s(2, 1, 90), s(1, 1, 90), s(1, 2, 270), s(2, 2, 270)] };
    default:
      return {
        rows: 3,
        cols: 2,
        seats: [s(3, 1, 90), s(2, 1, 90), s(1, 1, 90), s(1, 2, 270), s(2, 2, 270), s(3, 2, 270)],
      };
  }
}
