import type { BattleState, Pos, Tile, Unit } from '../core/types.ts';
import { TERRAIN } from '../content/terrain.ts';
import { PASSIVES } from '../content/passives.ts';
import type { Flag, StatusId, Status } from '../core/types.ts';

export const DIRS: Pos[] = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
export const idx = (s: { w: number }, x: number, y: number) => y * s.w + x;
export const inBounds = (s: { w: number; h: number }, x: number, y: number) => x >= 0 && y >= 0 && x < s.w && y < s.h;
export const tileAt = (s: BattleState, p: Pos): Tile => s.tiles[idx(s, p.x, p.y)];
export const dist = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const same = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
export const onBoard = (u: Unit) => u.alive && !u.escaped;
export const unitAt = (s: BattleState, p: Pos): Unit | undefined => s.units.find(u => u.alive && !u.escaped && u.x === p.x && u.y === p.y);
export const unitById = (s: BattleState, id: string): Unit | undefined => s.units.find(u => u.id === id);
export const getStatus = (u: Unit, id: StatusId): Status | undefined => u.statuses.find(x => x.id === id);
export const has = (u: Unit, id: StatusId) => u.statuses.some(x => x.id === id);
export const hasFlag = (u: Unit, f: Flag) => u.passives.some(p => PASSIVES[p].flags?.includes(f));
export const isConcealed = (s: BattleState, u: Unit) => has(u, 'concealed') || !!tileAt(s, u).mist || (s.condition === 'dusk' && !u.structure && tileAt(s, u).t === 'forest' && !tileAt(s, u).fire);
export const walkable = (t: Tile) => TERRAIN[t.t].traversable;
export const dirTo = (a: Pos, b: Pos): number => {
  const dx = b.x - a.x, dy = b.y - a.y;
  return Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 0 : 2) : dy >= 0 ? 1 : 3;
};

/** Movement points to step from a to b for this unit, or Infinity. */
export function stepCost(s: BattleState, u: Unit | null, a: Pos, b: Pos): number {
  const ta = tileAt(s, a), tb = tileAt(s, b);
  if (!walkable(tb)) return Infinity;
  const climb = tb.elev - ta.elev, climber = !!u && hasFlag(u, 'climber');
  if (!climber && (climb > 1 || climb < -2)) return Infinity;
  const base = TERRAIN[tb.t].movementCost;
  return (u && hasFlag(u, 'pathfinder') ? 1 : base) + (climber ? 0 : Math.max(0, climb));
}
export const moveBudget = (u: Unit) => (has(u, 'rooted') ? 0 : Math.max(1, u.move - (has(u, 'chilled') ? 2 : 0)));

export interface Reach { cost: number; prev: number; steps: number }
/** Dijkstra over reachable tiles. Ties resolve by (cost, hazard, steps, tile index), so paths are deterministic. */
export function reachable(s: BattleState, u: Unit, budget = moveBudget(u)): Map<number, Reach> {
  const out = new Map<number, Reach>(), key = new Map<number, number>();
  const block = new Set<number>();
  for (const o of s.units) if (onBoard(o) && o.side !== u.side) block.add(idx(s, o.x, o.y));
  const start = idx(s, u.x, u.y);
  out.set(start, { cost: 0, prev: -1, steps: 0 }); key.set(start, 0);
  const open = [start], done = new Set<number>();
  while (open.length) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) { const d = key.get(open[i])! - key.get(open[bi])!; if (d < 0 || (d === 0 && open[i] < open[bi])) bi = i; }
    const c = open.splice(bi, 1)[0];
    if (done.has(c)) continue;
    done.add(c);
    const cr = out.get(c)!, p = { x: c % s.w, y: Math.floor(c / s.w) };
    for (const d of DIRS) {
      const n = { x: p.x + d.x, y: p.y + d.y };
      if (!inBounds(s, n.x, n.y)) continue;
      const ni = idx(s, n.x, n.y);
      if (done.has(ni) || block.has(ni)) continue;
      const cost = cr.cost + stepCost(s, u, p, n);
      if (cost > budget) continue;
      const k = key.get(c)! + (cost - cr.cost) * 10000 + (s.tiles[ni].fire ? 100 : 0) + 1;
      if (k < (key.get(ni) ?? Infinity)) { key.set(ni, k); out.set(ni, { cost, prev: c, steps: cr.steps + 1 }); open.push(ni); }
    }
  }
  return out;
}
export function pathFrom(s: BattleState, r: Map<number, Reach>, to: Pos): Pos[] {
  const path: Pos[] = [];
  let i = idx(s, to.x, to.y);
  while (i >= 0) { path.push({ x: i % s.w, y: Math.floor(i / s.w) }); i = r.get(i)!.prev; }
  return path.reverse();
}
/** Destinations a unit may legally end on. */
export function destinations(s: BattleState, u: Unit, budget?: number): Map<number, Reach> {
  const r = reachable(s, u, budget), res = new Map(r);
  for (const o of s.units) if (onBoard(o)) res.delete(idx(s, o.x, o.y));
  return res;
}

