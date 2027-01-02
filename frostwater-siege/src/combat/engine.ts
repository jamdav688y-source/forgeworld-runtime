// The authoritative battle simulation. resolve() is the only way state changes.
import type { Action, AbilityDef, BattleState, CardDef, Cond, Effect, Element, GameEvent, HookOn, Phase, Pos, Result, StatusId, TerrainId, Unit, UseDef } from '../core/types.ts';
import { nextInt, shuffle } from '../core/rng.ts';
import { TERRAIN, STATUS } from '../content/terrain.ts';
import { RULES } from '../content/interactions.ts';
import { ABILITIES, ITEMS } from '../content/abilities.ts';
import { PASSIVES } from '../content/passives.ts';
import { UNITS, COMMANDER_AI, ROLE_AI } from '../content/units.ts';
import { resolveCard } from '../content/cards.ts';
import { DIRS, astar, burst, destinations, dirTo, dist, getStatus, has, hasFlag, idx, inBounds, isConcealed, lineOfSight, nearestFree, onBoard, pathFrom, reachable, same, tileAt, unitAt, unitById, walkable } from './grid.ts';

export const AP_MAX = 3, HAND_MAX = 6, MAX_SUMMONS = 4, TRIGGER_BUDGET = 40, MAX_HOOK_DEPTH = 3, HARD_ROUND_CAP = 30;

const LEGAL: Record<Phase, Phase[]> = {
  INITIALIZE: ['ROUND_START'], ROUND_START: ['TURN_START', 'CHECK_VICTORY'], TURN_START: ['AWAIT_ACTION', 'CHECK_VICTORY', 'TURN_END'],
  AWAIT_ACTION: ['VALIDATE_ACTION'], VALIDATE_ACTION: ['RESOLVE_ACTION', 'AWAIT_ACTION'], RESOLVE_ACTION: ['PRESENT_EVENTS'],
  PRESENT_EVENTS: ['CHECK_VICTORY'], CHECK_VICTORY: ['AWAIT_ACTION', 'TURN_END', 'TURN_START', 'ROUND_START', 'COMPLETE'],
  TURN_END: ['TURN_START', 'ROUND_END', 'CHECK_VICTORY'], ROUND_END: ['CHECK_VICTORY'], COMPLETE: [],
};
export function setPhase(s: BattleState, p: Phase) {
  if (!LEGAL[s.phase].includes(p)) throw new Error(`Illegal phase transition ${s.phase} -> ${p}`);
  s.phase = p;
}
interface Ctx { s: BattleState; ev: GameEvent[]; expected: boolean; budget: number; depth: number; fired: Set<string>; lasting: boolean; ownTiles: boolean }
const mk = (s: BattleState, expected = false): Ctx => ({ s, ev: [], expected, budget: TRIGGER_BUDGET, depth: 0, fired: new Set(), lasting: false, ownTiles: false });

export function cloneState(s: BattleState): BattleState {
  return {
    ...s, tiles: s.tiles, order: s.order.slice(), combos: { ...s.combos }, downed: s.downed.slice(), items: { ...s.items }, cardUses: { ...s.cardUses }, reinforcements: s.reinforcements.slice(),
    deck: { draw: s.deck.draw.slice(), hand: s.deck.hand.slice(), discard: s.deck.discard.slice(), gone: s.deck.gone.slice() },
    stats: Object.fromEntries(Object.entries(s.stats).map(([k, v]) => [k, { ...v, uses: { ...v.uses } }])),
    units: s.units.map(u => ({ ...u, cds: { ...u.cds }, statuses: u.statuses.map(x => ({ ...x })), turn: { ...u.turn, once: u.turn.once.slice() }, battleOnce: u.battleOnce.slice() })),
  };
}
const stat = (s: BattleState, id: string) => (s.stats[id] ??= { dmg: 0, taken: 0, heal: 0, kills: 0, uses: {} });
/** Tiles are copy-on-write: states share the array until one of them changes the ground. */
function setTile(c: Ctx, p: Pos, patch: Partial<BattleState['tiles'][0]>) {
  if (!c.ownTiles) { c.s.tiles = c.s.tiles.slice(); c.ownTiles = true; }
  const i = idx(c.s, p.x, p.y); c.s.tiles[i] = { ...c.s.tiles[i], ...patch };
}

// ---------- unit creation ----------
export function makeUnit(s: { nextId: number }, defId: string, side: Unit['side'], p: Pos, tier: number, o: Partial<Unit> = {}): Unit {
  const d = UNITS[defId]; if (!d) throw new Error('Unknown unit ' + defId);
  const cmd = defId.startsWith('cmd_'), growth = d.structure ? 0 : tier;
  const hp = d.hp + growth * (cmd ? 6 : 3);
  const u: Unit = {
    id: 'u' + s.nextId++, name: d.name, side, ctrl: 'ai', def: defId, look: d.look, x: p.x, y: p.y, face: side === 'player' ? 0 : 2,
    hp, maxHp: hp, power: d.power + Math.ceil(growth * 0.75), armor: d.armor, move: d.move, init: d.init, ap: 0,
    focus: Math.ceil(d.focus / 2), focusMax: d.focus, abilities: d.abilities, cds: {}, statuses: [], passives: d.passives, alive: true, structure: !!d.structure,
    commander: cmd || undefined, personality: COMMANDER_AI[defId] ?? ROLE_AI[defId] ?? 'vanguard', turn: { moved: 0, once: [] }, battleOnce: [], ...o,
  };
  return u;
}

