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
  restartGame,
  revive,
  setEliminator,
  setProtected,
  START_LIFE_PRESETS,
  undo,
  type PlayerSetup,
} from '../model/game';
import { DICE, flipCoin, pickIndex, rollDie } from '../model/random';
import { loadGame, loadPrefs, saveGame, savePrefs } from '../model/storage';
import {
  ABILITIES,
  BUILTIN_TOKENS,
  displayName,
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
const words: TokenWords = { tr: (k) => (isTKey(k) ? t(k) : k) };

const root = document.getElementById('app')!;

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
  card.append(
    el('div', 'game-over-title', title),
    button('primary', t('over.restart'), () => {
      clearPending();
      activeKey.clear();
      commit(restartGame(state, now()));
    }),
    button('menu-item', `↶ ${t('out.undo')}`, () => {
      // bring back the player(s) eliminated last (a declared win puts several out at once)
      const last = Math.max(...state.players.map((p) => p.out?.at ?? -Infinity));
      let next = state;
      for (const p of state.players) if (p.out && p.out.at === last) next = revive(next, p.id, now());
      commit(next);
    }),
    button('menu-item', `📊 ${t('over.stats')}`, () => openStats()),
    button('menu-item', t('over.close'), () => {
      overDismissed = state.gameId;
      render();
    }),
  );
  document.body.append(card);
}

function buildTable(): void {
  const players = viewPlayers();
  const layout = tableLayout(players.length);
  const table = el('div', moving ? 'table is-moving' : 'table');
  table.style.gridTemplateRows = `repeat(${layout.rows}, 1fr)`;
  table.style.gridTemplateColumns = `repeat(${layout.cols}, 1fr)`;
  players.forEach((player, i) => {
    const seat = layout.seats[i]!;
    const cell = el('div', 'seat');
    cell.dataset.index = String(i);
    cell.style.gridRow = `${seat.row} / span ${seat.rowSpan}`;
    cell.style.gridColumn = `${seat.col} / span ${seat.colSpan}`;
    const panel = buildPanel(player, seat.rot);
    cell.append(panel);
    table.append(cell);
  });
  const hub = button(state.players.length === 1 ? 'hub solo' : 'hub', '☰', openMenu);
  hub.setAttribute('aria-label', t('menu.title'));
  table.append(hub);
  root.replaceChildren(table);
}

function buildPanel(player: Player, rot: number): HTMLElement {
  const key = activeKey.get(player.id) ?? LIFE;
  const panel = el('div', `panel rot${rot}${moving?.playerId === player.id ? ' lifted' : ''}${player.out ? ' is-out' : ''}`);
  panel.dataset.player = player.id;
  panel.style.setProperty('--player', player.color);

  const plus = el('div', 'zone zone-plus');
  const minus = el('div', 'zone zone-minus');
  plus.append(el('span', 'zone-hint', '+'));
  minus.append(el('span', 'zone-hint', '−'));
  bindHold(plus, () => applyDelta(player.id, key, +1));
  bindHold(minus, () => applyDelta(player.id, key, -1));

  const head = el('div', 'panel-head');
  const name = namePill(player, rot);
  head.append(name, el('span', 'defeated', t('defeated')));

  const center = el('div', 'value-box');
  const label = el('div', 'value-label', key === LIFE ? '' : `${findCounterType(state, key)?.symbol ?? ''} ${keyLabel(key)}`);
  if (key !== LIFE) {
    label.classList.add('pill');
    paint(label, featureColor(findCounterType(state, key)));
  }
  const value = el('div', 'value');
  value.dataset.value = key;
  const delta = el('div', 'delta');
  const wrap = el('div', 'value-wrap');
  wrap.append(value, delta);
  center.append(label, wrap);

  const chips = el('div', 'chips');
  if (key !== LIFE) {
    chips.append(chip(player.id, LIFE, '♥'));
  }
  for (const c of player.counters) {
    const type = findCounterType(state, c.typeId);
    if (!type || c.typeId === key) continue;
    chips.append(chip(player.id, c.typeId, type.token ? tokenChipLabel(type.token) : type.symbol));
  }
  const add = button('chip chip-add', '＋', () => openCounters(player.id, rot));
  add.setAttribute('aria-label', t('counters.available'));
  // first in the row so it stays reachable when the row scrolls
  chips.prepend(add);

  panel.append(plus, minus, head, center, chips);
  if (player.out) panel.append(outBox(player));
  return panel;
}

