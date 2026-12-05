/**
 * Which edge of the app view points down while someone holds the phone up to read it.
 * Input: DeviceOrientationEvent beta/gamma (W3C, degrees), the screen orientation angle and whether the app
 * turned its own view by 90° (fixed orientation). Output: the panel/sheet rotation that faces that person,
 * or null while the phone lies (nearly) flat — then the seat's rotation stays.
 */
export type Rot = 0 | 90 | 180 | 270;

const RAD = Math.PI / 180;
/** In-plane share of gravity needed before we react: sin(35°) ≈ 0.57. */
const MIN_TILT = 0.57;
/** The new edge must win by this factor over the other axis, so the view does not flicker near 45°. */
const DOMINANCE = 1.3;

/** Gravity direction in screen-plane coordinates of the app view (x right, y up), unit = g. */
export function downVector(beta: number, gamma: number, screenAngle: number, turned: boolean): { x: number; y: number } {
  // device frame: x to the right edge, y to the top edge
  const dx = Math.cos(beta * RAD) * Math.sin(gamma * RAD);
  const dy = -Math.sin(beta * RAD);
  // screen frame: the content is rotated by the screen angle (counter-clockwise device turn)
  const a = screenAngle * RAD;
  let x = dx * Math.cos(a) - dy * Math.sin(a);
  let y = dx * Math.sin(a) + dy * Math.cos(a);
  // the app view is turned 90° clockwise on screen when the orientation is fixed the other way
  if (turned) [x, y] = [-y, x];
  return { x, y };
}

export function holdRotation(beta: number, gamma: number, screenAngle: number, turned: boolean, current: Rot | null): Rot | null {
  const { x, y } = downVector(beta, gamma, screenAngle, turned);
  if (Math.hypot(x, y) < MIN_TILT) return null;
  const rotOf = (vx: number, vy: number): Rot =>
    Math.abs(vy) >= Math.abs(vx) ? (vy < 0 ? 0 : 180) : vx < 0 ? 90 : 270;
  const next = rotOf(x, y);
  if (current === null || next === current) return next;
  // keep the current edge unless the new one clearly dominates
  const strong = Math.max(Math.abs(x), Math.abs(y));
  const weak = Math.min(Math.abs(x), Math.abs(y));
  return strong >= weak * DOMINANCE ? next : current;
}