// ---------- conditions, damage ----------
const isCold = (t: TerrainId) => t === 'snow' || t === 'ice';
export function facingOf(src: Pos, tgt: Unit): 'front' | 'side' | 'rear' {
  const f = DIRS[tgt.face], dx = src.x - tgt.x, dy = src.y - tgt.y, along = f.x * dx + f.y * dy, across = Math.abs(f.x ? dy : dx);
  return Math.abs(along) >= across && along !== 0 ? (along > 0 ? 'front' : 'rear') : 'side';
}
const isRear = (s: BattleState, a: Unit, t: Unit) => !t.structure && !has(t, 'guard') && facingOf(a, t) === 'rear';
const allyNear = (s: BattleState, u: Unit) => s.units.some(o => o !== u && onBoard(o) && !o.structure && o.side === u.side && dist(o, u) === 1);
function cond(s: BattleState, c: Cond | undefined, me: Unit, other?: Unit, el?: Element): boolean {
  if (!c) return true;
  const t = tileAt(s, me).t;
  switch (c) {
    case 'highGround': return !!other && tileAt(s, me).elev > tileAt(s, other).elev;
    case 'targetMarked': return !!other && has(other, 'marked');
    case 'targetCold': return !!other && (has(other, 'chilled') || has(other, 'frozen'));
    case 'targetWet': return !!other && has(other, 'soaked');
    case 'notMoved': return me.turn.moved === 0;
    case 'moved4': return me.turn.moved >= 4;
    case 'isolated': return !!other && !allyNear(s, other);
    case 'targetFull': return !!other && other.hp === other.maxHp;
    case 'rear': return !!other && isRear(s, me, other);
    case 'front': return !!other && facingOf(other, me) === 'front';
    case 'newElement': return !!me.lastEl && !!el && me.lastEl !== el;
    case 'onCrystal': return t === 'crystal';
    case 'onIce': return t === 'ice';
    case 'onCold': return isCold(t);
    case 'inCover': return t === 'forest' || t === 'ruins';
    case 'belowHalf': return me.hp * 2 <= me.maxHp;
    case 'fullFocus': return me.focus >= me.focusMax;
    case 'adjacentAlly': return allyNear(s, me);
    default: return false;
  }
}
export interface DamageLine { label: string; n: number }
export interface Forecast { lines: DamageLine[]; min: number; max: number; mean: number; crit: number; rules: string[] }
const CRIT = 3;
/** Every modifier is itemised so the UI can show exactly why a number is what it is. */
export function forecast(s: BattleState, a: Unit, t: Unit, n: number, flat: boolean, el: Element, melee: boolean): Forecast {
  const L: DamageLine[] = [], add = (label: string, v: number) => { if (v) L.push({ label, n: v }); };
  add(flat ? 'Base' : 'Power', flat ? n : a.power);
  if (!flat) {
    add('Ability', n);
    const up = tileAt(s, a).elev - tileAt(s, t).elev;
    const wind = s.condition === 'highwind' ? 1 : 0;
    if (up > 0) add('High ground', melee ? 1 : 2 + wind); else if (up < 0 && !melee) add('Shooting uphill', -1 - wind);
    if (isRear(s, a, t)) add('From behind', 2);
    if (has(a, 'inspired')) add('Inspired', 2);
    if (has(a, 'weakened')) add('Weakened', -2);
    add('Fury', getStatus(a, 'fury')?.n ?? 0);
    const ch = getStatus(a, 'challenged'); if (ch && ch.src !== t.id) add('Challenged', -3);
    for (const p of a.passives) for (const d of PASSIVES[p].dmg ?? []) if (cond(s, d.when, a, t, el)) add(PASSIVES[p].name, d.n);
    for (const o of s.units) if (o !== a && onBoard(o) && o.side === a.side) for (const p of o.passives) { const au = PASSIVES[p].aura; if (au?.dmg && dist(o, a) <= au.r) add(PASSIVES[p].name, au.dmg); }
  }
  if (has(t, 'marked')) add('Marked', 2);
  const rules: string[] = [];
  for (const r of RULES) if (r.trigger === 'unit' && r.element === el && !t.structure && r.requiredTags.every(q => has(t, q as StatusId))) { rules.push(r.id); for (const e of r.effects) if (e.k === 'bonus') add(r.name, e.n); }
  if (el === 'physical') add('Armour', -t.armor);
  if (!has(t, 'exposed')) {
    const tt = tileAt(s, t).t; let d = TERRAIN[tt].defenseModifier;
    if (tt === 'ice' && hasFlag(t, 'mirrorIce')) d = 2;
    if (!(d > 0 && hasFlag(a, 'sightline') && has(t, 'marked'))) add(TERRAIN[tt].name, -d);
    if (!t.structure && allyNear(s, t)) add('Formation', -1);
  }
  if (has(t, 'guard')) add('Guard', -2);
  for (const p of t.passives) for (const d of PASSIVES[p].def ?? []) if (cond(s, d.when, t, a) && !(d.when === 'front' && has(t, 'exposed'))) add(PASSIVES[p].name, -d.n);
  for (const o of s.units) if (o !== t && onBoard(o) && o.side === t.side) for (const p of o.passives) { const au = PASSIVES[p].aura; if (au?.def && dist(o, t) <= au.r) add(PASSIVES[p].name, -au.def); }
  const sum = L.reduce((x, l) => x + l.n, 0);
  return { lines: L, min: Math.max(1, sum), max: Math.max(1, sum + 2), mean: Math.max(1, sum + 1), crit: t.structure ? 0 : has(t, 'marked') ? 25 : 10, rules };
}

