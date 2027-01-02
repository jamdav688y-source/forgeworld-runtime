// Commander AI. Generates legal actions, simulates them through the same resolve() the player uses,
// scores the results with named, personality-weighted components, and never sees future dice.
import type { AbilityDef, Action, BattleState, Difficulty, Personality, Pos, Unit, UseDef } from '../core/types.ts';
import { ABILITIES, ITEMS } from '../content/abilities.ts';
import { resolveCard } from '../content/cards.ts';
import { TERRAIN } from '../content/terrain.ts';
import { PASSIVES } from '../content/passives.ts';
import { hashSeed } from '../core/rng.ts';
import { activeUnit, areaTiles, basicOf, canTarget, cardCost, rangeOf, repositionTiles, resolve, withImbue } from '../combat/engine.ts';
import { burst, destinations, dist, distanceField, has, idx, onBoard, tileAt, unitAt } from '../combat/grid.ts';

export interface Weights { objective: number; combat: number; protection: number; terrain: number; position: number; resource: number; exposure: number; opportunity: number }
const W = (objective: number, combat: number, protection: number, terrain: number, position: number, resource: number, exposure: number, opportunity: number): Weights => ({ objective, combat, protection, terrain, position, resource, exposure, opportunity });
export const PERSONALITIES: Record<Personality, { name: string; blurb: string; w: Weights }> = {
  sentinel: { name: 'The Sentinel', blurb: 'Protects objectives and waits in strong ground. Makes you come to it.', w: W(1.6, 1.0, 1.0, 1.6, 0.45, 0.4, 0.9, 1) },
  vanguard: { name: 'The Vanguard', blurb: 'Pressures weak formations and accepts losses to take space.', w: W(0.9, 1.25, 0.5, 0.5, 1.5, 0.3, 0.3, 1) },
  oracle: { name: 'The Oracle', blurb: 'Keeps its distance, saves focus and looks for combinations.', w: W(0.8, 1.15, 0.6, 0.9, 0.9, 1.0, 1.2, 1) },
  marshal: { name: 'The Marshal', blurb: 'Keeps the group together and protects its wounded.', w: W(1.0, 1.0, 1.7, 0.9, 0.8, 0.6, 1.0, 1) },
  raider: { name: 'The Raider', blurb: 'Flanks, isolates and disrupts objectives.', w: W(1.3, 1.2, 0.3, 0.6, 1.5, 0.3, 0.5, 1) },
};
/** Difficulty changes how well the AI thinks, never its stats. */
export const SKILL: Record<Difficulty, { depth: number; beam: number; noise: number; coordination: number; risk: number }> = {
  story: { depth: 1, beam: 1, noise: 0.35, coordination: 0.4, risk: 0.3 },
  standard: { depth: 2, beam: 5, noise: 0.08, coordination: 0.8, risk: 0.8 },
  hard: { depth: 3, beam: 7, noise: 0, coordination: 1, risk: 1 },
};
export const MAX_NODES = 900;