/** Shown on an eliminated player's field: place, quick undo, who defeated them. */
function outBox(player: Player): HTMLElement {
  const box = el('div', 'out-box');
  box.append(el('div', 'out-title', t('out.title')), el('div', 'out-place'));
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
  const b = el('button', 'name', player.protected ? `🛡 ${player.name}` : player.name);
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
  openSheet(player.name, rot, (body, close) => {
    const move = button('menu-item', `↔ ${t('player.move')}`, () => {
      close();
      startMove(playerId);
    });
    move.disabled = state.players.length < 2;
    const del = button('menu-item', `🗑 ${t('player.delete')}`, () => {
      if (!confirm(t('remove.confirm', { player: player.name }))) return;
      close();
      activeKey.delete(playerId);
      commit(removePlayer(state, playerId, now()));
    });
    del.disabled = state.players.length <= MIN_PLAYERS;
    const status: HTMLButtonElement[] = [];
    if (player.out) {
      status.push(
        button('menu-item', `↩ ${t('player.revive')}`, () => {
          close();
          commit(revive(state, playerId, now()));
        }),
      );
    } else {
      status.push(
        button('menu-item', `🛡 ${t(player.protected ? 'player.protect.off' : 'player.protect.on')}`, () => {
          close();
          commit(setProtected(state, playerId, !player.protected));
        }),
        button('menu-item', `🏳 ${t('player.concede')}`, () => {
          close();
          commit(eliminate(state, playerId, 'manual', now()));
        }),
      );
      const win = button('menu-item', `👑 ${t('player.declareWin')}`, () => {
        if (!confirm(t('confirm.declareWin', { player: player.name }))) return;
        close();
        commit(declareWin(state, playerId, now()));
      });
      win.disabled = state.players.filter((p) => !p.out && p.id !== playerId).length === 0;
      status.push(win);
    }
    body.append(
      ...status,
      move,
      del,
      button('menu-item', `✎ ${t('player.edit')}`, () => {
        close();
        openRename(playerId, rot);
      }),
    );
  });
}

/** Seat index under a screen point (the move layer lies on top, so look through it). */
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
  document.body.append(layer);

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
  const type = def.typeKey ? t(def.typeKey as TKey) : def.type?.trim();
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
  if (key !== LIFE) paint(b, featureColor(findCounterType(state, key)));
  b.append(el('span', 'chip-sym', symbol), el('span', 'chip-val'));
  return b;
}

function updateValues(): void {
  for (const player of state.players) {
    const panel = root.querySelector<HTMLElement>(`.panel[data-player="${player.id}"]`);
    if (!panel) continue;
    const key = activeKey.get(player.id) ?? LIFE;
    const v = getValue(player, key);
    const valueEl = panel.querySelector<HTMLElement>('.value')!;
    valueEl.textContent = v === undefined ? '–' : String(v);
    const p = pending.get(`${player.id}|${key}`);
    const deltaEl = panel.querySelector<HTMLElement>('.delta')!;
    deltaEl.textContent = p ? fmtDelta(p.delta) : '';
    deltaEl.classList.toggle('neg', !!p && p.delta < 0);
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
      c.querySelector('.chip-val')!.textContent = val === undefined ? '' : type?.token ? `×${val}` : String(val);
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
  };
  target.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    target.setPointerCapture(e.pointerId);
    requestWakeLock();
    step();
    delayTimer = window.setTimeout(() => {
      repeatTimer = window.setInterval(step, HOLD_REPEAT_MS);
    }, HOLD_DELAY_MS);
  });
  target.addEventListener('pointerup', stop);
  target.addEventListener('pointercancel', stop);
  target.addEventListener('lostpointercapture', stop);
  target.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ---------- sheets ----------

function openSheet(title: string, rot: number, build: (body: HTMLElement, close: () => void) => void): void {
  const overlay = el('div', 'overlay');
  const sheet = el('div', `sheet rot${rot}`);
  const head = el('div', 'sheet-head');
  const close = () => overlay.remove();
  head.append(el('h2', '', title), button('icon-btn', '✕', close));
  const body = el('div', 'sheet-body');
  sheet.append(head, body);
  overlay.append(sheet);
  overlay.addEventListener('pointerdown', (e) => {
    if (e.target === overlay) close();
  });
  build(body, close);
  document.body.append(overlay);
}