/** A* between two points (terrain only unless `u` blocks matter). Returns [] when unreachable. */
export function astar(s: BattleState, u: Unit | null, from: Pos, to: Pos): Pos[] {
  const start = idx(s, from.x, from.y), goal = idx(s, to.x, to.y);
  const g = new Map<number, number>([[start, 0]]), prev = new Map<number, number>(), open = new Set([start]), closed = new Set<number>();
  const f = (i: number) => g.get(i)! + dist({ x: i % s.w, y: Math.floor(i / s.w) }, to);
  while (open.size) {
    let c = -1, bf = Infinity;
    for (const i of open) { const v = f(i); if (v < bf || (v === bf && i < c)) { bf = v; c = i; } }
    if (c === goal) { const path: Pos[] = []; let i: number | undefined = c; while (i !== undefined) { path.push({ x: i % s.w, y: Math.floor(i / s.w) }); i = prev.get(i); } return path.reverse(); }
    open.delete(c); closed.add(c);
    const p = { x: c % s.w, y: Math.floor(c / s.w) };
    for (const d of DIRS) {
      const n = { x: p.x + d.x, y: p.y + d.y };
      if (!inBounds(s, n.x, n.y)) continue;
      const ni = idx(s, n.x, n.y); if (closed.has(ni)) continue;
      const ng = g.get(c)! + stepCost(s, u, p, n);
      if (ng < (g.get(ni) ?? Infinity)) { g.set(ni, ng); prev.set(ni, c); open.add(ni); }
    }
  }
  return [];
}
/** Movement cost from every tile to the nearest goal, ignoring units. Cached per tile array, which is copy-on-write. */
const fieldCache = new WeakMap<Tile[], Map<string, Float64Array>>();
export function distanceField(s: BattleState, goals: Pos[]): Float64Array {
  let m = fieldCache.get(s.tiles); if (!m) fieldCache.set(s.tiles, (m = new Map()));
  const key = goals.map(g => idx(s, g.x, g.y)).sort((a, b) => a - b).join(',');
  const hit = m.get(key); if (hit) return hit;
  const d = new Float64Array(s.w * s.h).fill(Infinity), open: number[] = [];
  for (const g of goals) { d[idx(s, g.x, g.y)] = 0; open.push(idx(s, g.x, g.y)); }
  for (let qi = 0; qi < open.length; qi++) { // label-correcting search; the boards are small
    const c = open[qi], p = { x: c % s.w, y: Math.floor(c / s.w) };
    for (const q of DIRS) {
      const n = { x: p.x + q.x, y: p.y + q.y };
      if (!inBounds(s, n.x, n.y)) continue;
      const ni = idx(s, n.x, n.y), nd = d[c] + stepCost(s, null, n, p);
      if (nd < d[ni]) { d[ni] = nd; open.push(ni); }
    }
  }
  if (m.size > 300) m.clear();
  m.set(key, d); return d;
}

/** Bresenham line in canonical order, so sight is symmetric. Excludes endpoints. */
function between(a: Pos, b: Pos): Pos[] {
  const [p, q] = a.y < b.y || (a.y === b.y && a.x <= b.x) ? [a, b] : [b, a];
  const out: Pos[] = [], dx = Math.abs(q.x - p.x), dy = Math.abs(q.y - p.y), sx = p.x < q.x ? 1 : -1, sy = p.y < q.y ? 1 : -1;
  let x = p.x, y = p.y, err = dx - dy;
  while (x !== q.x || y !== q.y) { const e2 = 2 * err; if (e2 > -dy) { err -= dy; x += sx; } if (e2 < dx) { err += dx; y += sy; } if (x !== q.x || y !== q.y) out.push({ x, y }); }
  return out;
}
const EYE = 1.2;
export function lineOfSight(s: BattleState, a: Pos, b: Pos): boolean {
  const ha = tileAt(s, a).elev + EYE, hb = tileAt(s, b).elev + EYE, total = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  for (const p of between(a, b)) {
    const t = tileAt(s, p), f = Math.hypot(p.x - a.x, p.y - a.y) / total;
    let top = t.elev + TERRAIN[t.t].visibilityModifier;
    const o = unitAt(s, p); if (o && o.def === 'ice_wall') top = t.elev + 2;
    if (top > ha + (hb - ha) * f) return false;
  }
  return true;
}
export function burst(s: BattleState, c: Pos, r: number): Pos[] {
  const out: Pos[] = [];
  for (let y = c.y - r; y <= c.y + r; y++) for (let x = c.x - r; x <= c.x + r; x++) if (inBounds(s, x, y) && dist(c, { x, y }) <= r) out.push({ x, y });
  return out;
}
/** Nearest legal empty tile, breadth-first with fixed direction order. */
export function nearestFree(s: BattleState, from: Pos, maxR = 6): Pos | null {
  const seen = new Set<number>([idx(s, from.x, from.y)]), q: Pos[] = [from];
  while (q.length) {
    const p = q.shift()!;
    if (walkable(tileAt(s, p)) && !unitAt(s, p)) return p;
    for (const d of DIRS) { const n = { x: p.x + d.x, y: p.y + d.y }; if (inBounds(s, n.x, n.y) && walkable(tileAt(s, n)) && !seen.has(idx(s, n.x, n.y)) && dist(n, from) <= maxR) { seen.add(idx(s, n.x, n.y)); q.push(n); } }
  }
  return null;
}