const VALUABLE = (s: BattleState, u: Unit): number => {
  const tagged = !!u.tag && ((s.objective.type === 'slay' || s.objective.type === 'destroy') ? s.objective.tag === u.tag : s.protect.includes(u.tag));
  return u.structure ? (tagged ? 1.8 : 0.25) : (u.commander ? 1.8 : u.life !== undefined ? 0.6 : 1) + (tagged ? 0.8 : 0);
};
const STATUS_W: Record<string, number> = { guard: .06, protected: .08, riposte: .1, overwatch: .16, marked: -.14, exposed: -.1, chilled: -.07, frozen: -.34, burning: -.1, soaked: -.05, rooted: -.12, inspired: .12, hastened: .2, concealed: .1, weakened: -.12, fury: .05, revealed: -.02, challenged: -.1, regen: .1, imbued: .04, resonant: .04 };
function worth(s: BattleState, u: Unit): number {
  if (!onBoard(u)) return u.escaped ? 1.2 : 0;
  let v = 0.45 + 0.55 * (u.hp / u.maxHp);
  for (const st of u.statuses) v += st.id === 'barrier' ? Math.min(st.n, u.maxHp) / u.maxHp * 0.45 : (STATUS_W[st.id] ?? 0) * (u.structure ? 0.2 : 1);
  return Math.max(0.05, v) * VALUABLE(s, u);
}
export type Parts = Record<keyof Weights, number>;
/** Normalised components (roughly -2..2 each) from the acting side's point of view. */
export function evaluate(s: BattleState, me: Unit): Parts {
  const P: Parts = { objective: 0, combat: 0, protection: 0, terrain: 0, position: 0, resource: 0, exposure: 0, opportunity: 0 };
  if (s.outcome) P.objective += (s.outcome === 'victory') === (me.side === 'player') ? 50 : -50;
  const foes: Unit[] = [], pals: Unit[] = [];
  for (const u of s.units) { const mine = u.side === me.side; P.combat += (mine ? 1 : -1) * worth(s, u); if (onBoard(u)) (mine ? pals : foes).push(u); }
  P.combat *= 2;
  P.resource = (me.focusMax ? me.focus / me.focusMax : 0) * 0.3 + (me.side === 'player' ? s.command * 0.05 : 0);
  if (!onBoard(me)) return P;
  const t = tileAt(s, me), o = s.objective, basic = basicOf(me), reach = basic ? rangeOf(s, me, basic) : [1, 1];
  P.terrain = TERRAIN[t.t].defenseModifier * 0.14 + t.elev * (reach[1] > 1 ? 0.2 : 0.08) - (t.fire ? 0.5 : 0) + (t.t === 'crystal' && me.passives.some(p => PASSIVES[p].hooks?.some(h => h.when === 'onCrystal')) ? 0.5 : 0);
  // distance to the best target, measured by travel cost and adjusted for weapon reach
  let near = Infinity;
  for (const f of foes) {
    if (f.structure && !f.tag) continue;
    const v = VALUABLE(s, f), d = distanceField(s, [f])[idx(s, me.x, me.y)], gap = Math.max(0, (d === Infinity ? 40 : d) - reach[1]) + Math.max(0, reach[0] - dist(me, f)) * 2;
    near = Math.min(near, gap / (0.6 + 0.4 * v) + (f.hp / f.maxHp) * 0.8);
  }
  P.position = near === Infinity ? 0 : -near * 0.09;
  let adj = 0, hurtPal = 0;
  for (const p of pals) if (p !== me && !p.structure) { const d = dist(p, me); if (d === 1) adj++; if (d <= 2 && p.hp * 2 < p.maxHp) hurtPal++; }
  P.protection = Math.min(2, adj) * 0.12 + hurtPal * 0.05;
  for (const f of foes) { if (f.structure || has(f, 'frozen')) continue; const b = basicOf(f); if (b && dist(f, me) <= f.move + b.range[1]) P.exposure -= (f.power / Math.max(4, me.hp)) * 0.35; }
  if (o.type === 'hold' || o.type === 'escape') {
    const d = distanceField(s, o.tiles)[idx(s, me.x, me.y)], k = Math.min(30, d);
    if (o.type === 'hold') { const on = k === 0; P.objective += -k * 0.06 + (on ? 0.5 : 0) + (me.side === 'player' ? s.holdProgress * 1.5 : -s.holdProgress * 1.5); }
    else P.objective += me.side === 'player' ? (me.ctrl === 'human' ? -k * 0.14 : 0) : -k * 0.03;
  }
  if (s.protect.length) for (const u of s.units) if (u.tag && s.protect.includes(u.tag) && onBoard(u)) P.objective -= Math.min(20, dist(me, u)) * (me.side === 'player' ? 0.012 : 0.03);
  return P;
}
const total = (p: Parts, w: Weights, risk: number, coord: number) => p.objective * w.objective + p.combat * w.combat + p.protection * w.protection * coord + p.terrain * w.terrain * 0.6 + p.position * w.position + p.resource * w.resource * 0.5 + p.exposure * w.exposure * risk + p.opportunity * w.opportunity;