// ---------- state mutation primitives ----------
function addStatus(c: Ctx, u: Unit, id: StatusId, dur: number, n = 1, src?: string, el?: Element) {
  if (!onBoard(u) || (u.structure && !['barrier', 'protected', 'guard', 'marked'].includes(id))) return;
  if (id === 'chilled' && hasFlag(u, 'warm')) return;
  const d = STATUS[id], cur = getStatus(u, id);
  if (cur) { cur.dur = Math.max(cur.dur, dur); cur.n = d.stacks ? Math.min(d.stacks, cur.n + n) : Math.max(cur.n, n); cur.src = src; if (el) cur.el = el; }
  else u.statuses.push({ id, dur, n: d.stacks ? Math.min(d.stacks, n) : n, src, el });
  if (id === 'soaked' && has(u, 'burning')) dropStatus(c, u, 'burning');
  c.ev.push({ e: 'status', id: u.id, s: id, n: getStatus(u, id)!.n });
  const s = src ? unitById(c.s, src) : undefined;
  if (id === 'chilled' && s && hasFlag(s, 'chillWeakens')) addStatus(c, u, 'weakened', 1, 1, src);
}
function dropStatus(c: Ctx, u: Unit, id: StatusId) {
  const i = u.statuses.findIndex(x => x.id === id); if (i < 0) return;
  u.statuses.splice(i, 1); c.ev.push({ e: 'statusEnd', id: u.id, s: id });
}
function heal(c: Ctx, u: Unit, n: number, src?: Unit) {
  const v = Math.min(n, u.maxHp - u.hp); if (v <= 0 || !onBoard(u)) return;
  u.hp += v; if (src) stat(c.s, src.id).heal += v; c.ev.push({ e: 'heal', id: u.id, n: v, hp: u.hp });
}
function hurt(c: Ctx, u: Unit, n: number, el: Element, src: Unit | null, why: string, crit = false) {
  if (!onBoard(u) || n <= 0) return;
  let absorbed = 0;
  const b = getStatus(u, 'barrier');
  if (b) { absorbed = Math.min(b.n, n); b.n -= absorbed; n -= absorbed; if (b.n <= 0) dropStatus(c, u, 'barrier'); }
  const before = u.hp;
  n = Math.min(n, u.hp);
  if (n >= u.hp && hasFlag(u, 'unbroken') && !u.battleOnce.includes('unbroken') && u.hp > 1) { n = u.hp - 1; u.battleOnce.push('unbroken'); c.ev.push({ e: 'note', id: u.id, text: 'Unbroken!' }); }
  u.hp -= n;
  stat(c.s, u.id).taken += n; if (src && src.side !== u.side) stat(c.s, src.id).dmg += n;
  c.ev.push({ e: 'damage', id: u.id, src: src?.id, n, absorbed, el, crit, hp: u.hp, why });
  if (el === 'frost') dropStatus(c, u, 'fury');
  if (u.hp <= 0) { fell(c, u, src); return; }
  if (n > 0) hooks(c, u, 'hurt', src ?? undefined);
  if (before * 2 > u.maxHp && u.hp * 2 <= u.maxHp) hooks(c, u, 'halfHp');
}
function fell(c: Ctx, u: Unit, src: Unit | null) {
  u.alive = false; u.hp = 0; u.statuses = [];
  c.ev.push({ e: 'down', id: u.id });
  if (u.def === 'ice_wall' || u.structure) c.s.terrainVersion++;
  if (u.charId) c.s.downed.push(u.charId);
  for (const o of c.s.units) if (o.alive) for (const st of o.statuses.slice()) if (st.src === u.id && STATUS[st.id].tick === 'source') dropStatus(c, o, st.id);
  if (src && src.alive && src.side !== u.side) { stat(c.s, src.id).kills++; hooks(c, src, 'kill', u); }
}
function hooks(c: Ctx, u: Unit, on: HookOn, other?: Unit) {
  if (c.depth >= MAX_HOOK_DEPTH || !onBoard(u)) return;
  for (const p of u.passives) for (const [i, h] of (PASSIVES[p].hooks ?? []).entries()) {
    if (h.on !== on || !cond(c.s, h.when, u, other)) continue;
    const key = p + i;
    if (h.once === 'turn' && u.turn.once.includes(key)) continue;
    if (h.once === 'battle' && u.battleOnce.includes(key)) continue;
    if (c.budget-- <= 0) return;
    if (h.once === 'turn') u.turn.once.push(key); else if (h.once === 'battle') u.battleOnce.push(key);
    c.ev.push({ e: 'note', id: u.id, text: h.label ?? PASSIVES[p].name });
    c.depth++;
    for (const fx of h.fx) applyEffect(c, fx, { src: u, pos: u, units: [u], tiles: [u], el: undefined, melee: true, single: true, name: PASSIVES[p].name });
    c.depth--;
  }
}
const isWet = (t: TerrainId) => t === 'shallow';
function enterTile(c: Ctx, u: Unit) {
  const t = tileAt(c.s, u);
  if (isWet(t.t) && !u.structure) addStatus(c, u, 'soaked', 2);
  if (t.fire) hurt(c, u, 2, 'fire', null, 'Burning ground');
}
function setTerrain(c: Ctx, p: Pos, to: TerrainId, rounds: number, mover?: boolean) {
  const t = tileAt(c.s, p); if (!walkable(t)) return false;
  const base = t.base ?? t.t;
  if (to === base) setTile(c, p, { t: to, base: undefined, until: undefined, fire: undefined });
  else setTile(c, p, { t: to, base, until: rounds, fire: undefined });
  c.s.terrainVersion++; c.ev.push({ e: 'terrain', tiles: [p], to });
  const u = unitAt(c.s, p); if (u && mover !== false) enterTile(c, u);
  return true;
}

// ---------- attacks ----------
interface Use { src: Unit; pos: Pos; pos2?: Pos; units: Unit[]; tiles: Pos[]; el?: Element; melee: boolean; single: boolean; name: string }
export function basicOf(u: Unit): AbilityDef | undefined {
  const a = u.abilities.map(i => ABILITIES[i]).find(x => x?.basic); return a && withImbue(u, a);
}
/** Equipment and imbue effects change the element of basic attacks. */
export function withImbue(u: Unit, a: AbilityDef): AbilityDef {
  if (!a.basic) return a;
  const el = getStatus(u, 'imbued')?.el ?? u.passives.map(p => PASSIVES[p].basicElement).find(Boolean);
  if (!el || el === a.element) return a;
  return { ...a, element: el, effects: el === 'frost' && !a.effects.some(e => e.k === 'status' && e.s === 'chilled') ? [...a.effects, { k: 'status', s: 'chilled', dur: 1 }] : a.effects };
}
export function rangeOf(s: BattleState, u: Unit, a: UseDef): [number, number] {
  let max = a.range[1]; const basic = (a as AbilityDef).basic;
  if (max >= 2 && a.effects.some(e => e.k === 'damage') && hasFlag(u, 'perch') && tileAt(s, u).elev >= 1) max += 2;
  if (basic && max >= 2 && hasFlag(u, 'longSight')) max += 1;
  return [a.range[0], max];
}
function strike(c: Ctx, a: Unit, t0: Unit, n: number, flat: boolean, el: Element, melee: boolean, single: boolean, name: string, counter = false) {
  let t = t0;
  if (single && !flat) { // interception
    const pr = getStatus(t, 'protected'), v = pr?.src ? unitById(c.s, pr.src) : undefined;
    if (v && v !== t && onBoard(v) && dist(v, t) <= 2 && !has(v, 'frozen')) { c.ev.push({ e: 'note', id: v.id, text: 'Intercepts!' }); t = v; hooks(c, v, 'protect', t0); }
  }
  const f = forecast(c.s, a, t, n, flat, el, melee);
  const crit = !c.expected && nextInt(c.s, 100) < f.crit, roll = c.expected ? 1 : nextInt(c.s, 3);
  const sum = f.lines.reduce((x, l) => x + l.n, 0);
  for (const id of f.rules) { const r = RULES.find(q => q.id === id)!; combo(c, a, r.id, r.name, t); for (const e of r.effects) if (e.k === 'consume') dropStatus(c, t, e.s); }
  hurt(c, t, Math.max(1, sum + roll + (crit ? CRIT : 0)), el, a, name, crit);
  if (el === 'fire' && hasFlag(a, 'embers')) addStatus(c, t, 'burning', 2, 2, a.id);
  for (const id of f.rules) for (const e of RULES.find(q => q.id === id)!.effects) {
    if (e.k === 'apply') addStatus(c, t, e.s, e.dur, e.n ?? 1, a.id);
    if (e.k === 'splash') for (const o of c.s.units) if (o !== t && onBoard(o) && o.side === t.side && dist(o, t) === 1) hurt(c, o, e.n, el, a, 'Refraction');
  }
  const rip = getStatus(t, 'riposte');
  if (!counter && melee && rip && onBoard(t) && onBoard(a) && dist(a, t) === 1 && !has(t, 'frozen')) {
    dropStatus(c, t, 'riposte'); c.ev.push({ e: 'note', id: t.id, text: 'Riposte!' });
    t.face = dirTo(t, a); strike(c, t, a, 0, false, 'physical', true, true, 'Riposte', true); hooks(c, t, 'counter', a);
  }
  return t;
}
function combo(c: Ctx, u: Unit, id: string, name: string, at: Pos) {
  c.ev.push({ e: 'combo', rule: id, name, at: { x: at.x, y: at.y } });
  if (u.side === 'player') c.s.combos[id] = (c.s.combos[id] ?? 0) + 1;
  hooks(c, u, 'combo');
}
function push(c: Ctx, src: Unit, t: Unit, n: number) {
  if (!onBoard(t) || t.structure) return;
  const d = DIRS[dirTo(src, t)], path: Pos[] = [{ x: t.x, y: t.y }]; let slam = false;
  for (let i = 0; i < n; i++) {
    const p = { x: t.x + d.x, y: t.y + d.y };
    if (!inBounds(c.s, p.x, p.y)) break;
    const tt = tileAt(c.s, p);
    if (!walkable(tt) || unitAt(c.s, p) || tt.elev > tileAt(c.s, t).elev + 1) { slam = true; break; }
    t.x = p.x; t.y = p.y; path.push(p);
  }
  if (path.length > 1) { c.ev.push({ e: 'move', id: t.id, path, kind: 'push' }); enterTile(c, t); }
  if (slam) hurt(c, t, 2 + (hasFlag(src, 'crush') ? 3 : 0), 'physical', src, 'Slammed');
}
function relocate(c: Ctx, u: Unit, p: Pos, kind: 'leap' | 'charge') {
  const from = { x: u.x, y: u.y }; u.face = dirTo(from, p); u.turn.moved += dist(from, p); u.x = p.x; u.y = p.y;
  c.ev.push({ e: 'move', id: u.id, path: [from, p], kind }); enterTile(c, u);
}
/** The tile a charge ends on: adjacent to the target along the line, if the way is clear. */
export function chargeEnd(s: BattleState, a: Pos, t: Pos): Pos | null {
  if (a.x !== t.x && a.y !== t.y) return null;
  const d = DIRS[dirTo(a, t)]; let p = { x: a.x, y: a.y };
  for (let i = 0; i < dist(a, t) - 1; i++) {
    const n = { x: p.x + d.x, y: p.y + d.y }, tn = tileAt(s, n);
    if (!walkable(tn) || unitAt(s, n) || Math.abs(tn.elev - tileAt(s, p).elev) > 1) return null;
    p = n;
  }
  return p;
}
/** Deterministically choose which ally answers a coordinated attack. */
export function bestStriker(s: BattleState, caller: Unit, t: Unit, bondOnly: boolean): Unit | null {
  let best: Unit | null = null, bv = -1;
  for (const o of s.units) {
    if (o === caller || !onBoard(o) || o.side !== caller.side || o.structure || has(o, 'frozen')) continue;
    if (bondOnly && o.charId !== caller.bond) continue;
    const b = basicOf(o); if (!b || !canTarget(s, o, b, t)) continue;
    const v = forecast(s, o, t, 0, false, b.element!, b.range[1] === 1).mean;
    if (v > bv) { bv = v; best = o; }
  }
  return best;
}
function objectiveTiles(s: BattleState): Pos[] { return s.objective.type === 'hold' || s.objective.type === 'escape' ? s.objective.tiles : []; }
export function summonCount(s: BattleState, side: Unit['side']) { return s.units.filter(u => onBoard(u) && u.side === side && u.life !== undefined).length; }

