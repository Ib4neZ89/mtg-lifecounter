import { allCounterTypes, findCounterType } from '../model/counters';
import {
  addCounter,
  addInfo,
  addPlayer,
  canUndo,
  changeValue,
  declareWin,
  defaultPlayerSetup,
  defineCustomCounter,
  addToken,
  updateTokenType,
  updateCustomCounter,
  dueTokenMemories,
  eliminate,
  freeColor,
  gameResult,
  getValue,
  isDefeated,
  MAX_PLAYERS,
  MERGE_WINDOW_MS,
  MIN_PLAYERS,
  movePlayer,
  newGame,
  placeOf,
  PLAYER_COLORS,
  quickReviveUntil,
  removeCounter,
  removePlayer,
  renamePlayer,
  reorderCounters,
  restartGame,
  revive,
  setEliminator,
  setProtected,
  START_LIFE_PRESETS,
  undo,
  type PlayerSetup,
} from '../model/game';
import { DICE, flipCoin, pickIndex, rollDie } from '../model/random';
import { loadGame, loadPrefs, saveGame, savePrefs, type AppIconPref, type OrientationPref, type ViewPref, type Prefs } from '../model/storage';
import { APP_ICONS, appIconPreview, applyAppIcon } from './appIcon';
import { holdRotation, type Rot } from './tilt';
import {
  ABILITIES,
  BUILTIN_TOKENS,
  cleanDef,
  colorsLabel,
  displayName,
  favoriteKeys,
  favoriteTokens,
  searchTokens,
  toggleFavorite,
  tokenKey,
  emptyTokenStore,
  forgetToken,
  knownTokens,
  loadTokenStore,
  MANA_COLORS,
  rememberToken,
  saveTokenStore,
  statsLabel,
  suggestNames,
  type ManaColor,
  type TokenDef,
  type TokenStore,
  type TokenWords,
} from '../model/tokens';
import { featureColor, type CustomColor, type FeatureColor } from '../model/colors';
import { computeStats, emptyStats, loadStats, mergeStats, parseStats, saveStats, syncGame, type StatsStore } from '../model/stats';
import { LIFE, type CounterType, type GameState, type HistoryEntry, type Player, type ValueKey } from '../model/types';
import { detectLang, getLang, isTKey, setLang, t, type Lang, type TKey } from '../i18n';
import { tableLayout } from './layout';
import { counterIcon, icon, tokenIcon, type IconName } from './icons';

const HOLD_DELAY_MS = 450;
const HOLD_REPEAT_MS = 110;

let state: GameState;
/** Which value each player's panel shows large (life or a counter id). UI-only, not persisted. */
const activeKey = new Map<string, ValueKey>();
/** Visible running delta per "player|key", cleared after the merge window. */
const pending = new Map<string, { delta: number; timer: number }>();
let structureSig = '';
/** Active "move player" interaction: preview order while dragging. */
let moving: { playerId: string; order: string[] } | null = null;

function viewPlayers(): Player[] {
  if (!moving) return state.players;
  return moving.order.map((id) => state.players.find((p) => p.id === id)).filter((p): p is Player => !!p);
}
let storageWarned = false;
let stats: StatsStore = emptyStats();
/** Game id whose game-over card the user closed. */
let overDismissed: string | undefined;
let refreshTimer = 0;
let tokenStore: TokenStore = emptyTokenStore();
/** Search text in the token tab (kept while the sheet redraws). */
let tokenQuery = '';
const words: TokenWords = { tr: (k) => (isTKey(k) ? t(k) : k) };

const root = document.getElementById('app')!;
/** The table lives in its own host so re-rendering it never removes open windows (which live in root). */
const tableHost = document.createElement('div');
tableHost.className = 'table-host';
root.append(tableHost);
let prefs: Prefs = {};

// ---------- orientation ----------

function deviceLandscape(): boolean {
  return window.innerWidth > window.innerHeight;
}

function orientationPref(): OrientationPref {
  return prefs.orientation ?? 'auto';
}

/** Layout orientation: follows the device unless the user fixed it in the menu. */
function layoutLandscape(): boolean {
  const o = orientationPref();
  return o === 'auto' ? deviceLandscape() : o === 'landscape';
}

/** If the fixed orientation differs from how the device is held, the whole view is turned by 90°. */
function applyOrientation(): void {
  const turn = layoutLandscape() !== deviceLandscape();
  root.classList.toggle('turned', turn);
  root.style.setProperty('--app-w', `${turn ? window.innerHeight : window.innerWidth}px`);
  root.style.setProperty('--app-h', `${turn ? window.innerWidth : window.innerHeight}px`);
}

function setOrientation(o: OrientationPref): void {
  prefs = { ...prefs, orientation: o };
  savePrefs(localStorage, prefs);
  applyOrientation();
  render();
}

window.addEventListener('resize', () => {
  applyOrientation();
  render();
});