function openMenu(): void {
  openSheet(t('menu.title'), 0, (body, close) => {
    const undoBtn = button('menu-item', `↶ ${t('menu.undo')}`, () => {
      commit(undo(state));
      undoBtn.disabled = !canUndo(state);
    });
    undoBtn.disabled = !canUndo(state);
    body.append(
      undoBtn,
      button('menu-item', `☰ ${t('menu.history')}`, () => {
        close();
        openHistory();
      }),
      button('menu-item', `🎲 ${t('menu.tools')}`, () => {
        close();
        openTools();
      }),
      button('menu-item', `📊 ${t('menu.stats')}`, () => {
        close();
        openStats();
      }),
      (() => {
        const b = button('menu-item', `↩ ${t('menu.revive')}`, () => {
          close();
          openRevive();
        });
        b.disabled = !state.players.some((p) => p.out);
        return b;
      })(),
      (() => {
        const b = button('menu-item', `👤＋ ${t('menu.addPlayer')}`, () => {
          close();
          let n = 1;
          while (state.players.some((p) => p.name === t('player.default', { n }))) n++;
          commit(addPlayer(state, { name: t('player.default', { n }), color: freeColor(state) }, now()));
        });
        b.disabled = state.players.length >= MAX_PLAYERS;
        return b;
      })(),
      (() => {
        const b = button('menu-item', `👤− ${t('menu.removePlayer')}`, () => {
          close();
          openRemovePlayer();
        });
        b.disabled = state.players.length <= MIN_PLAYERS;
        return b;
      })(),
      button('menu-item', `⟲ ${t('menu.restart')}`, () => {
        if (!confirm(t('confirm.restart'))) return;
        close();
        clearPending();
        activeKey.clear();
        commit(restartGame(state, now()));
      }),
      button('menu-item', `＋ ${t('menu.newGame')}`, () => {
        close();
        openSetup();
      }),
      button('menu-item', `🌐 ${t('menu.language')}`, () => {
        const lang: Lang = getLang() === 'de' ? 'en' : 'de';
        setLang(lang);
        savePrefs(localStorage, { lang });
        close();
        render();
      }),
    );
    if (document.fullscreenEnabled) {
      body.append(
        button('menu-item', `⛶ ${t('menu.fullscreen')}`, () => {
          close();
          if (document.fullscreenElement) void document.exitFullscreen();
          else void document.documentElement.requestFullscreen().catch(() => undefined);
        }),
      );
    }
  });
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

function openRemovePlayer(): void {
  openSheet(t('remove.title'), 0, (body, close) => {
    for (const p of state.players) {
      const b = button('tile', p.name, () => {
        if (!confirm(t('remove.confirm', { player: p.name }))) return;
        close();
        activeKey.delete(p.id);
        commit(removePlayer(state, p.id, now()));
      });
      b.style.borderLeft = `8px solid ${p.color}`;
      body.append(b);
    }
  });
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

function openCounters(playerId: string, rot: number): void {
  const name = playerName(playerId);
  openSheet(t('counters.title', { player: name }), rot, (body, close) => {
    const draw = () => {
      body.replaceChildren();
      const player = state.players.find((p) => p.id === playerId)!;
      body.append(tokenSection(playerId, rot, close));
      body.append(el('h3', '', t('counters.active')));
      const active = el('div', 'grid');
      if (player.counters.length === 0) active.append(el('p', 'muted', t('counters.none')));
      for (const c of player.counters) {
        const type = findCounterType(state, c.typeId);
        if (!type) continue;
        active.append(
          tilePainted(type, button('tile on', `${type.symbol} ${counterName(type)} · ${c.value}`, () => {
            if (activeKey.get(playerId) === c.typeId) activeKey.delete(playerId);
            commit(removeCounter(state, playerId, c.typeId, now()));
            draw();
          })),
        );
      }
      body.append(active, el('h3', '', t('counters.available')));
      const avail = el('div', 'grid');
      for (const type of allCounterTypes(state)) {
        if (player.counters.some((c) => c.typeId === type.id)) continue;
        avail.append(
          tilePainted(type, button('tile', `${type.symbol} ${counterName(type)}`, () => {
            commit(addCounter(state, playerId, type.id, now()));
            draw();
          })),
        );
      }
      body.append(avail, customForm(playerId, draw), button('primary', t('menu.close'), close));
    };
    draw();
  });
}

/** Catalogue tile with a colour marker on the left edge. */
function tilePainted(type: CounterType, b: HTMLButtonElement): HTMLButtonElement {
  const fc = featureColor(type);
  if (fc.kind !== 'player') {
    const m = el('span', 'tile-mark');
    paint(m, fc);
    b.prepend(m);
  }
  return b;
}

function colorDots(def: TokenDef): HTMLElement {
  const d = el('span', 'dots');
  const cs = def.colors.length ? def.colors : ['C'];
  for (const c of cs) d.append(el('span', `dot mana-${c}`));
  return d;
}

function tokenTile(playerId: string, def: TokenDef, onAdd: () => void, extra?: HTMLElement): HTMLElement {
  const row = el('div', 'token-row');
  const add = button('tile token-add', '', () => {
    commit(addToken(state, playerId, def, now()).state);
    onAdd();
  });
  add.append(colorDots(def), el('span', '', displayName(def, words)));
  row.append(add);
  if (extra) row.append(extra);
  return row;
}

function tokenSection(playerId: string, rot: number, close: () => void): HTMLElement {
  const box = el('div', 'token-section');
  box.append(el('h3', '', `◆ ${t('tokens.title')} · ${t('tokens.suggestions')}`));
  const known = knownTokens(tokenStore);
  const edit = (def: TokenDef) => {
    const b = button('icon-btn small', '✎', () => {
      close();
      openTokenEditor(playerId, rot, def);
    });
    b.setAttribute('aria-label', t('tokens.customize'));
    return b;
  };
  for (const k of known.slice(0, 4)) box.append(tokenTile(playerId, k.def, close, edit(k.def)));
  const all = el('details', 'custom');
  all.append(el('summary', '', t('tokens.all', { n: known.length })));
  for (const k of known.slice(4)) {
    const extra = el('span', 'token-extra');
    if (k.uses) extra.append(el('span', 'muted small', t('tokens.used', { n: k.uses })));
    extra.append(edit(k.def));
    if (!k.builtin) {
      const del = button('icon-btn small', '🗑', () => {
        tokenStore = forgetToken(tokenStore, k.key);
        saveTokenStore(localStorage, tokenStore);
        close();
        openCounters(playerId, rot);
      });
      del.setAttribute('aria-label', t('tokens.forget'));
      extra.append(del);
    }
    all.append(tokenTile(playerId, k.def, close, extra));
  }
  box.append(
    all,
    button('menu-item', `✎ ${t('tokens.new')}`, () => {
      close();
      openTokenEditor(playerId, rot);
    }),
    el('p', 'muted small', t('tokens.note')),
  );
  return box;
}

/** Editor for a new token; a preset can be the starting point (the preset itself stays unchanged). */
function openTokenEditor(playerId: string, rot: number, base?: TokenDef): void {
  const def: TokenDef = base
    ? { ...base, colors: [...base.colors], abilities: [...base.abilities] }
    : { kind: 'creature', colors: [], power: 1, toughness: 1, abilities: [] };
  // a customized preset gets its own name only if the user types one
  delete def.name;
  // built-in type keys become editable text
  if (def.typeKey) {
    def.type = t(def.typeKey as TKey);
    delete def.typeKey;
  }
  openSheet(t('tokens.editor', { player: playerName(playerId) }), rot, (body, close) => {
    const nameInput = el('input', 'text');
    nameInput.maxLength = 40;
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
      for (const k of ['creature', 'artifact'] as const) {
        kind.append(
          button(def.kind === k ? 'seg-btn on' : 'seg-btn', t(`tokenKind.${k}`), () => {
            def.kind = k;
            draw();
          }),
        );
      }
      const colors = el('div', 'seg');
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
      const typeInput = el('input', 'text');
      typeInput.maxLength = 30;
      typeInput.value = def.type ?? '';
      typeInput.setAttribute('list', 'token-types');
      const dl = el('datalist');
      dl.id = 'token-types';
      for (const b of BUILTIN_TOKENS) if (b.def.kind === def.kind && b.def.typeKey) dl.append(Object.assign(el('option'), { value: t(b.def.typeKey as TKey) }));
      typeInput.addEventListener('input', () => {
        def.type = typeInput.value;
        updateNames();
      });
      nameInput.placeholder = '';
      body.append(el('h3', '', t('tokens.type')), typeInput, dl, el('h3', '', `${t('tokens.name')} · ${t('tokens.nameHint')}`), nameInput, sugg);
      updateNames();
      body.append(
        button('primary', t('tokens.add'), () => {
          const final: TokenDef = { ...def };
          if (nameInput.value.trim()) final.name = nameInput.value.trim();
          close();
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

function customForm(playerId: string, redraw: () => void): HTMLElement {
  const box = el('details', 'custom');
  box.append(el('summary', '', t('counters.custom')));
  const field = (labelKey: TKey, input: HTMLInputElement) => {
    const l = el('label', 'field');
    l.append(el('span', '', t(labelKey)), input);
    return l;
  };
  const name = el('input', 'text');
  name.maxLength = 20;
  const symbol = el('input', 'text short');
  symbol.maxLength = 4;
  const start = el('input', 'num');
  start.type = 'number';
  start.value = '0';
  const lethal = el('input', 'num');
  lethal.type = 'number';
  let color: CustomColor | undefined;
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
  const neg = el('input');
  neg.type = 'checkbox';
  const negLabel = el('label', 'check');
  negLabel.append(neg, el('span', '', t('counters.customNegative')));
  box.append(
    field('counters.customName', name),
    field('counters.customSymbol', symbol),
    field('counters.customStart', start),
    field('counters.customLethal', lethal),
    negLabel,
    el('div', 'field', t('counters.customColor')),
    colorSeg,
    button('primary', t('counters.customCreate'), () => {
      const lethalVal = lethal.value.trim() === '' ? undefined : Number(lethal.value);
      const r = defineCustomCounter(state, {
        name: name.value,
        symbol: symbol.value,
        start: Number(start.value) || 0,
        lethalAt: lethalVal,
        allowNegative: neg.checked,
        color,
      });
      commit(addCounter(r.state, playerId, r.typeId, now()));
      redraw();
    }),
  );
  return box;
}

function openRevive(): void {
  openSheet(t('revive.title'), 0, (body, close) => {
    const out = state.players.filter((p) => p.out);
    if (out.length === 0) body.append(el('p', 'muted', t('revive.none')));
    for (const p of out) {
      const b = button('tile', `${p.name} · ${t('out.place', { place: placeOf(state, p) })}`, () => {
        close();
        commit(revive(state, p.id, now()));
      });
      b.style.borderLeft = `8px solid ${p.color}`;
      body.append(b);
    }
  });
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
  openSheet(t('stats.title'), 0, (body) => {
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
      const actions = el('div', 'grid');
      actions.append(
        button('tile wide', `⬇ ${t('stats.export')}`, () => {
          const blob = new Blob([JSON.stringify(stats, null, 2)], { type: 'application/json' });
          const a = el('a');
          a.href = URL.createObjectURL(blob);
          a.download = `mtg-lifecounter-statistik-${new Date().toISOString().slice(0, 10)}.json`;
          document.body.append(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }),
        button('tile wide', `⬆ ${t('stats.import')}`, () => file.click()),
        button('tile wide', `🗑 ${t('stats.reset')}`, () => {
          if (!confirm(t('stats.confirmReset'))) return;
          stats = emptyStats();
          saveStats(localStorage, stats);
          draw();
        }),
      );
      body.append(actions, file);
    };
    draw();
  });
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
  openSheet(t('history.title'), 0, (body) => {
    const draw = () => {
      body.replaceChildren();
      const undoBtn = button('primary', `↶ ${t('menu.undo')}`, () => {
        commit(undo(state));
        draw();
      });
      undoBtn.disabled = !canUndo(state);
      body.append(undoBtn);
      if (state.history.length === 0) {
        body.append(el('p', 'muted', t('history.empty')));
        return;
      }
      const list = el('ol', 'history');
      const fmt = new Intl.DateTimeFormat(getLang(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      for (const e of [...state.history].reverse()) {
        const li = el('li', e.kind === 'info' ? 'info' : '');
        li.append(el('time', '', fmt.format(e.t)), el('span', '', historyText(e)));
        list.append(li);
      }
      body.append(list);
    };
    draw();
  });
}

function openTools(): void {
  openSheet(t('tools.title'), 0, (body) => {
    const result = el('div', 'tool-result', '–');
    const show = (text: string, textKey: TKey, params: Record<string, string | number>) => {
      result.textContent = text;
      result.classList.remove('pop');
      void result.offsetWidth; // restart animation
      result.classList.add('pop');
      commit(addInfo(state, textKey, params, now()));
    };
    const dice = el('div', 'grid');
    for (const sides of DICE) {
      dice.append(
        button('tile', t('tools.die', { sides }), () => {
          const r = rollDie(sides);
          show(t('info.die', { sides, result: r }), 'info.die', { sides, result: r });
        }),
      );
    }
    body.append(
      result,
      dice,
      button('tile wide', `🪙 ${t('tools.coin')}`, () => {
        const side = flipCoin();
        const label = t(side === 'heads' ? 'tools.heads' : 'tools.tails');
        show(t('info.coin', { result: label }), 'info.coin', { result: label });
      }),
      button('tile wide', `👑 ${t('tools.first')}`, () => {
        const p = state.players[pickIndex(state.players.length)]!;
        show(t('info.first', { player: p.name }), 'info.first', { player: p.name });
      }),
    );
  });
}

function toast(text: string): void {
  const d = el('div', 'toast', text);
  document.body.append(d);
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

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') requestWakeLock();
});

// ---------- start ----------

export function start(): void {
  const prefs = loadPrefs(localStorage);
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