function applyEffect(c: Ctx, e: Effect, u: Use) {
  const s = c.s, src = u.src;
  let units = u.units;
  if ('to' in e && e.to) {
    if (e.to === 'self') units = [src];
    else if (e.to === 'team') units = s.units.filter(o => onBoard(o) && o.side === src.side && !o.structure);
    else if (e.to === 'foes') units = s.units.filter(o => onBoard(o) && o.side !== src.side && !o.structure);
    else if (e.to === 'objective') { const ts = objectiveTiles(s), c0 = ts.length ? ts : [src as Pos]; units = s.units.filter(o => onBoard(o) && o.side === src.side && !o.structure && c0.some(p => dist(p, o) <= 1)); }
  }
  switch (e.k) {
    case 'damage': for (const t of units.slice()) if (onBoard(t) && onBoard(src)) strike(c, src, t, e.n, !!e.flat, u.el ?? 'physical', u.melee, u.single, u.name); break;
    case 'heal': for (const t of units) heal(c, t, e.n, src); break;
    case 'status': for (const t of units) addStatus(c, t, e.s, e.dur, e.n ?? 1, src.id, e.el); break;
    case 'cleanse': for (const t of units) { const bad = t.statuses.filter(x => !STATUS[x.id].good); for (const b of e.to === 'self' ? bad.slice(0, 1) : bad) dropStatus(c, t, b.id); } break;
    case 'terrain': for (const p of u.tiles) { const t = tileAt(s, p); if (!['shallow', 'marsh', 'bridge', 'fort', 'ruins'].includes(t.t) && t.t !== e.t) setTerrain(c, p, e.t, e.dur); } break;
    case 'freezeWater': { const ps: Pos[] = []; s.tiles.forEach((t, i) => { if (t.t === 'shallow' || t.t === 'marsh') ps.push({ x: i % s.w, y: Math.floor(i / s.w) }); }); for (const p of ps) setTerrain(c, p, 'ice', e.dur, false); if (ps.length) combo(c, src, 'frozen_crossing', 'Frozen Crossing', ps[0]); break; }
    case 'mist': for (const p of u.tiles) setTile(c, p, { mist: Math.max(tileAt(s, p).mist ?? 0, e.dur) }); c.ev.push({ e: 'tilefx', tiles: u.tiles, fx: 'mist' }); break;
    case 'burnTile': burnTiles(c, u.tiles, e.dur); break;
    case 'elev': for (const p of u.tiles) { const t = tileAt(s, p); if (walkable(t) && t.elev < 3) { setTile(c, p, { elev: t.elev + e.n }); s.terrainVersion++; c.ev.push({ e: 'tilefx', tiles: [p], fx: 'elev' }); } } break;
    case 'push': for (const t of units.slice()) push(c, src, t, e.n); break;
    case 'leap': relocate(c, src, u.pos, 'leap'); break;
    case 'charge': { const end = chargeEnd(s, src, u.pos); if (end && !same(end, src)) relocate(c, src, end, 'charge'); break; }
    case 'reposition': { const t = units[0]; if (t && u.pos2) { const path = pathFrom(s, reachable(s, t, e.n), u.pos2); walk(c, t, path); } break; }
    case 'focus': for (const t of units) { if (t.focusMax) t.focus = Math.min(t.focusMax, t.focus + e.n); } break;
    case 'ap': for (const t of units) t.ap = Math.min(AP_MAX + 2, t.ap + e.n); break;
    case 'lose': for (const t of units) { const n = Math.min(e.n, t.hp - 1); if (n > 0) { t.hp -= n; c.ev.push({ e: 'damage', id: t.id, n, absorbed: 0, el: 'physical', hp: t.hp, why: u.name }); } } break;
    case 'summon': {
      if (summonCount(s, src.side) >= MAX_SUMMONS) break;
      const p = unitAt(s, u.pos) ? nearestFree(s, u.pos) : u.pos; if (!p) break;
      const n = makeUnit(s, e.unit, src.side, p, s.tier, { life: e.dur, face: src.face }); s.units.push(n); s.terrainVersion++;
      c.ev.push({ e: 'spawn', id: n.id }); break;
    }
    case 'allyStrike': for (const t of units.slice(0, 1)) {
      const a = bestStriker(s, src, t, !!e.bond); if (!a) break;
      const b = basicOf(a)!; a.face = dirTo(a, t); c.ev.push({ e: 'use', id: a.id, name: b.name, useId: b.id, el: b.element, target: { x: t.x, y: t.y }, tiles: [{ x: t.x, y: t.y }] });
      for (const fx of b.effects) applyEffect(c, fx, { src: a, pos: t, units: [t], tiles: [t], el: b.element, melee: b.range[1] === 1, single: true, name: b.name });
    } break;
    case 'delay': for (const t of units) { const i = s.order.indexOf(t.id); if (i > s.turnIdx) { s.order.splice(i, 1); s.order.push(t.id); c.ev.push({ e: 'note', id: t.id, text: 'Delayed' }); } } break;
    case 'advance': for (const t of units) { const i = s.order.indexOf(t.id); if (i > s.turnIdx + 1) { s.order.splice(i, 1); s.order.splice(s.turnIdx + 1, 0, t.id); c.ev.push({ e: 'note', id: t.id, text: 'Acts next' }); } } break;
    case 'draw': drawCards(c, e.n); break;
    case 'command': if (src.side === 'player') s.command = Math.min(s.commandMax, s.command + e.n); break;
  }
}
function burnTiles(c: Ctx, ps: Pos[], dur: number) {
  const lit: Pos[] = [];
  for (const p of ps) { const t = tileAt(c.s, p); if (!walkable(t) || t.t === 'shallow' || t.t === 'ice') continue; setTile(c, p, { fire: Math.max(t.fire ?? 0, dur), mist: undefined }); lit.push(p); const o = unitAt(c.s, p); if (o) { dropStatus(c, o, 'concealed'); hurt(c, o, 2, 'fire', null, 'Burning ground'); } }
  if (lit.length) { c.s.terrainVersion++; c.ev.push({ e: 'tilefx', tiles: lit, fx: 'fire' }); }
}
function drawCards(c: Ctx, n: number) {
  const d = c.s.deck; let k = 0;
  for (; k < n; k++) {
    if (d.hand.length >= HAND_MAX) break;
    if (!d.draw.length) { if (!d.discard.length) break; d.draw = c.expected ? d.discard : shuffle(c.s, d.discard); d.discard = []; }
    d.hand.push(d.draw.pop()!);
  }
  if (k) c.ev.push({ e: 'draw', n: k });
}
/** Element vs. terrain. Each rule fires at most once per tile per action; total triggers are budgeted. */
function tileRules(c: Ctx, el: Element, tiles: Pos[], src: Unit) {
  const rules = RULES.filter(r => r.trigger === 'tile' && r.element === el).sort((a, b) => a.priority - b.priority || (a.id < b.id ? -1 : 1));
  for (const r of rules) {
    let announced = false; const conducted = new Set<string>();
    for (const p of tiles) {
      const t = tileAt(c.s, p), tags = [...TERRAIN[t.t].interactionTags, ...(t.fire ? ['burning'] : [])], key = r.id + idx(c.s, p.x, p.y);
      if (!r.requiredTags.every(q => tags.includes(q)) || c.fired.has(key)) continue;
      if (r.stackingPolicy === 'once' && r.effects.some(e => e.k === 'focus' || e.k === 'conduct') && announced) continue;
      if (c.budget-- <= 0) return;
      c.fired.add(key);
      if (!announced) { announced = true; combo(c, src, r.id, r.name, p); }
      for (const e of r.effects) switch (e.k) {
        case 'setTerrain': setTerrain(c, p, e.t, r.duration + (e.t === 'ice' ? (hasFlag(src, 'permafrost') ? 2 : 0) + (c.lasting ? 1 : 0) + (c.s.condition === 'river' ? 1 : 0) : 0), false); break;
        case 'statusOnTile': { const o = unitAt(c.s, p); if (o) addStatus(c, o, e.s, e.dur, 1, src.id); break; }
        case 'burnTile': burnTiles(c, [p], r.duration + (c.s.condition === 'tinder' ? 1 : 0)); break;
        case 'mist': setTile(c, p, { mist: Math.max(t.mist ?? 0, r.duration), ...(r.id === 'smother' ? { fire: undefined } : {}) }); c.ev.push({ e: 'tilefx', tiles: [p], fx: 'mist' }); break;
        case 'blast': for (const o of c.s.units.slice()) if (onBoard(o) && dist(o, p) <= 1 && !c.fired.has(r.id + o.id)) { c.fired.add(r.id + o.id); hurt(c, o, e.n, el, src, r.name); } c.ev.push({ e: 'tilefx', tiles: [p], fx: 'spark' }); break;
        case 'focus': src.focus = Math.min(src.focusMax, src.focus + e.n + (has(src, 'resonant') ? 2 : 0) + (c.s.condition === 'resonance' ? 1 : 0)); break;
        case 'conduct': {
          const seen = new Set([idx(c.s, p.x, p.y)]), q = [p], hit: Pos[] = [];
          while (q.length) { const w = q.shift()!; hit.push(w); for (const d of DIRS) { const m = { x: w.x + d.x, y: w.y + d.y }; if (inBounds(c.s, m.x, m.y) && !seen.has(idx(c.s, m.x, m.y)) && tileAt(c.s, m).t === 'shallow') { seen.add(idx(c.s, m.x, m.y)); q.push(m); } } }
          c.ev.push({ e: 'tilefx', tiles: hit, fx: 'spark' });
          for (const w of hit) { const o = unitAt(c.s, w); if (o && o !== src && conducted.size < e.max && !conducted.has(o.id)) { conducted.add(o.id); hurt(c, o, e.n, 'storm', src, r.name); } }
          break;
        }
      }
    }
  }
}