// ---------- helpers ----------

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function button(cls: string, text: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

function counterName(type: CounterType): string {
  if (type.token) return displayName(type.token, words);
  if (type.nameKey && isTKey(type.nameKey)) return t(type.nameKey);
  return type.name ?? type.id;
}

function keyLabel(key: ValueKey): string {
  if (key === LIFE) return t('life');
  const type = findCounterType(state, key);
  return type ? counterName(type) : key;
}

function fmtDelta(d: number): string {
  return d > 0 ? `+${d}` : `−${Math.abs(d)}`;
}

function playerName(id: string): string {
  const current = state.players.find((p) => p.id === id);
  if (current) return current.name;
  // removed players: take the name from the history
  for (let i = state.history.length - 1; i >= 0; i--) {
    const e = state.history[i]!;
    if ((e.kind === 'playerRemove' || e.kind === 'playerAdd') && e.playerId === id) return e.name;
  }
  return id;
}

function now(): number {
  return Date.now();
}

// ---------- state ----------

function commit(next: GameState): void {
  if (next === state) return;
  state = next;
  rememberDueTokens();
  const synced = syncGame(stats, state);
  if (synced !== stats) {
    stats = synced;
    saveStats(localStorage, stats);
  }
  if (!saveGame(localStorage, state) && !storageWarned) {
    storageWarned = true;
    toast(t('storage.failed'));
  }
  render();
}

/** Counts tokens as used (5 min on the table or at game end) and moves them up in the suggestions. */
function rememberDueTokens(): void {
  const r = dueTokenMemories(state, now());
  if (r.defs.length === 0) return;
  state = r.state;
  for (const d of r.defs) tokenStore = rememberToken(tokenStore, d, now());
  saveTokenStore(localStorage, tokenStore);
}

function applyDelta(playerId: string, key: ValueKey, delta: number): void {
  const before = state;
  commit(changeValue(state, playerId, key, delta, now()));
  if (state === before) return;
  const id = `${playerId}|${key}`;
  const p = pending.get(id);
  if (p) clearTimeout(p.timer);
  const delta2 = (p?.delta ?? 0) + delta;
  const timer = window.setTimeout(() => {
    pending.delete(id);
    render();
  }, MERGE_WINDOW_MS);
  pending.set(id, { delta: delta2, timer });
  if (navigator.vibrate) navigator.vibrate(8);
  render();
}

function clearPending(): void {
  pending.forEach((p) => clearTimeout(p.timer));
  pending.clear();
}

// ---------- table ----------

function signature(): string {
  // a counter shown large may disappear (removed, undone): fall back to life
  for (const p of state.players) {
    const k = activeKey.get(p.id);
    if (k !== undefined && k !== LIFE && !p.counters.some((c) => c.typeId === k)) activeKey.delete(p.id);
  }
  return JSON.stringify([
    getLang(),
    viewPlayers().map((p) => [p.id, p.name, p.color, p.counters.map((c) => c.typeId), activeKey.get(p.id) ?? LIFE, p.protected ?? false, p.out ?? null]),
    state.players.length,
    moving?.playerId ?? null,
    layoutLandscape(),
    bigSeats().join(''),
    // edited tokens / own counters change names, symbols and colours on the panel
    state.customTypes,
  ]);
}

function render(): void {
  const sig = signature();
  if (sig !== structureSig) {
    structureSig = sig;
    buildTable();
  }
  updateValues();
  renderGameOver();
  scheduleRefresh();
}

/** Re-render when a quick-undo button expires. */
function scheduleRefresh(): void {
  clearTimeout(refreshTimer);
  const t0 = now();
  const next = Math.min(...state.players.map((p) => quickReviveUntil(state, p.id, t0) ?? Infinity));
  if (Number.isFinite(next)) refreshTimer = window.setTimeout(render, next - t0 + 50);
}

function renderGameOver(): void {
  const existing = document.querySelector('.game-over');
  const result = gameResult(state);
  if (!result || overDismissed === state.gameId) {
    existing?.remove();
    if (!result) overDismissed = undefined;
    return;
  }
  if (existing && existing.getAttribute('data-sig') === JSON.stringify(result)) return;
  existing?.remove();
  const card = el('div', 'game-over');
  card.setAttribute('data-sig', JSON.stringify(result));
  const title = result.draw ? t('over.draw') : t('over.winner', { player: playerName(result.winnerId!) });
  const trophy = el('div', 'game-over-ico');
  trophy.append(icon(result.draw ? 'stats' : 'win', 34));
  card.append(trophy);
  card.append(
    el('div', 'game-over-title', title),
    button('primary', t('over.restart'), () => {
      clearPending();
      activeKey.clear();
      commit(restartGame(state, now()));
    }),
    button('menu-item', t('out.undo'), () => {
      // bring back the player(s) eliminated last (a declared win puts several out at once)
      const last = Math.max(...state.players.map((p) => p.out?.at ?? -Infinity));
      let next = state;
      for (const p of state.players) if (p.out && p.out.at === last) next = revive(next, p.id, now());
      commit(next);
    }),
    button('menu-item', t('over.stats'), () => openStats()),
    button('menu-item', t('over.close'), () => {
      overDismissed = state.gameId;
      render();
    }),
  );
  root.append(card);
}

function viewPref(): ViewPref {
  return prefs.view ?? 'auto';
}

function setView(v: ViewPref): void {
  prefs = { ...prefs, view: v };
  savePrefs(localStorage, prefs);
  render();
}

/** Tablet or larger screen: its shorter side has at least 600 CSS px (phones stay below). */
function largeDevice(): boolean {
  return Math.min(window.screen.width, window.screen.height) >= 600;
}

/** Large view (tablet, request 26.12.): life and the chosen counter each get their own big tile. Switchable in the settings. */
function largeView(): boolean {
  const v = viewPref();
  return v === 'auto' ? largeDevice() : v === 'large';
}

function bigSeats(): boolean[] {
  const big = largeView();
  return tableLayout(viewPlayers().length, layoutLandscape()).seats.map(() => big);
}

function buildTable(): void {
  const players = viewPlayers();
  const layout = tableLayout(players.length, layoutLandscape());
  const big = bigSeats();
  const table = el('div', moving ? 'table is-moving' : 'table');
  table.style.gridTemplateRows = `repeat(${layout.rows}, 1fr)`;
  table.style.gridTemplateColumns = `repeat(${layout.cols}, 1fr)`;
  players.forEach((player, i) => {
    const seat = layout.seats[i]!;
    const cell = el('div', 'seat');
    cell.dataset.index = String(i);
    cell.style.gridRow = `${seat.row} / span ${seat.rowSpan}`;
    cell.style.gridColumn = `${seat.col} / span ${seat.colSpan}`;
    const panel = big[i] ? buildBigPanel(player, seat.rot) : buildPanel(player, seat.rot);
    cell.append(panel);
    table.append(cell);
  });
  const hub = button(state.players.length === 1 ? 'hub solo' : 'hub', '', openMenu);
  hub.append(icon('menu', 24));
  hub.setAttribute('aria-label', t('menu.title'));
  table.append(hub);
  tableHost.replaceChildren(table);
}

function buildPanel(player: Player, rot: number): HTMLElement {
  const key = activeKey.get(player.id) ?? LIFE;
  const panel = el('div', `panel rot${rot}${moving?.playerId === player.id ? ' lifted' : ''}${player.out ? ' is-out' : ''}`);
  panel.dataset.player = player.id;
  panel.style.setProperty('--player', player.color);

  const [plus, minus] = zones(player.id, key);

  const head = el('div', 'panel-head');
  const name = namePill(player, rot);
  head.append(name, el('span', 'defeated', t('defeated')));

  const center = el('div', 'value-box');
  center.append(valueLabel(player, rot, key), valueWrap(key));

  // counter tiles (portrait cards) on the other half of the panel
  const chips = el('div', 'chips');
  const add = button('chip chip-add', '', () => openCounters(player.id, rot));
  add.append(el('span', 'chip-sym', '＋'), el('span', 'chip-name', t('tile.add')));
  add.setAttribute('aria-label', t('counters.available'));
  bindTileGestures(add, player.id, false);
  // first in the row so it stays reachable when the row scrolls
  chips.append(add);
  if (key !== LIFE) chips.append(chip(player.id, LIFE, '♥'));
  for (const c of player.counters) {
    const type = findCounterType(state, c.typeId);
    if (!type || c.typeId === key) continue;
    chips.append(chip(player.id, c.typeId, type.token ? tokenChipLabel(type.token) : type.symbol));
  }

  panel.append(plus, minus, head, center, chips);
  if (player.out) panel.append(outBox(player));
  return panel;
}

/** Label above a big value: icon and name of the counter (empty for life on phones). */
function valueLabel(player: Player, rot: number, key: ValueKey, showLife = false): HTMLElement {
  const label = el('div', 'value-label');
  if (key === LIFE) {
    if (showLife) {
      label.append(icon('life', 18), el('span', '', keyLabel(LIFE)));
      label.classList.add('pill');
    }
    return label;
  }
  const type = findCounterType(state, key);
  const ic = type?.token ? tokenIcon(type.token.kind, type.token.typeKey) : counterIcon(key);
  if (ic) label.append(icon(ic, 18));
  else label.append(`${type?.symbol ?? ''} `);
  label.append(el('span', '', keyLabel(key)));
  label.classList.add('pill');
  paint(label, featureColor(type));
  // tokens and own counters can be edited from the focused value
  if (type?.custom) {
    const edit = button('value-edit', '', () => (type.token ? openTokenEditor(player.id, rot, type.token, type.id) : openCustomCounter(player.id, rot, render, type)));
    edit.append(icon('edit', 18));
    edit.setAttribute('aria-label', t('edit.label'));
    label.append(edit);
  }
  return label;
}

function valueWrap(key: ValueKey): HTMLElement {
  const value = el('div', 'value');
  value.dataset.value = key;
  const wrap = el('div', 'value-wrap');
  wrap.append(value, el('div', 'delta'));
  return wrap;
}

/** +/− tap zones: upper half adds, lower half subtracts; holding repeats. */
function zones(playerId: string, key: ValueKey): [HTMLElement, HTMLElement] {
  const plus = el('div', 'zone zone-plus');
  const minus = el('div', 'zone zone-minus');
  plus.append(el('span', 'zone-hint', '+'));
  minus.append(el('span', 'zone-hint', '−'));
  bindHold(plus, () => applyDelta(playerId, key, +1));
  bindHold(minus, () => applyDelta(playerId, key, -1));
  return [plus, minus];
}

/** Counter last shown big next to life on a large seat, so it stays there when life is chosen again. */
const lastFocus = new Map<string, ValueKey>();

/**
 * Large seat (tablet, design choice 25.12.): life always visible as a big tile, the chosen counter as a second
 * big tile beside it, each with + in its upper and − in its lower half; all other tiles in a row below.
 */
function buildBigPanel(player: Player, rot: number): HTMLElement {
  const key = activeKey.get(player.id) ?? LIFE;
  const has = (k: ValueKey | undefined) => k !== undefined && k !== LIFE && player.counters.some((c) => c.typeId === k);
  let focus: ValueKey | undefined = key !== LIFE ? key : lastFocus.get(player.id);
  if (!has(focus)) focus = player.counters[0]?.typeId;
  if (focus !== undefined) lastFocus.set(player.id, focus);

  const panel = el('div', `panel big rot${rot}${moving?.playerId === player.id ? ' lifted' : ''}${player.out ? ' is-out' : ''}`);
  panel.dataset.player = player.id;
  panel.style.setProperty('--player', player.color);

  const head = el('div', 'panel-head');
  head.append(namePill(player, rot), el('span', 'defeated', t('defeated')));

  // life always on the left half; the right half stays reserved for a counter (request 26.12.)
  const row = el('div', 'big-row');
  for (const k of [LIFE, focus]) {
    if (k === undefined) {
      const empty = button('big-box big-empty', '', () => openCounters(player.id, rot));
      empty.append(el('span', 'big-empty-sym', '＋'), el('span', 'big-empty-name', t('big.pick')));
      empty.setAttribute('aria-label', t('counters.available'));
      row.append(empty);
      continue;
    }
    const box = el('div', 'big-box value-box');
    box.dataset.key = k;
    box.append(...zones(player.id, k), valueLabel(player, rot, k, true), valueWrap(k));
    row.append(box);
  }

  const chips = el('div', 'chips');
  const add = button('chip chip-add', '', () => openCounters(player.id, rot));
  add.append(el('span', 'chip-sym', '＋'), el('span', 'chip-name', t('tile.add')));
  add.setAttribute('aria-label', t('counters.available'));
  bindTileGestures(add, player.id, false);
  chips.append(add);
  for (const c of player.counters) {
    const type = findCounterType(state, c.typeId);
    if (!type || c.typeId === focus) continue;
    chips.append(chip(player.id, c.typeId, type.token ? tokenChipLabel(type.token) : type.symbol));
  }

  panel.append(head, row, chips);
  if (player.out) panel.append(outBox(player));
  return panel;
}

/** Shown on an eliminated player's field: place, quick undo, who defeated them. */
function outBox(player: Player): HTMLElement {
  const box = el('div', 'out-box');
  const title = el('div', 'out-title');
  title.append(icon('death', 20), el('span', '', t('out.title')));
  box.append(title, el('div', 'out-place'));
  const undoBtn = button('out-undo', `↶ ${t('out.undo')}`, () => commit(revive(state, player.id, now())));
  box.append(undoBtn);
  if (player.out && player.out.reason !== 'altwin') {
    box.append(el('div', 'out-by-label', t('out.by')));
    const chips = el('div', 'out-by');
    for (const o of state.players) {
      if (o.id === player.id) continue;
      const b = button(player.out.by === o.id ? 'by-chip on' : 'by-chip', o.name, () =>
        commit(setEliminator(state, player.id, player.out?.by === o.id ? undefined : o.id)),
      );
      b.style.borderColor = o.color;
      chips.append(b);
    }
    box.append(chips);
  }
  return box;
}

const LONG_PRESS_MS = 500;

/** Name pill: tap = edit name/color, long press = player menu (move, delete, edit). */
function namePill(player: Player, rot: number): HTMLButtonElement {
  const b = el('button', 'name');
  if (player.protected) b.append(icon('protect', 15));
  b.append(el('span', '', player.name));
  b.type = 'button';
  let timer = 0;
  let long = false;
  const cancel = () => clearTimeout(timer);
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    long = false;
    timer = window.setTimeout(() => {
      long = true;
      if (navigator.vibrate) navigator.vibrate(20);
      openPlayerMenu(player.id, rot);
    }, LONG_PRESS_MS);
  });
  b.addEventListener('pointerup', cancel);
  b.addEventListener('pointercancel', cancel);
  b.addEventListener('pointerleave', cancel);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  b.addEventListener('click', () => {
    if (long) return;
    openRename(player.id, rot);
  });
  return b;
}