function usePositions(s: BattleState, u: Unit, d: UseDef): Pos[] {
  const foes = s.units.filter(o => onBoard(o) && o.side !== u.side), pals = s.units.filter(o => onBoard(o) && o.side === u.side && !o.structure);
  const ok = (p: Pos) => canTarget(s, u, d, p), at = (o: Unit): Pos => ({ x: o.x, y: o.y });
  switch (d.target) {
    case 'none': case 'self': return [at(u)];
    case 'enemy': return foes.map(at).filter(ok);
    case 'ally': return pals.map(at).filter(ok);
    case 'free': {
      const r = burst(s, u, rangeOf(s, u, d)[1]).filter(ok);
      const near = (p: Pos) => Math.min(99, ...foes.map(f => dist(f, p)));
      return r.sort((a, b) => near(a) - near(b) || a.y - b.y || a.x - b.x).slice(0, d.effects.some(e => e.k === 'leap') ? 12 : 4);
    }
    case 'tile': {
      const seen = new Map<number, [Pos, number]>(), r = rangeOf(s, u, d)[1], freezes = d.element === 'frost', helps = d.who === 'allies';
      for (const p of burst(s, u, r)) {
        if (!ok(p)) continue;
        let v = 0; for (const q of areaTiles(s, d, u, p)) { const o = unitAt(s, q), t = tileAt(s, q); if (o) v += (o.side !== u.side) !== helps ? 3 : -2; if (freezes && t.t === 'shallow') v += 0.6; }
        if (v > 0) seen.set(idx(s, p.x, p.y), [p, v]);
      }
      return [...seen.values()].sort((a, b) => b[1] - a[1] || a[0].y - b[0].y || a[0].x - b[0].x).slice(0, 6).map(x => x[0]);
    }
  }
}
/** Layer 1: candidate legal actions for the active unit. */
export function legalActions(s: BattleState, opt: { cards?: boolean } = {}): Action[] {
  const u = activeUnit(s); if (!u || s.phase !== 'AWAIT_ACTION') return [];
  const v = s.stateVersion, out: Action[] = [];
  const affordable = (d: AbilityDef) => u.ap >= d.ap && u.focus >= d.focus && !(u.cds[d.id] > 0);
  for (const id of u.abilities) { const d = withImbue(u, ABILITIES[id]); if (affordable(d)) for (const p of usePositions(s, u, d)) out.push({ type: 'ability', actorId: u.id, abilityId: id, target: p, expectedStateVersion: v }); }
  if (opt.cards && u.ctrl === 'human') {
    const seen = new Set<string>();
    for (const c of s.deck.hand) {
      const d = resolveCard(c.id, c.up), k = c.id + c.up; if (seen.has(k) || s.command < cardCost(u, d)) continue; seen.add(k);
      for (const p of usePositions(s, u, d)) {
        const rt = repositionTiles(s, d, p);
        if (rt) { const foes = s.units.filter(o => onBoard(o) && o.side !== u.side); for (const i of [...rt.keys()].sort((a, b) => a - b).filter((_, k2) => k2 % 3 === 0).slice(0, 4)) if (foes.length) out.push({ type: 'card', actorId: u.id, cardUid: c.uid, target: p, target2: { x: i % s.w, y: Math.floor(i / s.w) }, expectedStateVersion: v }); }
        else out.push({ type: 'card', actorId: u.id, cardUid: c.uid, target: p, expectedStateVersion: v });
      }
    }
    for (const [id, n] of Object.entries(s.items)) if (n > 0 && u.ap >= 1) for (const p of usePositions(s, u, ITEMS[id])) out.push({ type: 'item', actorId: u.id, itemId: id, target: p, expectedStateVersion: v });
  }
  if (u.ap >= 1 && !has(u, 'rooted')) for (const i of destinations(s, u).keys()) out.push({ type: 'move', actorId: u.id, to: { x: i % s.w, y: Math.floor(i / s.w) }, expectedStateVersion: v });
  out.push({ type: 'end', actorId: u.id, expectedStateVersion: v });
  return out;
}
export interface Plan { action: Action; score: number; line: Action[]; parts: Parts; nodes: number; alternatives: { label: string; score: number }[] }
export const describe = (s: BattleState, a: Action): string => a.type === 'move' ? `move to ${a.to.x},${a.to.y}` : a.type === 'end' ? 'end turn' : a.type === 'ability' ? `${ABILITIES[a.abilityId].name} at ${a.target.x},${a.target.y}` : a.type === 'card' ? `card ${s.deck.hand.find(c => c.uid === a.cardUid)?.id}` : `item ${a.itemId}`;
/** Layers 2–4: beam search over this unit's turn. */
export function plan(s: BattleState, opt: { difficulty?: Difficulty; cards?: boolean } = {}): Plan {
  const u = activeUnit(s)!, sk = SKILL[opt.difficulty ?? s.difficulty], w = PERSONALITIES[u.personality].w;
  const base = evaluate(s, u), baseScore = total(base, w, sk.risk, sk.coordination);
  interface Node { st: BattleState; line: Action[]; score: number; parts: Parts; closed: boolean }
  let nodes = 0;
  const grow = (n: Node): Node[] => {
    const out: Node[] = [];
    for (const a of legalActions(n.st, opt)) {
      if (nodes >= MAX_NODES) break;
      if (a.type === 'end') { out.push({ ...n, line: [...n.line, a], closed: true, score: n.score }); continue; }
      if (a.type === 'move' && n.line.at(-1)?.type === 'move' && n.line.length > 1) continue;
      const r = resolve(n.st, a, { expected: true }); nodes++;
      if (!r.ok) continue;
      const m = r.state.units.find(x => x.id === u.id)!, parts = evaluate(r.state, m);
      let sc = total(parts, w, sk.risk, sk.coordination);
      if (a.type === 'card') sc -= 0.05; if (a.type === 'item') sc -= 0.12;
      if (a.type === 'move') sc -= 0.01 * (n.line.length + 1);
      if (sk.noise) sc += ((hashSeed(s.seed, s.stateVersion, describe(n.st, a)) % 1000) / 1000 - 0.5) * sk.noise;
      const stillMine = activeUnit(r.state)?.id === u.id && r.state.phase === 'AWAIT_ACTION';
      out.push({ st: r.state, line: [...n.line, a], score: sc, parts, closed: !stillMine });
    }
    return out;
  };
  const root: Node = { st: s, line: [], score: baseScore, parts: base, closed: false };
  let front = [root]; const first = grow(root); let all = first.slice();
  const order = (a: Node, b: Node) => b.score - a.score || a.line.length - b.line.length;
  first.sort(order);
  const pickBeam = (ns: Node[]) => { const open = ns.filter(n => !n.closed).sort(order), moves = open.filter(n => n.line.at(-1)!.type === 'move').slice(0, Math.ceil(sk.beam / 2)), acts = open.filter(n => n.line.at(-1)!.type !== 'move').slice(0, sk.beam); return [...acts, ...moves]; };
  front = pickBeam(first);
  for (let d = 1; d < sk.depth && nodes < MAX_NODES; d++) { const next = front.flatMap(grow); all.push(...next); front = pickBeam(next); }
  // Opportunity cost: ending with unspent action points is only right when nothing improves the position.
  all.sort(order);
  const best = all[0] ?? { ...root, line: [{ type: 'end', actorId: u.id, expectedStateVersion: s.stateVersion } as Action] };
  return { action: best.line[0], score: best.score - baseScore, line: best.line, parts: best.parts, nodes, alternatives: first.slice(0, 5).map(n => ({ label: describe(s, n.line[0]), score: +(n.score - baseScore).toFixed(3) })) };
}
/** What a revealed enemy would do if it acted right now. Uses the same planner. */
export function predictIntent(s: BattleState, id: string): Plan | null {
  const u = s.units.find(x => x.id === id); if (!u || !onBoard(u) || u.structure || s.phase !== 'AWAIT_ACTION') return null;
  const st: BattleState = { ...s, order: [id], turnIdx: 0, units: s.units.map(x => x.id === id ? { ...x, ap: 3 - (has(x, 'frozen') ? 2 : 0), turn: { moved: 0, once: [] } } : x) };
  return plan(st);
}