// ---------- targeting ----------
export function areaTiles(s: BattleState, def: UseDef, from: Pos, pos: Pos): Pos[] {
  if (!def.area || def.area.shape === 'single') return [{ x: pos.x, y: pos.y }];
  if (def.area.shape === 'burst') return burst(s, pos, def.area.r).filter(p => tileAt(s, p).t !== 'wall');
  const d = DIRS[dirTo(from, pos)], out: Pos[] = [];
  for (let i = 1; i <= def.area.r; i++) { const p = { x: from.x + d.x * i, y: from.y + d.y * i }; if (!inBounds(s, p.x, p.y) || tileAt(s, p).t === 'wall') break; out.push(p); }
  return out;
}
export function targetError(s: BattleState, u: Unit, def: UseDef, pos: Pos): string | null {
  if (def.target === 'none') return null;
  if (!inBounds(s, pos.x, pos.y)) return 'Out of bounds';
  const d = dist(u, pos), [lo, hi] = rangeOf(s, u, def), t = unitAt(s, pos);
  if (def.target === 'self') return same(u, pos) ? null : 'Targets self';
  if (d < lo) return 'Too close'; if (d > hi) return 'Out of range';
  if (def.straight && u.x !== pos.x && u.y !== pos.y) return 'Must be in a straight line';
  if (def.target === 'enemy') {
    if (!t || t.side === u.side) return 'Needs an enemy';
    if (isConcealed(s, t) && d > 2) return 'Target is concealed';
  }
  if (def.target === 'ally' && (!t || t.side !== u.side || (t.structure && t.life !== undefined))) return 'Needs an ally';
  if (def.target === 'ally' && lo > 0 && t === u) return 'Needs another ally';
  if (def.target === 'tile' && !def.area && !walkable(tileAt(s, pos))) return 'Invalid ground';
  if (def.target === 'free' && (t || !walkable(tileAt(s, pos)))) return 'Tile must be free';
  if (def.los && !lineOfSight(s, u, pos)) return 'No line of sight';
  if (def.effects.some(e => e.k === 'charge') && !chargeEnd(s, u, pos)) return 'Path is blocked';
  const as = def.effects.find(e => e.k === 'allyStrike');
  if (as && as.k === 'allyStrike' && !bestStriker(s, u, t!, !!as.bond)) return as.bond ? 'Your partner cannot reach it' : 'No ally can reach it';
  if (def.effects.some(e => e.k === 'summon') && summonCount(s, u.side) >= MAX_SUMMONS) return 'Too many summons';
  return null;
}
export const canTarget = (s: BattleState, u: Unit, def: UseDef, pos: Pos) => targetError(s, u, def, pos) === null;
export function repositionTiles(s: BattleState, def: UseDef, pos: Pos): Map<number, unknown> | null {
  const e = def.effects.find(x => x.k === 'reposition'); if (!e || e.k !== 'reposition') return null;
  const t = unitAt(s, pos); return t ? destinations(s, t, has(t, 'rooted') ? 0 : e.n) : new Map();
}
export const cardCost = (u: Unit, c: CardDef) => Math.max(0, c.cost - (hasFlag(u, 'cheapCard') && !u.turn.cheap ? 1 : 0));
export const moveApCost = (s: BattleState, u: Unit, path: Pos[]) => (hasFlag(u, 'iceWalker') && !u.turn.iceUsed && path.some(p => tileAt(s, p).t === 'ice') ? 0 : 1);