function openPlayerMenu(playerId: string, rot: number): void {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return;
  openSheet(
    player.name,
    rot,
    (body, close) => {
      body.append(section(t('pm.status')));
      if (player.out) {
        body.append(
          card({
            icon: 'revive',
            title: t('player.revive'),
            sub: t('out.place', { place: placeOf(state, player) }),
            onClick: () => (close(), commit(revive(state, playerId, now()))),
          }),
        );
      } else {
        const protectCard = card({
          icon: 'protect',
          title: t('pm.protect'),
          sub: t('pm.protectSub'),
          onClick: () => (close(), commit(setProtected(state, playerId, !player.protected))),
        });
        const sw = el('span', player.protected ? 'switch on' : 'switch');
        sw.setAttribute('role', 'switch');
        sw.setAttribute('aria-checked', String(!!player.protected));
        protectCard.append(sw);
        body.append(
          protectCard,
          card({ icon: 'concede', title: t('player.concede'), onClick: () => (close(), commit(eliminate(state, playerId, 'manual', now()))) }),
          card({
            icon: 'win',
            title: t('player.declareWin'),
            disabled: state.players.filter((p) => !p.out && p.id !== playerId).length === 0,
            onClick: () => {
              if (!confirm(t('confirm.declareWin', { player: player.name }))) return;
              close();
              commit(declareWin(state, playerId, now()));
            },
          }),
        );
      }
      body.append(
        section(t('pm.seat')),
        card({ icon: 'move', title: t('player.move'), sub: t('pm.moveSub'), disabled: state.players.length < 2, onClick: () => (close(), startMove(playerId)) }),
        card({ icon: 'edit', title: t('player.edit'), onClick: () => (close(), openRename(playerId, rot)) }),
        card({
          icon: 'remove',
          title: t('player.delete'),
          danger: true,
          disabled: state.players.length <= MIN_PLAYERS,
          onClick: () => {
            if (!confirm(t('remove.confirm', { player: player.name }))) return;
            close();
            activeKey.delete(playerId);
            commit(removePlayer(state, playerId, now()));
          },
        }),
        footBtn(t('menu.back'), close),
      );
    },
    { subtitle: player.out ? t('out.title') : t('pm.sub'), dot: player.color },
  );
}

function seatIndexAt(x: number, y: number): number | undefined {
  for (const e of document.elementsFromPoint(x, y)) {
    if (e instanceof HTMLElement && e.classList.contains('seat') && e.dataset.index !== undefined) return Number(e.dataset.index);
  }
  return undefined;
}

function startMove(playerId: string): void {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return;
  moving = { playerId, order: state.players.map((p) => p.id) };
  render();

  // a full-screen layer receives the drag, so rebuilding the table below never breaks pointer capture
  const layer = el('div', 'move-layer');
  const hint = el('div', 'move-hint', t('move.hint'));
  const cancelBtn = button('move-cancel', t('move.cancel'), () => finish(false));
  cancelBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  const ghost = el('div', 'ghost', player.name);
  ghost.style.background = player.color;
  ghost.hidden = true;
  layer.append(hint, cancelBtn, ghost);
  root.append(layer);

  let dragging = false;
  const finish = (apply: boolean) => {
    const target = moving ? moving.order.indexOf(playerId) : -1;
    moving = null;
    layer.remove();
    if (apply && target >= 0) commit(movePlayer(state, playerId, target, now()));
    structureSig = '';
    render();
  };
  layer.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    layer.setPointerCapture(e.pointerId);
    dragging = true;
    hint.hidden = true;
    ghost.hidden = false;
    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;
  });
  layer.addEventListener('pointermove', (e) => {
    if (!dragging || !moving) return;
    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;
    const target = seatIndexAt(e.clientX, e.clientY);
    const current = moving.order.indexOf(playerId);
    if (target === undefined || target === current) return;
    const order = moving.order.filter((id) => id !== playerId);
    order.splice(target, 0, playerId);
    moving = { playerId, order };
    render();
  });
  layer.addEventListener('pointerup', () => {
    if (dragging) finish(true);
  });
  layer.addEventListener('pointercancel', () => finish(false));
}

/** Paints an element in a feature colour (player colour = no override). */
function paint(e: HTMLElement, fc: FeatureColor): void {
  e.classList.remove('fc', 'light');
  e.style.removeProperty('--fc-bg');
  if (fc.kind === 'player') return;
  let bg: string;
  if (fc.kind === 'grey') bg = 'var(--mana-C)';
  else if (fc.kind === 'death') bg = 'var(--death)';
  else if (fc.colors.length === 1) bg = `var(--mana-${fc.colors[0]})`;
  else {
    const step = 100 / fc.colors.length;
    bg = `linear-gradient(90deg, ${fc.colors.map((c, i) => `var(--mana-${c}) ${i * step}% ${(i + 1) * step}%`).join(', ')})`;
  }
  e.classList.add('fc');
  if (fc.kind === 'mana' && fc.colors.length === 1 && fc.colors[0] === 'W') e.classList.add('light');
  e.style.setProperty('--fc-bg', bg);
}

/** Short chip label: "1/1 Vamp" for creatures, "Scha" style abbreviation for artifacts. */
function tokenChipLabel(def: TokenDef): string {
  const name = displayName(def, words);
  const type = def.typeKey ? words.tr(def.typeKey) : def.type?.trim();
  const full = def.name?.trim() || type || name;
  const short = full.length <= 8 ? full : `${full.slice(0, 7)}.`;
  return def.kind === 'creature' ? `${statsLabel(def)} ${short}` : short;
}

function chip(playerId: string, key: ValueKey, symbol: string): HTMLButtonElement {
  const b = button('chip', '', () => {
    activeKey.set(playerId, key);
    render();
  });
  b.dataset.key = key;
  b.setAttribute('aria-label', keyLabel(key));
  const type = key === LIFE ? undefined : findCounterType(state, key);
  if (type) paint(b, featureColor(type));
  const sym = el('span', 'chip-sym');
  const ic = key === LIFE ? 'life' : type?.token ? tokenIcon(type.token.kind, type.token.typeKey) : counterIcon(key);
  if (ic) sym.append(icon(ic, 24));
  else sym.textContent = symbol;
  // tokens: the label carries power/toughness and name; other counters: their name
  const name = type?.token ? symbol : keyLabel(key);
  b.append(sym, el('span', 'chip-val'), el('span', 'chip-name', name));
  bindTileGestures(b, playerId, key !== LIFE);
  return b;
}

// ---------- tile gestures: swipe the row, hold to drag, swap, drop on the bin ----------

const TILE_HOLD_MS = 400;
const TILE_SLOP_PX = 8;

/** Total clockwise rotation of a panel on screen: its seat plus the turned app view. */
function screenRotation(panel: HTMLElement): number {
  const seat = Number([...panel.classList].find((c) => /^rot\d+$/.test(c))?.slice(3) ?? 0);
  return (seat + (root.classList.contains('turned') ? 90 : 0)) % 360;
}

/** Screen movement → movement in the panel's own (rotated) coordinates. */
function toLocal(dx: number, dy: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [dx * Math.cos(a) + dy * Math.sin(a), -dx * Math.sin(a) + dy * Math.cos(a)];
}

function bindTileGestures(tile: HTMLButtonElement, playerId: string, draggable: boolean): void {
  let mode: 'idle' | 'press' | 'scroll' | 'drag' = 'idle';
  let timer = 0;
  let startX = 0;
  let startY = 0;
  let lastX = 0;
  let lastY = 0;
  let suppressClick = false;
  let ghost: HTMLElement | null = null;
  let panel: HTMLElement | null = null;
  let row: HTMLElement | null = null;
  let overTrash = false;
  let hub: HTMLElement | null = null;

  const reset = () => {
    clearTimeout(timer);
    window.removeEventListener('pointermove', onDragMove);
    window.removeEventListener('pointerup', onDragUp);
    window.removeEventListener('pointercancel', reset);
    ghost?.remove();
    ghost = null;
    tile.classList.remove('drag-src');
    panel?.classList.remove('tile-dragging');
    if (hub?.classList.contains('is-trash')) {
      hub.classList.remove('is-trash', 'hot');
      hub.replaceChildren(icon('menu', 24));
      hub.setAttribute('aria-label', t('menu.title'));
    }
    hub = null;
    overTrash = false;
    mode = 'idle';
  };

  const startDrag = () => {
    if (!panel || !row) return;
    mode = 'drag';
    suppressClick = true;
    navigator.vibrate?.(20);
    const deg = screenRotation(panel);
    ghost = tile.cloneNode(true) as HTMLElement;
    ghost.classList.add('tile-ghost');
    ghost.style.width = `${tile.offsetWidth}px`;
    ghost.style.height = `${tile.offsetHeight}px`;
    if (!tile.style.background) ghost.style.backgroundColor = getComputedStyle(panel).backgroundColor;
    ghost.style.setProperty('--deg', `${deg}deg`);
    // sizes inside a tile come from container units; outside its row they must be fixed
    const src = [tile, ...tile.querySelectorAll<HTMLElement | SVGElement>('*')];
    const dst = [ghost, ...ghost.querySelectorAll<HTMLElement | SVGElement>('*')];
    src.forEach((n, i) => {
      const cs = getComputedStyle(n);
      const d = dst[i]!.style;
      d.fontSize = cs.fontSize;
      if (i > 0) {
        d.width = cs.width;
        d.height = cs.height;
      }
    });
    ghost.style.left = `${lastX}px`;
    ghost.style.top = `${lastY}px`;
    document.body.append(ghost);
    tile.classList.add('drag-src');
    panel.classList.add('tile-dragging');
    // the menu button in the middle becomes the bin, turned towards the holding player
    hub = root.querySelector<HTMLElement>('.table > .hub');
    if (hub) {
      const seatRot = Number([...panel.classList].find((c) => /^rot\d+$/.test(c))?.slice(3) ?? 0);
      hub.style.setProperty('--hub-rot', `${seatRot}deg`);
      hub.classList.add('is-trash');
      hub.replaceChildren(icon('remove', 26));
      hub.setAttribute('aria-label', t('active.remove'));
    }
    // swapping moves the tile in the DOM, which drops pointer capture: follow the pointer on the window
    window.addEventListener('pointermove', onDragMove);
    window.addEventListener('pointerup', onDragUp);
    window.addEventListener('pointercancel', reset);
  };

  function onDragMove(e: PointerEvent): void {
    if (mode !== 'drag' || !ghost) return;
    lastX = e.clientX;
    lastY = e.clientY;
    ghost.style.left = `${e.clientX}px`;
    ghost.style.top = `${e.clientY}px`;
    hover(e.clientX, e.clientY);
  }

  function onDragUp(): void {
    if (mode === 'drag') drop();
  }

  const hover = (x: number, y: number) => {
    if (!panel || !row) return;
    const hit = document.elementFromPoint(x, y);
    overTrash = !!hub && !!hit && hub.contains(hit);
    hub?.classList.toggle('hot', overTrash);
    ghost?.classList.toggle('over-trash', overTrash);
    const other = hit?.closest<HTMLElement>('.chip[data-key]');
    if (!other || other === tile || other.parentElement !== row || other.dataset.key === LIFE) return;
    // swap the two tiles
    const mark = document.createComment('');
    row.replaceChild(mark, other);
    row.replaceChild(other, tile);
    row.replaceChild(tile, mark);
  };

  const drop = () => {
    if (!row) return;
    const key = tile.dataset.key!;
    const order = [...row.querySelectorAll<HTMLElement>('.chip[data-key]')].map((c) => c.dataset.key!).filter((k) => k !== LIFE);
    const trash = overTrash;
    reset();
    if (trash) commit(removeCounter(state, playerId, key, now()));
    else commit(reorderCounters(state, playerId, order));
  };

  tile.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    panel = tile.closest('.panel');
    row = tile.parentElement;
    if (panel?.classList.contains('is-out')) return;
    mode = 'press';
    suppressClick = false;
    startX = lastX = e.clientX;
    startY = lastY = e.clientY;
    tile.setPointerCapture(e.pointerId);
    if (draggable) timer = window.setTimeout(startDrag, TILE_HOLD_MS);
  });
  tile.addEventListener('pointermove', (e) => {
    if (mode === 'idle' || mode === 'drag') return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (mode === 'press' && Math.hypot(e.clientX - startX, e.clientY - startY) > TILE_SLOP_PX) {
      clearTimeout(timer);
      mode = 'scroll';
      suppressClick = true;
    }
    if (mode === 'scroll' && row && panel) {
      const [lx] = toLocal(dx, dy, screenRotation(panel));
      row.scrollLeft -= lx;
    }
  });
  tile.addEventListener('pointerup', () => {
    if (mode !== 'drag') reset();
  });
  tile.addEventListener('pointercancel', () => {
    if (mode !== 'drag') reset();
  });
  tile.addEventListener('lostpointercapture', () => {
    if (mode === 'scroll') reset();
  });
  tile.addEventListener('contextmenu', (e) => e.preventDefault());
  // a swipe or a drag is not a tap
  tile.addEventListener(
    'click',
    (e) => {
      if (!suppressClick) return;
      suppressClick = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    { capture: true },
  );
}