/** Returns a reason the action is illegal, or null. Never mutates. */
export function validate(s: BattleState, a: Action): string | null {
  if (s.phase === 'COMPLETE') return 'Battle is over';
  if (s.phase !== 'AWAIT_ACTION') return 'Not accepting actions';
  if (a.expectedStateVersion !== s.stateVersion) return 'Stale action';
  const u = unitById(s, a.actorId);
  if (!u) return 'No such unit';
  if (!onBoard(u)) return 'Unit is not active';
  if (s.order[s.turnIdx] !== u.id) return 'Not this unit’s turn';
  const int = (p?: Pos) => !p || (Number.isInteger(p.x) && Number.isInteger(p.y));
  if (('target' in a && !int(a.target)) || ('target2' in a && !int(a.target2)) || ('to' in a && !int(a.to))) return 'Invalid position';
  switch (a.type) {
    case 'end': return null;
    case 'move': {
      if (!inBounds(s, a.to.x, a.to.y)) return 'Out of bounds';
      if (has(u, 'rooted')) return 'Rooted';
      const r = destinations(s, u); if (!r.has(idx(s, a.to.x, a.to.y))) return 'Cannot reach that tile';
      return u.ap < moveApCost(s, u, pathFrom(s, reachable(s, u), a.to)) ? 'Not enough action points' : null;
    }
    case 'ability': {
      if (!u.abilities.includes(a.abilityId) || !ABILITIES[a.abilityId]) return 'Unknown ability';
      const d = withImbue(u, ABILITIES[a.abilityId]);
      if ((u.cds[d.id] ?? 0) > 0) return `On cooldown (${u.cds[d.id]})`;
      if (u.ap < d.ap) return 'Not enough action points';
      if (u.focus < d.focus) return 'Not enough focus';
      return targetError(s, u, d, a.target);
    }
    case 'item': {
      const d = ITEMS[a.itemId]; if (!d) return 'Unknown item';
      if (u.ctrl !== 'human') return 'Cannot use items';
      if (!((s.items[a.itemId] ?? 0) > 0)) return 'None left';
      if (u.ap < d.ap) return 'Not enough action points';
      return targetError(s, u, d, a.target);
    }
    case 'card': {
      if (u.ctrl !== 'human') return 'Cannot play cards';
      const ci = s.deck.hand.find(c => c.uid === a.cardUid); if (!ci) return 'Card is not in hand';
      const d = resolveCard(ci.id, ci.up);
      if (s.command < cardCost(u, d)) return 'Not enough Command';
      const e = targetError(s, u, d, a.target); if (e) return e;
      const rt = repositionTiles(s, d, a.target);
      if (rt && (!a.target2 || !inBounds(s, a.target2.x, a.target2.y) || !rt.has(idx(s, a.target2.x, a.target2.y)))) return 'Choose a reachable destination';
      return null;
    }
    default: return 'Unknown action';
  }
}

// ---------- action resolution ----------
function walk(c: Ctx, u: Unit, path: Pos[]) {
  const s = c.s, done: Pos[] = [path[0]];
  const flush = () => { if (done.length > 1) { c.ev.push({ e: 'move', id: u.id, path: done.slice(), kind: 'walk' }); done.splice(0, done.length - 1); } };
  // A reaction can put a new unit in the way mid-walk. Then the walker stops on its last unshared tile.
  const othersAt = (p: Pos) => s.units.find(o => o !== u && onBoard(o) && same(o, p));
  let free = 0;
  for (let i = 1; i < path.length; i++) {
    const o = othersAt(path[i]); if (o && (o.side !== u.side || i === path.length - 1)) break;
    if (!o) free = i;
    u.face = dirTo(u, path[i]); u.x = path[i].x; u.y = path[i].y; u.turn.moved++; done.push(path[i]);
    const t = tileAt(s, u);
    if (t.fire) { flush(); enterTile(c, u); if (!onBoard(u)) return; } else if (isWet(t.t)) addStatus(c, u, 'soaked', 2);
    if (o) continue; // passing through an ally: no reactions resolve on a shared tile
    for (const o of s.units) {
      if (!onBoard(o) || o.side === u.side || !has(o, 'overwatch') || has(o, 'frozen')) continue;
      const b = basicOf(o); if (!b || !canTarget(s, o, b, u)) continue;
      flush(); dropStatus(c, o, 'overwatch'); o.face = dirTo(o, u);
      c.ev.push({ e: 'note', id: o.id, text: 'Overwatch!' }, { e: 'use', id: o.id, name: b.name, useId: b.id, el: b.element, target: { x: u.x, y: u.y }, tiles: [{ x: u.x, y: u.y }] });
      strike(c, o, u, 0, false, b.element!, b.range[1] === 1, true, 'Overwatch');
      if (!onBoard(u)) return;
    }
  }
  if (othersAt(u)) { u.x = path[free].x; u.y = path[free].y; done.push(path[free]); }
  flush();
}
function use(c: Ctx, u: Unit, d: UseDef, pos: Pos, pos2?: Pos, card = false) {
  const s = c.s, tiles = d.target === 'none' ? [{ x: u.x, y: u.y }] : areaTiles(s, d, u, pos);
  const who = d.who ?? (d.target === 'ally' || d.target === 'self' ? 'allies' : 'enemies');
  const selfSweep = d.target === 'self' && d.who === 'enemies';
  const units = tiles.map(p => unitAt(s, p)).filter((t): t is Unit => !!t && (who === 'all' || (who === 'allies') === (t.side === u.side)));
  if (!same(u, pos) && d.target !== 'none') u.face = dirTo(u, pos);
  c.ev.push({ e: 'use', id: u.id, name: d.name, useId: d.id, el: d.element, target: { x: pos.x, y: pos.y }, tiles, card });
  const ctx: Use = { src: u, pos, pos2, units, tiles, el: d.element, melee: d.range[1] <= 1 || selfSweep || d.effects.some(e => e.k === 'charge'), single: !d.area, name: d.name };
  for (const e of d.effects) applyEffect(c, e, ctx);
  if (d.element && d.element !== 'physical' && onBoard(u)) tileRules(c, d.element, d.target === 'self' ? [{ x: u.x, y: u.y }] : d.element === 'arcane' && tileAt(s, u).t === 'crystal' ? [u, ...tiles] : tiles, u);
  if (d.element) u.lastEl = d.element;
  const st = stat(s, u.id); st.uses[d.id] = (st.uses[d.id] ?? 0) + 1;
}