function updateValues(): void {
  for (const player of state.players) {
    const panel = root.querySelector<HTMLElement>(`.panel[data-player="${player.id}"]`);
    if (!panel) continue;
    panel.querySelectorAll<HTMLElement>('.value[data-value]').forEach((valueEl) => {
      const key = valueEl.dataset.value!;
      const v = getValue(player, key);
      valueEl.textContent = v === undefined ? '–' : String(v);
      const p = pending.get(`${player.id}|${key}`);
      const deltaEl = valueEl.parentElement!.querySelector<HTMLElement>('.delta')!;
      deltaEl.textContent = p ? fmtDelta(p.delta) : '';
      deltaEl.classList.toggle('neg', !!p && p.delta < 0);
    });
    panel.classList.toggle('is-defeated', !player.out && isDefeated(state, player));
    const row = panel.querySelector<HTMLElement>('.chips');
    if (row) row.classList.toggle('more', row.scrollWidth > row.clientWidth + 2);
    if (player.out) {
      const placeEl = panel.querySelector<HTMLElement>('.out-place');
      if (placeEl) placeEl.textContent = t('out.place', { place: placeOf(state, player) });
      const undoEl = panel.querySelector<HTMLElement>('.out-undo');
      if (undoEl) undoEl.hidden = quickReviveUntil(state, player.id, now()) === undefined;
    }
    panel.querySelectorAll<HTMLElement>('.chip[data-key]').forEach((c) => {
      const k = c.dataset.key!;
      const val = getValue(player, k);
      const type = k === LIFE ? undefined : findCounterType(state, k);
      c.querySelector('.chip-val')!.textContent = val === undefined ? '' : type?.token && type.token.kind !== 'planeswalker' ? `×${val}` : String(val);
      c.classList.toggle('lethal', type?.lethalAt !== undefined && val !== undefined && val >= type.lethalAt);
    });
  }
}

/** Tap = one step; holding repeats after a short delay. */
function bindHold(target: HTMLElement, step: () => void): void {
  let delayTimer = 0;
  let repeatTimer = 0;
  const stop = () => {
    clearTimeout(delayTimer);
    clearInterval(repeatTimer);
    delayTimer = repeatTimer = 0;
    window.removeEventListener('pointerup', stop);
    window.removeEventListener('pointercancel', stop);
  };
  // if the panel is rebuilt while held, the release never reaches the old element: stop on any release
  // and as soon as the element is gone
  const repeat = () => {
    if (!target.isConnected) return stop();
    step();
  };
  target.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    stop();
    target.setPointerCapture(e.pointerId);
    requestWakeLock();
    step();
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    delayTimer = window.setTimeout(() => {
      repeatTimer = window.setInterval(repeat, HOLD_REPEAT_MS);
    }, HOLD_DELAY_MS);
  });
  target.addEventListener('pointerup', stop);
  target.addEventListener('pointercancel', stop);
  target.addEventListener('lostpointercapture', stop);
  target.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ---------- sheets ----------

/** Edge the phone is held by (from the motion sensor); null while it lies flat. Open windows face that person. */
let holdRot: Rot | null = null;

function sheetRot(seatRot: number): number {
  return holdRot ?? seatRot;
}

function applySheetRotation(): void {
  root.querySelectorAll<HTMLElement>('.sheet[data-rot]').forEach((sh) => {
    sh.classList.remove('rot0', 'rot90', 'rot180', 'rot270');
    sh.classList.add(`rot${sheetRot(Number(sh.dataset.rot))}`);
  });
}

function onDeviceOrientation(e: DeviceOrientationEvent): void {
  if (e.beta === null || e.gamma === null) return;
  const angle = screen.orientation?.angle ?? 0;
  const next = holdRotation(e.beta, e.gamma, angle, root.classList.contains('turned'), holdRot);
  if (next === holdRot) return;
  holdRot = next;
  applySheetRotation();
}

let tiltListening = false;
/** Motion access may need a request from a tap (iOS), so this runs when a window opens. */
function listenTilt(): void {
  if (tiltListening || typeof DeviceOrientationEvent === 'undefined') return;
  tiltListening = true;
  window.addEventListener('deviceorientation', onDeviceOrientation);
  // iOS (and newer Chrome) only deliver sensor data after this request; elsewhere it resolves or is missing
  const req = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission;
  if (typeof req === 'function') {
    try {
      req.call(DeviceOrientationEvent).catch(() => undefined);
    } catch {
      /* not allowed here: the sensor simply stays off */
    }
  }
}

interface SheetOpts {
  subtitle?: string;
  /** Colour of the dot before the subtitle (e.g. the player's colour). */
  dot?: string;
  /** Show a back arrow instead of only closing (for sub pages). */
  back?: boolean;
}

function openSheet(title: string, rot: number, build: (body: HTMLElement, close: () => void) => void, opts: SheetOpts = {}): void {
  const overlay = el('div', 'overlay');
  const sheet = el('div', `sheet rot${sheetRot(rot)}`);
  sheet.dataset.rot = String(rot);
  listenTilt();
  const head = el('div', 'sheet-head');
  const close = () => overlay.remove();
  const titleBox = el('div', 'sheet-title');
  if (opts.back) {
    const b = el('button', 'icon-btn back-btn');
    b.type = 'button';
    b.setAttribute('aria-label', t('nav.back'));
    b.append(icon('back', 22));
    b.addEventListener('click', close);
    head.append(b);
  }
  titleBox.append(el('h2', '', title));
  if (opts.subtitle) {
    const sub = el('div', 'sheet-sub');
    const dot = el('span', 'sub-dot');
    if (opts.dot) dot.style.background = opts.dot;
    sub.append(dot, el('span', '', opts.subtitle));
    titleBox.append(sub);
  }
  const x = el('button', 'icon-btn close-btn');
  x.type = 'button';
  x.setAttribute('aria-label', t('menu.close'));
  x.append(icon('close', 22));
  x.addEventListener('click', close);
  head.append(titleBox, x);
  const body = el('div', 'sheet-body');
  sheet.append(head, body);
  overlay.append(sheet);
  overlay.addEventListener('pointerdown', (e) => {
    if (e.target === overlay) close();
  });
  build(body, close);
  root.append(overlay);
}

function section(title: string): HTMLElement {
  return el('h3', 'section', title);
}