export function resolve(state: BattleState, a: Action, opts: { expected?: boolean } = {}): Result {
  const err = validate(state, a);
  if (err) return { ok: false, error: err, state, events: [] };
  const s = cloneState(state), c = mk(s, opts.expected), u = unitById(s, a.actorId)!;
  setPhase(s, 'VALIDATE_ACTION'); setPhase(s, 'RESOLVE_ACTION');
  s.stateVersion++; s.actions++;
  if (a.type !== 'end' && a.type !== 'move' && has(u, 'concealed')) { const d = a.type === 'ability' ? ABILITIES[a.abilityId] : null; if (d?.effects.some(e => e.k === 'damage')) dropStatus(c, u, 'concealed'); }
  if (a.type === 'move') {
    const path = pathFrom(s, reachable(s, u), a.to), ap = moveApCost(s, u, path);
    u.ap -= ap; if (!ap) u.turn.iceUsed = true;
    walk(c, u, path);
  } else if (a.type === 'ability') {
    const d = withImbue(u, ABILITIES[a.abilityId]);
    u.ap -= d.ap; u.focus -= d.focus; if (d.cooldown) u.cds[d.id] = d.cooldown; // 1 = once per turn, 2 = every other turn
    use(c, u, d, a.target, a.target2);
    if (d.id === 'rally' && hasFlag(u, 'medic')) { const t = unitAt(s, a.target); if (t) heal(c, t, 4, u); }
  } else if (a.type === 'item') {
    const d = ITEMS[a.itemId]; u.ap -= d.ap; s.items[a.itemId]--; use(c, u, d, a.target);
  } else if (a.type === 'card') {
    const i = s.deck.hand.findIndex(x => x.uid === a.cardUid), ci = s.deck.hand[i], d = resolveCard(ci.id, ci.up);
    s.command -= cardCost(u, d); u.turn.cheap = true; s.deck.hand.splice(i, 1);
    s.cardUses[ci.id] = (s.cardUses[ci.id] ?? 0) + 1; c.lasting = d.tags.includes('lasting');
    use(c, u, d, a.target, a.target2, true);
    (d.exhaust ? s.deck.gone : s.deck.discard).push(ci);
  }
  setPhase(s, 'PRESENT_EVENTS'); setPhase(s, 'CHECK_VICTORY');
  if (checkVictory(c)) return { ok: true, state: s, events: c.ev };
  if (a.type === 'end' || !onBoard(u)) { setPhase(s, 'TURN_END'); finishTurn(c, u); } else setPhase(s, 'AWAIT_ACTION');
  return { ok: true, state: s, events: c.ev };
}