interface CardOpts {
  icon?: IconName;
  lead?: Node;
  title: string;
  sub?: string;
  chevron?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

/** Full-width row: icon, title, optional subtitle, optional chevron. */
function card(o: CardOpts): HTMLButtonElement {
  const b = el('button', o.danger ? 'card danger' : 'card');
  b.type = 'button';
  if (o.icon || o.lead) {
    const lead = el('span', 'card-ico');
    lead.append(o.lead ?? icon(o.icon!, 22));
    b.append(lead);
  }
  const text = el('span', 'card-text');
  text.append(el('span', 'card-title', o.title));
  if (o.sub) text.append(el('span', 'card-sub', o.sub));
  b.append(text);
  if (o.chevron) b.append(icon('next', 20, 'chev'));
  b.disabled = !!o.disabled;
  b.addEventListener('click', o.onClick);
  return b;
}

/** Square-ish tile for the most frequent actions (2 per row). */
function tileCard(o: CardOpts): HTMLButtonElement {
  const b = el('button', 'tcard');
  b.type = 'button';
  if (o.icon) b.append(icon(o.icon, 24));
  b.append(el('span', 'card-title', o.title));
  if (o.sub) b.append(el('span', 'card-sub', o.sub));
  b.disabled = !!o.disabled;
  b.addEventListener('click', o.onClick);
  return b;
}

function grid2(...items: HTMLElement[]): HTMLElement {
  const g = el('div', 'grid2');
  g.append(...items);
  return g;
}

function footBtn(text: string, onClick: () => void): HTMLElement {
  const f = el('div', 'sheet-foot');
  f.append(button('ghost-btn', text, onClick));
  return f;
}

function gameSubtitle(): string {
  return isGameOverNow() ? t('menu.sub.over') : t('menu.sub.running', { n: state.players.length });
}

function isGameOverNow(): boolean {
  return gameResult(state) !== null;
}

function openMenu(): void {
  openSheet(
    t('menu.title'),
    0,
    (body, close) => {
      const undoTile = tileCard({
        icon: 'undo',
        title: t('menu.undo'),
        disabled: !canUndo(state),
        onClick: () => {
          commit(undo(state));
          undoTile.disabled = !canUndo(state);
        },
      });
      body.append(
        section(t('menu.section.actions')),
        grid2(
          undoTile,
          tileCard({ icon: 'history', title: t('menu.history'), onClick: () => (close(), openHistory()) }),
          tileCard({ icon: 'tools', title: t('menu.tools.title'), sub: t('menu.tools.sub'), onClick: () => (close(), openTools()) }),
          tileCard({ icon: 'stats', title: t('menu.stats'), onClick: () => (close(), openStats()) }),
        ),
        section(t('menu.section.players')),
        card({
          icon: 'players',
          title: t('menu.managePlayers'),
          sub: t('menu.managePlayers.sub'),
          chevron: true,
          onClick: () => openManagePlayers(),
        }),
        section(t('menu.section.game')),
        card({
          icon: 'restart',
          title: t('menu.restart.title'),
          sub: t('menu.restart.sub'),
          onClick: () => {
            if (!confirm(t('confirm.restart'))) return;
            close();
            clearPending();
            activeKey.clear();
            commit(restartGame(state, now()));
          },
        }),
        card({ icon: 'newGame', title: t('menu.newGame'), chevron: true, onClick: () => (close(), openSetup()) }),
        section(t('menu.section.settings')),
      );
      const settings: HTMLElement[] = [
        tileCard({
          icon: 'language',
          title: t('menu.langCurrent'),
          sub: t('menu.langSwitch'),
          onClick: () => {
            const lang: Lang = getLang() === 'de' ? 'en' : 'de';
            setLang(lang);
            prefs = { ...prefs, lang };
            savePrefs(localStorage, prefs);
            close();
            render();
          },
        }),
      ];
      if (document.fullscreenEnabled) {
        settings.push(
          tileCard({
            icon: 'fullscreen',
            title: t('menu.fullscreen'),
            onClick: () => {
              close();
              if (document.fullscreenElement) void document.exitFullscreen();
              else void document.documentElement.requestFullscreen().catch(() => undefined);
            },
          }),
        );
      }
      const orient = el('div', 'orient-card');
      const head = el('div', 'orient-head');
      head.append(icon('orientation', 22), el('span', 'card-title', t('menu.orientation')));
      const seg = el('div', 'seg');
      const opts: [OrientationPref, TKey][] = [
        ['auto', 'orient.auto'],
        ['portrait', 'orient.portrait'],
        ['landscape', 'orient.landscape'],
      ];
      for (const [o, key] of opts) {
        const b = button(orientationPref() === o ? 'seg-btn on' : 'seg-btn', t(key), () => {
          setOrientation(o);
          seg.querySelectorAll('.seg-btn').forEach((x) => x.classList.remove('on'));
          b.classList.add('on');
        });
        seg.append(b);
      }
      orient.append(head, seg);
      const view = el('div', 'view-card');
      const vhead = el('div', 'orient-head');
      vhead.append(icon('view', 22), el('span', 'card-title', t('menu.view')));
      const vseg = el('div', 'seg');
      const vopts: [ViewPref, TKey][] = [
        ['auto', 'view.auto'],
        ['compact', 'view.compact'],
        ['large', 'view.large'],
      ];
      for (const [v, key] of vopts) {
        const b = button(viewPref() === v ? 'seg-btn on' : 'seg-btn', t(key), () => {
          setView(v);
          vseg.querySelectorAll('.seg-btn').forEach((x) => x.classList.remove('on'));
          b.classList.add('on');
        });
        vseg.append(b);
      }
      view.append(vhead, vseg);
      body.append(grid2(...settings), orient, view, appIconCard(), footBtn(t('menu.back'), close));
    },
    { subtitle: gameSubtitle(), dot: 'var(--gold)' },
  );
}

function openSetup(): void {
  let count = state.players.length;
  let life = state.settings.startLife;
  const setups: PlayerSetup[] = Array.from({ length: MAX_PLAYERS }, (_, i) => {
    const p = state.players[i];
    return p ? { name: p.name, color: p.color } : defaultPlayerSetup(i, (n) => t('player.default', { n }));
  });

  openSheet(t('setup.title'), 0, (body, close) => {
    const countRow = el('div', 'seg');
    const lifeRow = el('div', 'seg');
    const customLife = el('input', 'num');
    customLife.type = 'number';
    customLife.inputMode = 'numeric';
    customLife.min = '1';
    customLife.max = '999';
    const names = el('div', 'names');

    const draw = () => {
      countRow.replaceChildren();
      for (let n = MIN_PLAYERS; n <= MAX_PLAYERS; n++) {
        const b = button(n === count ? 'seg-btn on' : 'seg-btn', String(n), () => {
          count = n;
          draw();
        });
        countRow.append(b);
      }
      lifeRow.replaceChildren();
      const isPreset = (START_LIFE_PRESETS as readonly number[]).includes(life);
      for (const v of START_LIFE_PRESETS) {
        lifeRow.append(
          button(v === life ? 'seg-btn on' : 'seg-btn', String(v), () => {
            life = v;
            draw();
          }),
        );
      }
      customLife.value = isPreset ? '' : String(life);
      customLife.placeholder = t('setup.custom');
      customLife.classList.toggle('on', !isPreset);
      lifeRow.append(customLife);
      names.replaceChildren();
      for (let i = 0; i < count; i++) {
        const row = el('div', 'name-row');
        const input = el('input', 'text');
        input.value = setups[i]!.name;
        input.maxLength = 24;
        input.addEventListener('input', () => (setups[i]!.name = input.value));
        row.append(input, swatches(setups[i]!.color, (c) => (setups[i]!.color = c)));
        names.append(row);
      }
    };
    customLife.addEventListener('input', () => {
      const v = Number.parseInt(customLife.value, 10);
      if (Number.isFinite(v) && v >= 1 && v <= 999) {
        life = v;
        lifeRow.querySelectorAll('.seg-btn').forEach((b) => b.classList.remove('on'));
        customLife.classList.add('on');
      }
    });
    draw();
    body.append(
      el('h3', '', t('setup.players')),
      countRow,
      el('h3', '', t('setup.life')),
      lifeRow,
      el('h3', '', t('setup.names')),
      names,
      button('primary', t('setup.start'), () => {
        close();
        clearPending();
        activeKey.clear();
        commit(newGame({ playerCount: count, startLife: life }, setups.slice(0, count), now(), state));
      }),
    );
  });
}

function swatches(selected: string, onPick: (c: string) => void): HTMLElement {
  const wrap = el('div', 'swatches');
  const draw = (sel: string) => {
    wrap.replaceChildren();
    for (const c of PLAYER_COLORS) {
      const b = button(c === sel ? 'swatch on' : 'swatch', '', () => {
        onPick(c);
        draw(c);
      });
      b.style.background = c;
      b.setAttribute('aria-label', c);
      wrap.append(b);
    }
  };
  draw(selected);
  return wrap;
}

/** Sub page of the main menu: add, remove and bring back players. */
function openManagePlayers(): void {
  openSheet(
    t('menu.managePlayers'),
    0,
    (body, close) => {
      const draw = () => {
        body.replaceChildren();
        body.append(
          card({
            icon: 'addPlayer',
            title: t('menu.addPlayer'),
            disabled: state.players.length >= MAX_PLAYERS,
            onClick: () => {
              let n = 1;
              while (state.players.some((p) => p.name === t('player.default', { n }))) n++;
              commit(addPlayer(state, { name: t('player.default', { n }), color: freeColor(state) }, now()));
              draw();
            },
          }),
        );
        const out = state.players.filter((p) => p.out);
        if (out.length) {
          body.append(section(t('players.out')));
          for (const p of out) {
            body.append(
              card({
                lead: playerDot(p.color),
                title: p.name,
                sub: t('out.place', { place: placeOf(state, p) }),
                onClick: () => {
                  commit(revive(state, p.id, now()));
                  draw();
                },
              }),
            );
            body.lastElementChild!.append(icon('revive', 20, 'chev'));
          }
        }
        body.append(section(t('players.remove')));
        for (const p of state.players) {
          const c = card({
            lead: playerDot(p.color),
            title: p.name,
            disabled: state.players.length <= MIN_PLAYERS,
            onClick: () => {
              if (!confirm(t('remove.confirm', { player: p.name }))) return;
              activeKey.delete(p.id);
              commit(removePlayer(state, p.id, now()));
              draw();
            },
          });
          c.append(icon('removePlayer', 20, 'chev'));
          body.append(c);
        }
        body.append(footBtn(t('menu.back'), () => document.querySelectorAll('.overlay').forEach((o) => o.remove())));
      };
      draw();
      void close;
    },
    { back: true, subtitle: gameSubtitle(), dot: 'var(--gold)' },
  );
}

function playerDot(color: string): HTMLElement {
  const d = el('span', 'player-dot');
  d.style.background = color;
  return d;
}

function openRename(playerId: string, rot: number): void {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return;
  let color = player.color;
  openSheet(t('rename.title'), rot, (body, close) => {
    const input = el('input', 'text');
    input.value = player.name;
    input.maxLength = 24;
    body.append(
      input,
      swatches(color, (c) => (color = c)),
      button('primary', t('rename.save'), () => {
        close();
        commit(renamePlayer(state, playerId, input.value, color));
      }),
    );
  });
}

type CounterTab = 'tokens' | 'counters' | 'active';

function openCounters(playerId: string, rot: number, startTab: CounterTab = 'tokens'): void {
  const player0 = state.players.find((p) => p.id === playerId);
  if (!player0) return;
  let tab: CounterTab = startTab;
  tokenQuery = '';
  openSheet(
    t('counters.sheetTitle'),
    rot,
    (body, close) => {
      const draw = () => {
        body.replaceChildren();
        const player = state.players.find((p) => p.id === playerId)!;
        const tabs = el('div', 'tabs');
        const tabBtn = (id: CounterTab, label: string) =>
          button(tab === id ? 'tab on' : 'tab', label, () => {
            tab = id;
            draw();
          });
        tabs.append(tabBtn('tokens', t('tabs.tokens')), tabBtn('counters', t('tabs.counters')), tabBtn('active', t('tabs.active', { n: player.counters.length })));
        body.append(tabs);
        if (tab === 'tokens') {
          const search = el('input', 'text token-search');
          search.type = 'search';
          search.placeholder = t('tokens.search');
          search.value = tokenQuery;
          search.setAttribute('aria-label', t('tokens.search'));
          const results = el('div', 'token-results');
          const drawResults = () => {
            results.replaceChildren();
            if (tokenQuery.trim()) {
              const found = searchTokens(knownTokens(tokenStore), tokenQuery, words);
              for (const k of found) results.append(tokenRow(playerId, rot, k.def, close, undefined, drawResults));
              if (!found.length) results.append(el('p', 'muted', t('tokens.noResults')));
              return;
            }
            const favs = favoriteTokens(tokenStore);
            results.append(section(t('tokens.favorites')));
            for (const k of favs) results.append(tokenRow(playerId, rot, k.def, close, undefined, drawResults));
            if (!favs.length) results.append(el('p', 'muted small', t('tokens.noFavorites')));
            const favKeys = new Set(favs.map((k) => k.key));
            results.append(section(t('tokens.frequent')));
            for (const k of knownTokens(tokenStore).filter((k) => !favKeys.has(k.key)).slice(0, 4)) results.append(tokenRow(playerId, rot, k.def, close, undefined, drawResults));
          };
          search.addEventListener('input', () => {
            tokenQuery = search.value;
            drawResults();
          });
          drawResults();
          body.append(search, results);
          body.append(
            section(t('tokens.library')),
            card({
              icon: 'library',
              title: t('tokens.libraryAll'),
              sub: t('tokens.count', { n: knownTokens(tokenStore).length }),
              chevron: true,
              onClick: () => openTokenLibrary(playerId, rot, close),
            }),
            planeswalkerCard(playerId, rot, close),
          );
          const nb = el('button', 'outline-gold');
          nb.type = 'button';
          nb.append(icon('add', 20), el('span', '', t('tokens.new')));
          nb.addEventListener('click', () => (close(), openTokenEditor(playerId, rot)));
          body.append(nb, el('p', 'muted small', t('tokens.noteShort')));
        } else if (tab === 'counters') {
          body.append(section(t('counters.available')));
          const list = el('div', 'list');
          for (const type of allCounterTypes(state)) {
            const has = player.counters.some((c) => c.typeId === type.id);
            const row = card({
              lead: counterLead(type),
              title: counterName(type),
              disabled: has,
              onClick: () => {
                commit(addCounter(state, playerId, type.id, now()));
                draw();
              },
            });
            row.append(has ? el('span', 'card-note', t('counters.added')) : icon('add', 20, 'chev'));
            list.append(row);
          }
          body.append(
            list,
            section(t('tokenKind.planeswalker')),
            planeswalkerCard(playerId, rot, close),
            section(t('counters.custom')),
            card({ icon: 'edit', title: t('counters.custom'), sub: t('counters.customSub'), chevron: true, onClick: () => openCustomCounter(playerId, rot, draw) }),
          );
        } else {
          if (player.counters.length === 0) body.append(el('p', 'muted', t('active.empty')));
          for (const c of player.counters) {
            const type = findCounterType(state, c.typeId);
            if (!type) continue;
            const row = card({
              lead: type.token ? tokenLead(type.token) : counterLead(type),
              title: counterName(type),
              sub: type.token ? `${tokenSubline(type.token)} · ${type.token.kind === 'planeswalker' ? `${t('tokens.loyalty')} ${c.value}` : `×${c.value}`}` : String(c.value),
              onClick: () => {
                activeKey.set(playerId, c.typeId);
                close();
                render();
              },
            });
            const del = el('button', 'icon-btn small');
            del.type = 'button';
            del.setAttribute('aria-label', t('active.remove'));
            del.append(icon('remove', 18));
            del.addEventListener('click', (ev) => {
              ev.stopPropagation();
              if (activeKey.get(playerId) === c.typeId) activeKey.delete(playerId);
              commit(removeCounter(state, playerId, c.typeId, now()));
              draw();
            });
            row.append(del);
            body.append(row);
          }
        }
        body.append(footBtn(t('menu.close'), close));
      };
      draw();
    },
    { subtitle: player0.name, dot: player0.color },
  );
}

/** Coloured square with the counter's icon (or its symbol) in the feature colour. */
function counterLead(type: CounterType): HTMLElement {
  const sq = el('span', 'sq');
  paint(sq, featureColor(type));
  const ic = counterIcon(type.id);
  if (ic) sq.append(icon(ic, 20));
  else sq.append(el('span', 'sq-txt', type.symbol));
  return sq;
}

/** Entry that opens the editor for a new planeswalker counter (colour, starting loyalty, optional name). */
function planeswalkerCard(playerId: string, rot: number, close: () => void): HTMLElement {
  return card({
    icon: 'planeswalker',
    title: t('tokens.pwCounter'),
    sub: t('tokens.pwCounterSub'),
    chevron: true,
    onClick: () => {
      close();
      openTokenEditor(playerId, rot, { kind: 'planeswalker', colors: [], abilities: [], loyalty: 3 });
    },
  });
}

function tokenLead(def: TokenDef): HTMLElement {
  const sq = el('span', 'sq');
  paint(sq, def.colors.length ? { kind: 'mana', colors: def.colors } : { kind: 'grey' });
  sq.append(icon(tokenIcon(def.kind, def.typeKey), 20));
  return sq;
}

function tokenTitle(def: TokenDef): string {
  if (def.name?.trim()) return def.name.trim();
  return (def.typeKey ? words.tr(def.typeKey) : def.type?.trim()) || displayName(def, words);
}

function tokenSubline(def: TokenDef): string {
  if (def.kind === 'planeswalker') return `${t('tokens.loyalty')} ${def.loyalty ?? 0} · ${colorsLabel(def, words)} · ${t('tokenKind.planeswalker')}`;
  if (def.kind === 'artifact') return t('tokenKind.artifact');
  const abil = def.abilities.map((a) => t(`ability.${a}` as TKey)).join(', ');
  const kind = def.artifact ? t('tokenKind.artifactCreature') : t('tokenKind.creature');
  return `${statsLabel(def)} · ${colorsLabel(def, words)} · ${abil || kind}`;
}

/** Token row: tap adds one token; pencil customizes (preset stays unchanged). */
function tokenRow(playerId: string, rot: number, def: TokenDef, closeAll: () => void, extra?: HTMLElement, redraw?: () => void): HTMLElement {
  const row = el('div', 'token-row');
  const add = card({
    lead: tokenLead(def),
    title: tokenTitle(def),
    sub: tokenSubline(def),
    onClick: () => {
      commit(addToken(state, playerId, def, now()).state);
      closeAll();
    },
  });
  add.append(icon('add', 22, 'chev gold'));
  const edit = el('button', 'icon-btn square');
  edit.type = 'button';
  edit.setAttribute('aria-label', t('tokens.customize'));
  edit.append(icon('edit', 20));
  edit.addEventListener('click', () => {
    closeAll();
    document.querySelectorAll('.overlay').forEach((o) => o.remove());
    openTokenEditor(playerId, rot, def);
  });
  const isFav = favoriteKeys(tokenStore).includes(tokenKey(cleanDef(def)));
  const fav = el('button', isFav ? 'icon-btn square fav-btn on' : 'icon-btn square fav-btn');
  fav.type = 'button';
  fav.setAttribute('aria-label', isFav ? t('tokens.favRemove') : t('tokens.favAdd'));
  fav.setAttribute('aria-pressed', String(isFav));
  fav.append(icon('favorite', 20));
  fav.addEventListener('click', () => {
    tokenStore = toggleFavorite(tokenStore, def);
    saveTokenStore(localStorage, tokenStore);
    redraw?.();
  });
  row.append(add, fav, edit);
  if (extra) row.append(extra);
  return row;
}

function openTokenLibrary(playerId: string, rot: number, closeParent: () => void): void {
  const closeAll = () => {
    document.querySelectorAll('.overlay').forEach((o) => o.remove());
    closeParent();
  };
  openSheet(
    t('tokens.libraryAll'),
    rot,
    (body) => {
      let query = '';
      const search = el('input', 'text token-search');
      search.type = 'search';
      search.placeholder = t('tokens.search');
      search.setAttribute('aria-label', t('tokens.search'));
      search.addEventListener('input', () => {
        query = search.value;
        draw();
      });
      const list = el('div', 'token-results');
      body.append(search, list, el('p', 'muted small', t('tokens.note')));
      const draw = () => {
        list.replaceChildren();
        const found = searchTokens(knownTokens(tokenStore), query, words);
        if (!found.length) list.append(el('p', 'muted', t('tokens.noResults')));
        for (const k of found) {
          let extra: HTMLElement | undefined;
          if (!k.builtin) {
            extra = el('button', 'icon-btn square');
            extra.setAttribute('aria-label', t('tokens.forget'));
            extra.append(icon('remove', 18));
            extra.addEventListener('click', () => {
              tokenStore = forgetToken(tokenStore, k.key);
              saveTokenStore(localStorage, tokenStore);
              draw();
            });
          }
          const row = tokenRow(playerId, rot, k.def, closeAll, extra, draw);
          if (k.uses) row.querySelector('.card-sub')!.append(` · ${t('tokens.used', { n: k.uses })}`);
          list.append(row);
        }
      };
      draw();
    },
    { back: true, subtitle: t('tokens.count', { n: knownTokens(tokenStore).length }), dot: 'var(--gold)' },
  );
}









function openTokenEditor(playerId: string, rot: number, base?: TokenDef, editTypeId?: string): void {
  const def: TokenDef = base
    ? { ...base, colors: [...base.colors], abilities: [...base.abilities] }
    : { kind: 'creature', colors: [], power: 1, toughness: 1, abilities: [] };
  // a customized preset gets its own name only if the user types one; an edited token keeps its name
  const keptName = editTypeId ? def.name ?? '' : '';
  delete def.name;
  // built-in type keys become editable text
  if (def.typeKey) {
    def.type = words.tr(def.typeKey);
    delete def.typeKey;
  }
  openSheet(editTypeId ? t('tokens.edit') : t('tokens.editor', { player: playerName(playerId) }), rot, (body, close) => {
    const nameInput = el('input', 'text');
    nameInput.maxLength = 40;
    nameInput.value = keptName;
    const sugg = el('div', 'name-sugg');
    const updateNames = () => {
      const list = suggestNames({ ...def, name: undefined }, words);
      nameInput.placeholder = list[0] ?? '';
      sugg.replaceChildren(el('span', 'muted small', t('tokens.nameSuggestions')));
      for (const n of list) sugg.append(button('by-chip', n, () => (nameInput.value = n)));
    };
    const statRow = el('div', 'stat-row');
    const draw = () => {
      body.replaceChildren();
      const kind = el('div', 'seg');
      for (const k of ['creature', 'artifact', 'planeswalker'] as const) {
        kind.append(
          button(def.kind === k ? 'seg-btn on' : 'seg-btn', t(`tokenKind.${k}`), () => {
            def.kind = k;
            if (k === 'planeswalker' && def.loyalty === undefined) def.loyalty = 3;
            draw();
          }),
        );
      }
      const colors = el('div', 'seg');
      // colourless clears the colours; artifact makes a creature an artifact creature
      const none = button(def.colors.length === 0 ? 'seg-btn on' : 'seg-btn', '', () => {
        def.colors = [];
        draw();
      });
      none.append(el('span', 'dot mana-C'), el('span', '', t('color.none')));
      colors.append(none);
      if (def.kind === 'creature') {
        const art = button(def.artifact ? 'seg-btn on' : 'seg-btn', '', () => {
          def.artifact = !def.artifact;
          draw();
        });
        art.append(icon('artifact', 16), el('span', '', t('tokenKind.artifact')));
        colors.append(art);
      }
      for (const c of MANA_COLORS) {
        const b = button(def.colors.includes(c) ? 'seg-btn on' : 'seg-btn', '', () => {
          def.colors = def.colors.includes(c) ? def.colors.filter((x) => x !== c) : [...def.colors, c as ManaColor];
          draw();
        });
        b.append(el('span', `dot mana-${c}`), el('span', '', t(`color.${c}` as TKey)));
        colors.append(b);
      }
      body.append(el('h3', '', t('tokens.kind')), kind, el('h3', '', t('tokens.colors')), colors);
      if (def.kind === 'creature') {
        statRow.replaceChildren();
        const stepper = (get: () => number, set: (v: number) => void) => {
          const w = el('div', 'stepper');
          const val = el('span', 'step-val', String(get()));
          w.append(
            button('seg-btn', '−', () => {
              set(Math.max(0, get() - 1));
              draw();
            }),
            val,
            button('seg-btn', '+', () => {
              set(Math.min(99, get() + 1));
              draw();
            }),
          );
          return w;
        };
        statRow.append(
          stepper(() => def.power ?? 1, (v) => (def.power = v)),
          el('span', 'slash', '/'),
          stepper(() => def.toughness ?? 1, (v) => (def.toughness = v)),
        );
        const abil = el('div', 'grid');
        for (const a of ABILITIES) {
          abil.append(
            button(def.abilities.includes(a) ? 'tile on' : 'tile', t(`ability.${a}` as TKey), () => {
              def.abilities = def.abilities.includes(a) ? def.abilities.filter((x) => x !== a) : [...def.abilities, a];
              draw();
            }),
          );
        }
        body.append(el('h3', '', t('tokens.stats')), statRow, el('h3', '', t('tokens.abilities')), abil);
      }
      if (def.kind === 'planeswalker') {
        const w = el('div', 'stepper');
        w.append(
          button('seg-btn', '−', () => {
            def.loyalty = Math.max(0, (def.loyalty ?? 3) - 1);
            draw();
          }),
          el('span', 'step-val', String(def.loyalty ?? 3)),
          button('seg-btn', '+', () => {
            def.loyalty = Math.min(99, (def.loyalty ?? 3) + 1);
            draw();
          }),
        );
        const row = el('div', 'stat-row loyalty-row');
        row.append(w);
        body.append(el('h3', '', t('tokens.startLoyalty')), row);
      }
      const typeInput = el('input', 'text');
      typeInput.maxLength = 30;
      typeInput.value = def.type ?? '';
      typeInput.setAttribute('list', 'token-types');
      const dl = el('datalist');
      dl.id = 'token-types';
      const typeNames = new Set(BUILTIN_TOKENS.filter((b) => b.def.kind === def.kind && b.def.typeKey).map((b) => words.tr(b.def.typeKey!)));
      for (const n of typeNames) dl.append(Object.assign(el('option'), { value: n }));
      typeInput.addEventListener('input', () => {
        def.type = typeInput.value;
        updateNames();
      });
      nameInput.placeholder = '';
      if (def.kind !== 'planeswalker') body.append(el('h3', '', t('tokens.type')), typeInput, dl);
      body.append(el('h3', '', `${t('tokens.name')} · ${t('tokens.nameHint')}`), nameInput, sugg);
      updateNames();
      body.append(
        button('primary', editTypeId ? t('tokens.save') : t('tokens.add'), () => {
          const final: TokenDef = { ...def };
          if (nameInput.value.trim()) final.name = nameInput.value.trim();
          close();
          if (editTypeId) {
            commit(updateTokenType(state, editTypeId, final));
            render();
            return;
          }
          const r = addToken(state, playerId, final, now());
          commit(r.state);
          activeKey.set(playerId, r.typeId);
          render();
        }),
      );
    };
    draw();
  });
}

function openCustomCounter(playerId: string, rot: number, redraw: () => void, edit?: CounterType): void {
  openSheet(
    edit ? t('counters.edit') : t('counters.custom'),
    rot,
    (body, close) => {
      const field = (labelKey: TKey, input: HTMLInputElement) => {
        const l = el('label', 'field');
        l.append(el('span', '', t(labelKey)), input);
        return l;
      };
      const name = el('input', 'text');
      name.maxLength = 20;
      const symbol = el('input', 'text');
      symbol.maxLength = 4;
      const start = el('input', 'text');
      start.type = 'number';
      start.inputMode = 'numeric';
      start.value = '0';
      const lethal = el('input', 'text');
      lethal.type = 'number';
      lethal.inputMode = 'numeric';
      const neg = el('input');
      neg.type = 'checkbox';
      const negLabel = el('label', 'check');
      negLabel.append(neg, el('span', '', t('counters.customNegative')));
      let color: CustomColor | undefined = edit?.color;
      if (edit) {
        name.value = edit.name ?? '';
        symbol.value = edit.symbol;
        start.value = String(edit.start);
        if (edit.lethalAt !== undefined) lethal.value = String(edit.lethalAt);
        neg.checked = edit.min === undefined;
      }
      const colorSeg = el('div', 'seg');
      const drawColors = () => {
        colorSeg.replaceChildren();
        const opts: (CustomColor | undefined)[] = [undefined, 'W', 'U', 'B', 'R', 'G', 'C', 'death'];
        for (const o of opts) {
          const b = button(o === color ? 'seg-btn on' : 'seg-btn', o === undefined ? t('color.player') : '', () => {
            color = o;
            drawColors();
          });
          if (o !== undefined) {
            const d = el('span', 'dot');
            paint(d, o === 'C' ? { kind: 'grey' } : o === 'death' ? { kind: 'death' } : { kind: 'mana', colors: [o] });
            b.append(d);
            b.setAttribute('aria-label', o === 'C' ? t('color.none') : o === 'death' ? t('color.death') : t(`color.${o}` as TKey));
          }
          colorSeg.append(b);
        }
      };
      drawColors();
      const pair = el('div', 'grid2');
      pair.append(field('counters.customSymbol', symbol), field('counters.customStart', start));
      body.append(
        field('counters.customName', name),
        pair,
        field('counters.customLethal', lethal),
        negLabel,
        section(t('counters.customColor')),
        colorSeg,
        button('primary', edit ? t('counters.customSave') : t('counters.customCreate'), () => {
          const lethalVal = lethal.value.trim() === '' ? undefined : Number(lethal.value);
          const input = {
            name: name.value,
            symbol: symbol.value,
            start: Number(start.value) || 0,
            lethalAt: lethalVal,
            allowNegative: neg.checked,
            color,
          };
          if (edit) {
            commit(updateCustomCounter(state, edit.id, input));
            close();
            redraw();
            return;
          }
          const r = defineCustomCounter(state, input);
          commit(addCounter(r.state, playerId, r.typeId, now()));
          close();
          redraw();
        }),
      );
    },
    { back: true, subtitle: playerName(playerId), dot: state.players.find((p) => p.id === playerId)?.color },
  );
}

function fmtCounts(rec: Record<string, number>): string {
  return Object.entries(rec)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${v}×`)
    .join(', ');
}

function openStats(): void {
  let filter: number | undefined;
  let openRow: string | undefined;
  openSheet(t('stats.title'), 0, (body, close) => {
    const draw = () => {
      body.replaceChildren();
      const counts = [...new Set(stats.games.map((g) => g.playerCount))].sort((a, b) => a - b);
      const seg = el('div', 'seg');
      seg.append(button(filter === undefined ? 'seg-btn on' : 'seg-btn', t('stats.all'), () => ((filter = undefined), draw())));
      for (const c of counts) seg.append(button(filter === c ? 'seg-btn on' : 'seg-btn', String(c), () => ((filter = c), draw())));
      body.append(seg);
      const rows = computeStats(stats, filter);
      if (rows.length === 0) body.append(el('p', 'muted', t('stats.empty')));
      else {
        const table = el('table', 'stats');
        const head = el('tr');
        for (const k of ['stats.player', 'stats.games', 'stats.wins', 'stats.losses', 'stats.draws', 'stats.rate', 'stats.avg'] as const) head.append(el('th', '', t(k)));
        table.append(head);
        for (const r of rows) {
          const tr = el('tr', 'stats-row');
          tr.append(
            el('td', 'name-cell', r.name),
            el('td', '', String(r.games)),
            el('td', '', String(r.wins)),
            el('td', '', String(r.losses)),
            el('td', '', String(r.draws)),
            el('td', '', `${Math.round(r.winRate * 100)} %`),
            el('td', '', r.avgPlace.toFixed(1).replace('.', getLang() === 'de' ? ',' : '.')),
          );
          tr.addEventListener('click', () => {
            openRow = openRow === r.name ? undefined : r.name;
            draw();
          });
          table.append(tr);
          if (openRow === r.name) {
            const d = el('tr', 'stats-detail');
            const td = el('td');
            td.colSpan = 7;
            const places = Object.entries(r.places)
              .sort((a, b) => Number(a[0]) - Number(b[0]))
              .map(([pl, n]) => `${pl}. ${n}×`)
              .join(' · ');
            td.append(el('div', '', `${t('stats.places')}: ${places}`));
            if (Object.keys(r.defeated).length) td.append(el('div', '', `${t('stats.defeated')}: ${fmtCounts(r.defeated)}`));
            if (Object.keys(r.defeatedBy).length) td.append(el('div', '', `${t('stats.defeatedBy')}: ${fmtCounts(r.defeatedBy)}`));
            d.append(td);
            table.append(d);
          }
        }
        body.append(table);
      }
      const games = stats.games.filter((g) => filter === undefined || g.playerCount === filter).slice(-20).reverse();
      if (games.length) {
        body.append(el('h3', '', t('stats.recent')));
        const list = el('ol', 'history');
        const fmt = new Intl.DateTimeFormat(getLang(), { dateStyle: 'short', timeStyle: 'short' });
        for (const g of games) {
          const li = el('li');
          const mins = Math.max(1, Math.round((g.endedAt - g.startedAt) / 60000));
          const ranking = g.draw
            ? `${t('over.draw')}: ${g.players.filter((p) => p.place === 1).map((p) => p.name).join(', ')}`
            : [...g.players].sort((a, b) => a.place - b.place).map((p) => `${p.place}. ${p.name}`).join(' · ');
          li.append(el('time', '', `${fmt.format(g.endedAt)} · ${t('stats.minutes', { n: mins })}`), el('span', '', ranking));
          list.append(li);
        }
        body.append(list);
      }
      body.append(el('p', 'muted', t('stats.note')));
      const file = el('input');
      file.type = 'file';
      file.accept = 'application/json,.json';
      file.hidden = true;
      file.addEventListener('change', () => {
        const f = file.files?.[0];
        if (!f) return;
        void f.text().then((txt) => {
          const incoming = parseStats(txt);
          if (!incoming) {
            toast(t('stats.importFailed'));
            return;
          }
          const m = mergeStats(stats, incoming);
          stats = m.stats;
          saveStats(localStorage, stats);
          toast(t('stats.imported', { n: m.added }));
          draw();
        });
      });
      body.append(
        section(t('stats.data')),
        grid2(
          tileCard({
            icon: 'export',
            title: t('stats.export'),
            onClick: () => {
              const blob = new Blob([JSON.stringify(stats, null, 2)], { type: 'application/json' });
              const a = el('a');
              a.href = URL.createObjectURL(blob);
              a.download = `mtg-lifecounter-statistik-${new Date().toISOString().slice(0, 10)}.json`;
              document.body.append(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            },
          }),
          tileCard({ icon: 'import', title: t('stats.import'), onClick: () => file.click() }),
        ),
        card({
          icon: 'remove',
          title: t('stats.reset'),
          danger: true,
          disabled: stats.games.length === 0,
          onClick: () => {
            if (!confirm(t('stats.confirmReset'))) return;
            stats = emptyStats();
            saveStats(localStorage, stats);
            draw();
          },
        }),
        file,
        footBtn(t('menu.back'), close),
      );
    };
    draw();
  }, { subtitle: stats.games.length === 1 ? t('stats.sub1') : t('stats.sub', { n: stats.games.length }), dot: 'var(--gold)' });
}

function historyText(e: HistoryEntry): string {
  switch (e.kind) {
    case 'value':
      return `${playerName(e.playerId)}: ${keyLabel(e.key)} ${e.from} → ${e.to} (${fmtDelta(e.to - e.from)})`;
    case 'counterAdd':
      return t('history.added', { player: playerName(e.playerId), counter: keyLabel(e.typeId) });
    case 'counterRemove':
      return t('history.removed', { player: playerName(e.playerId), counter: keyLabel(e.typeId) });
    case 'playerAdd':
      return t('history.playerAdded', { player: e.name });
    case 'playerRemove':
      return t('history.playerRemoved', { player: e.name });
    case 'playerMove':
      return t('history.playerMoved', { player: playerName(e.playerId) });
    case 'eliminate': {
      const by = e.out.by ? playerName(e.out.by) : undefined;
      return by ? t('history.eliminatedBy', { player: playerName(e.playerId), by }) : t('history.eliminated', { player: playerName(e.playerId) });
    }
    case 'revive':
      return t('history.revived', { player: playerName(e.playerId) });
    case 'declareWin':
      return t('history.declaredWin', { player: playerName(e.playerId) });
    case 'info':
      return isTKey(e.textKey) ? t(e.textKey, e.params) : e.textKey;
  }
}

function openHistory(): void {
  openSheet(
    t('history.title'),
    0,
    (body, close) => {
      const draw = () => {
        body.replaceChildren();
        body.append(card({ icon: 'undo', title: t('menu.undo'), disabled: !canUndo(state), onClick: () => (commit(undo(state)), draw()) }));
        if (state.history.length === 0) body.append(el('p', 'muted', t('history.empty')));
        else {
          const list = el('ol', 'history');
          const fmt = new Intl.DateTimeFormat(getLang(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          for (const e of [...state.history].reverse()) {
            const li = el('li', e.kind === 'info' ? 'info' : '');
            li.append(el('time', '', fmt.format(e.t)), el('span', '', historyText(e)));
            list.append(li);
          }
          body.append(list);
        }
        body.append(footBtn(t('menu.back'), close));
      };
      draw();
    },
    { subtitle: gameSubtitle(), dot: 'var(--gold)' },
  );
}

function openTools(): void {
  openSheet(
    t('tools.title'),
    0,
    (body, close) => {
      const result = el('div', 'tool-result', '–');
      const show = (text: string, textKey: TKey, params: Record<string, string | number>) => {
        result.textContent = text;
        result.classList.remove('pop');
        void result.offsetWidth; // restart animation
        result.classList.add('pop');
        commit(addInfo(state, textKey, params, now()));
      };
      const dice = el('div', 'dice-grid');
      for (const sides of DICE) {
        dice.append(
          button('die-btn', t('tools.die', { sides }), () => {
            const r = rollDie(sides);
            show(t('info.die', { sides, result: r }), 'info.die', { sides, result: r });
          }),
        );
      }
      body.append(
        result,
        section(t('tools.dice')),
        dice,
        section(t('tools.more')),
        grid2(
          tileCard({
            icon: 'coin',
            title: t('tools.coin'),
            onClick: () => {
              const side = flipCoin();
              const label = t(side === 'heads' ? 'tools.heads' : 'tools.tails');
              show(t('info.coin', { result: label }), 'info.coin', { result: label });
            },
          }),
          tileCard({
            icon: 'firstPlayer',
            title: t('tools.first'),
            onClick: () => {
              const p = state.players[pickIndex(state.players.length)]!;
              show(t('info.first', { player: p.name }), 'info.first', { player: p.name });
            },
          }),
        ),
        footBtn(t('menu.back'), close),
      );
    },
    { subtitle: t('menu.tools.sub'), dot: 'var(--gold)' },
  );
}

function toast(text: string): void {
  const d = el('div', 'toast', text);
  root.append(d);
  setTimeout(() => d.remove(), 4000);
}

// ---------- screen wake lock ----------

let wakeLock: WakeLockSentinel | null = null;

function requestWakeLock(): void {
  if (wakeLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  navigator.wakeLock
    .request('screen')
    .then((s) => {
      wakeLock = s;
      s.addEventListener('release', () => (wakeLock = null));
    })
    .catch(() => undefined);
}

/** Settings, last item: choose the app icon (browser tab and next "add to home screen"). */
function appIconCard(): HTMLElement {
  const box = el('div', 'orient-card appicon-card');
  const head = el('div', 'orient-head');
  const current = (): AppIconPref => prefs.appIcon ?? 'default';
  const headImg = el('img', 'appicon-head');
  headImg.src = appIconPreview(current());
  headImg.alt = '';
  head.append(headImg, el('span', 'card-title', t('appIcon.title')));
  const row = el('div', 'appicon-row');
  for (const { id } of APP_ICONS) {
    const b = button(current() === id ? 'appicon-opt on' : 'appicon-opt', '', () => {
      prefs = { ...prefs, appIcon: id };
      savePrefs(localStorage, prefs);
      applyAppIcon(id);
      row.querySelectorAll('.appicon-opt').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      headImg.src = appIconPreview(id);
    });
    b.dataset.icon = id;
    const img = el('img');
    img.src = appIconPreview(id);
    img.alt = '';
    b.append(img, el('span', '', t(id === 'default' ? 'appIcon.default' : 'appIcon.classic')));
    row.append(b);
  }
  box.append(head, row, el('p', 'appicon-hint', t('appIcon.hint')));
  return box;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') requestWakeLock();
});

// ---------- start ----------

export function start(): void {
  prefs = loadPrefs(localStorage);
  applyOrientation();
  if (prefs.appIcon) applyAppIcon(prefs.appIcon);
  stats = loadStats(localStorage);
  tokenStore = loadTokenStore(localStorage);
  // tokens count as used after 5 minutes on the table
  window.setInterval(() => {
    const before = state;
    rememberDueTokens();
    if (state !== before) saveGame(localStorage, state);
  }, 30_000);
  setLang(prefs.lang ?? detectLang(navigator.language));
  state =
    loadGame(localStorage) ??
    newGame(
      { playerCount: 2, startLife: 20 },
      [0, 1].map((i) => defaultPlayerSetup(i, (n) => t('player.default', { n }))),
      now(),
    );
  // games saved before statistics existed get an id now
  if (!state.gameId) state = { ...state, gameId: `g${state.startedAt.toString(36)}` };
  saveGame(localStorage, state);
  render();
}