// ---------- turn & round lifecycle ----------
function finishTurn(c: Ctx, first: Unit) {
  let u: Unit | undefined = first; const s = c.s;
  for (let guard = 0; guard < 400; guard++) {
    if (u && onBoard(u)) {
      hooks(c, u, 'turnEnd');
      for (const st of u.statuses.slice()) if (STATUS[st.id].tick === 'end' && --st.dur <= 0) dropStatus(c, u, st.id);
      for (const k of Object.keys(u.cds)) if (--u.cds[k] <= 0) delete u.cds[k];
      if (s.objective.type === 'escape' && s.round >= (s.objective.opens ?? 1) && u.side === 'player' && u.ctrl === 'human' && s.objective.tiles.some(p => same(p, u!))) { u.escaped = true; c.ev.push({ e: 'escape', id: u.id }); }
    }
    s.turnIdx++;
    while (s.turnIdx < s.order.length && !onBoard(unitById(s, s.order[s.turnIdx])!)) s.turnIdx++;
    if (s.turnIdx >= s.order.length) { setPhase(s, 'ROUND_END'); endRound(c); setPhase(s, 'CHECK_VICTORY'); if (checkVictory(c)) return; setPhase(s, 'ROUND_START'); startRound(c); }
    else { setPhase(s, 'CHECK_VICTORY'); if (checkVictory(c)) return; }
    setPhase(s, 'TURN_START');
    u = unitById(s, s.order[s.turnIdx])!;
    startTurn(c, u);
    setPhase(s, 'CHECK_VICTORY'); if (checkVictory(c)) return;
    if (onBoard(u)) { setPhase(s, 'AWAIT_ACTION'); return; }
    setPhase(s, 'TURN_END');
  }
  throw new Error('Turn loop did not settle');
}
function startTurn(c: Ctx, u: Unit) {
  const s = c.s; c.ev.push({ e: 'turn', id: u.id });
  u.turn = { moved: 0, once: [] };
  for (const o of s.units) if (onBoard(o)) for (const st of o.statuses.slice()) if (STATUS[st.id].tick === 'source' && st.src === u.id && --st.dur <= 0) dropStatus(c, o, st.id);
  u.ap = Math.max(0, AP_MAX + (has(u, 'hastened') ? 1 : 0) - (has(u, 'frozen') ? 2 : 0)); dropStatus(c, u, 'hastened');
  u.focus = Math.min(u.focusMax, u.focus + 1);
  const rg = getStatus(u, 'regen'); if (rg) heal(c, u, rg.n);
  const b = getStatus(u, 'burning'); if (b) hurt(c, u, b.n, 'fire', b.src ? unitById(s, b.src) ?? null : null, 'Burning');
  if (onBoard(u) && tileAt(s, u).fire) hurt(c, u, 2, 'fire', null, 'Burning ground');
  if (onBoard(u) && isWet(tileAt(s, u).t)) addStatus(c, u, 'soaked', 2);
  hooks(c, u, 'turnStart');
}
function endRound(c: Ctx) {
  const s = c.s, o = s.objective;
  if (o.type === 'hold') {
    const mine = s.units.some(u => onBoard(u) && u.side === 'player' && !u.structure && o.tiles.some(p => same(p, u))), theirs = s.units.some(u => onBoard(u) && u.side === 'enemy' && !u.structure && o.tiles.some(p => same(p, u)));
    if (mine && !theirs) { s.holdProgress++; c.ev.push({ e: 'hold', n: s.holdProgress, of: o.rounds }); }
  }
  const revert: Pos[] = [];
  s.tiles.forEach((t, i) => {
    const p = { x: i % s.w, y: Math.floor(i / s.w) };
    if (t.fire) setTile(c, p, { fire: t.fire > 1 ? t.fire - 1 : undefined });
    if (t.mist) setTile(c, p, { mist: t.mist > 1 ? t.mist - 1 : undefined });
    if (t.until !== undefined) { if (t.until <= 1) revert.push(p); else setTile(c, p, { until: t.until - 1 }); }
  });
  for (const p of revert) setTerrain(c, p, tileAt(s, p).base!, 0);
  for (const u of s.units) if (onBoard(u) && u.structure) for (const st of u.statuses.slice()) if (STATUS[st.id].tick === 'end' && --st.dur <= 0) dropStatus(c, u, st.id);
  for (const u of s.units) if (onBoard(u) && u.life !== undefined && --u.life <= 0) { u.alive = false; u.statuses = []; s.terrainVersion++; c.ev.push({ e: 'down', id: u.id }); }
}
function startRound(c: Ctx) {
  const s = c.s; s.round++; s.turnIdx = 0; c.ev.push({ e: 'round', round: s.round });
  const due = s.reinforcements.filter(r => r.round <= s.round); s.reinforcements = s.reinforcements.filter(r => r.round > s.round);
  for (const r of due) {
    const late: string[] = [];
    r.units.forEach((id, i) => { const p = nearestFree(s, r.at[i % r.at.length], 3); if (!p) { late.push(id); return; } const u = makeUnit(s, id, r.side ?? 'enemy', p, s.tier); s.units.push(u); c.ev.push({ e: 'spawn', id: u.id }); });
    if (late.length) s.reinforcements.push({ ...r, round: s.round + 1, units: late }); // blocked: arrive when there is room
  }
  s.order = s.units.filter(u => onBoard(u) && !u.structure).sort((a, b) => b.init - a.init || (a.side === b.side ? 0 : a.side === 'player' ? -1 : 1) || s.units.indexOf(a) - s.units.indexOf(b)).map(u => u.id);
  if (s.condition === 'longnight' && s.round % 3 === 0) { const n0 = c.ev.length; s.tiles.forEach((t, i) => { if (t.t === 'shallow') setTerrain(c, { x: i % s.w, y: Math.floor(i / s.w) }, 'ice', 2, false); }); if (c.ev.length > n0) c.ev.push({ e: 'note', text: 'The Long Night: the water freezes' }); }
  s.command = Math.min(s.commandMax, s.command + 2); drawCards(c, 1);
}
/** Precedence: victory is checked before defeat, but a side with nobody left standing cannot win. */
function checkVictory(c: Ctx): boolean {
  const s = c.s, o = s.objective, heroes = s.units.filter(u => u.ctrl === 'human'), standing = heroes.filter(onBoard), escaped = heroes.filter(u => u.escaped);
  const foes = s.units.filter(u => onBoard(u) && u.side === 'enemy' && !u.structure), pending = s.reinforcements.some(r => (r.side ?? 'enemy') === 'enemy');
  const routed = foes.length === 0 && !pending;
  const done = (outcome: 'victory' | 'defeat', reason: string) => { s.outcome = outcome; s.outcomeReason = reason; c.ev.push({ e: 'end', outcome, reason }); setPhase(s, 'COMPLETE'); return true; };
  const tagged = (tag: string) => s.units.filter(u => u.tag === tag);
  const lost = s.protect.find(t => tagged(t).length && !tagged(t).some(onBoard));
  if (standing.length || escaped.length) {
    if (!lost) {
      if (o.type === 'slay' && !tagged(o.tag).some(onBoard)) return done('victory', 'The commander has fallen.');
      if (o.type === 'destroy' && !tagged(o.tag).some(onBoard)) return done('victory', 'The objective is destroyed.');
      if (o.type === 'hold' && s.holdProgress >= o.rounds) return done('victory', 'The ground is held.');
      if (o.type === 'escape' && (escaped.length >= o.count || (escaped.length > 0 && !standing.length))) return done('victory', 'The squad is through.');
      if (o.type === 'survive' && s.round > o.rounds) return done('victory', 'You outlasted them.');
      if (routed) return done('victory', 'The field is yours.');
    }
  }
  if (!standing.length) return done('defeat', 'Your squad has fallen.');
  if (lost) return done('defeat', 'You failed to protect ' + (tagged(lost)[0]?.name ?? lost) + '.');
  if (s.round > (s.roundLimit ?? HARD_ROUND_CAP)) return done('defeat', 'Time ran out.');
  return false;
}
export function beginBattle(s: BattleState): Result {
  const c = mk(s); setPhase(s, 'ROUND_START');
  s.deck.draw = shuffle(s, s.deck.draw); drawCards(c, 3);
  for (const u of s.units) hooks(c, u, 'battleStart');
  startRound(c); setPhase(s, 'TURN_START'); startTurn(c, unitById(s, s.order[0])!); setPhase(s, 'CHECK_VICTORY'); if (!checkVictory(c)) setPhase(s, 'AWAIT_ACTION');
  return { ok: true, state: s, events: c.ev };
}
export const activeUnit = (s: BattleState): Unit | undefined => unitById(s, s.order[s.turnIdx]);
export const objectiveText = (s: BattleState): string => {
  const o = s.objective;
  switch (o.type) {
    case 'rout': return 'Defeat all enemies'; case 'slay': return `Defeat ${s.units.find(u => u.tag === o.tag)?.name ?? 'the commander'}`;
    case 'hold': return `Hold the marked ground: ${s.holdProgress}/${o.rounds} rounds`; case 'survive': return `Survive until the end of round ${o.rounds} (now ${s.round})`;
    case 'escape': return s.round < (o.opens ?? 1) ? `The way out opens in round ${o.opens}. End a turn there with ${o.count} heroes` : `Reach the exit: ${s.units.filter(u => u.escaped).length}/${o.count} escaped`; case 'destroy': return `Destroy: ${s.units.filter(u => u.tag === o.tag && onBoard(u)).length} remaining`;
  }
};
export { astar };
