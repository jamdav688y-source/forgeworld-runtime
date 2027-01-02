import { beginBattle } from '../src/combat/engine.ts'; import { createBattle, type EncounterSpec, type Placed } from '../src/combat/setup.ts'; import { makeCharacter } from '../src/campaign/campaign.ts';
import type { Action, BattleState, Pos, Objective } from '../src/core/types.ts'; import { resolve, activeUnit } from '../src/combat/engine.ts'; import { STARTER_DECKS } from '../src/content/cards.ts';
export const deck = (ids = STARTER_DECKS.river_guard.cards) => ids.map((id, i) => ({ uid: 'c' + i, id }));
export function arena(o: { map?: string[]; heroes?: string[]; at?: [number, number][]; enemies?: Placed[]; allies?: Placed[]; objective?: Objective; protect?: string[]; skills?: Record<string, string[]>; seed?: number; cards?: string[]; items?: Record<string, number>; rein?: EncounterSpec['reinforcements']; raw?: boolean } = {}): BattleState {
  const spec: EncounterSpec = { id: 't', name: 't', brief: '', map: o.map ?? Array(6).fill('..........'), start: o.at ?? [[1, 1], [1, 2], [1, 3], [1, 4]], enemies: o.enemies ?? [['thrall', 8, 4]], allies: o.allies, objective: o.objective ?? { type: 'rout' }, protect: o.protect, tier: 0, reinforcements: o.rein };
  const s = createBattle(spec, (o.heroes ?? ['maera']).map(h => { const c = makeCharacter(h); c.skills = o.skills?.[h] ?? []; return c; }), { seed: o.seed ?? 7, difficulty: 'standard', deck: deck(o.cards), items: o.items });
  return o.raw ? s : beginBattle(s).state;
}
export const U = (s: BattleState, def: string) => s.units.find(u => u.def === def || u.charId === def)!;
/** Give a unit the turn directly, with full resources: lets a rule be tested in isolation. */
export function turnOf(s: BattleState, def: string): BattleState { const u = U(s, def), n = structuredClone(s); const i = n.order.indexOf(u.id); if (i < 0) n.order.unshift(u.id); n.turnIdx = n.order.indexOf(u.id); const m = U(n, def); m.ap = 3; m.focus = m.focusMax; m.turn = { moved: 0, once: [] }; n.command = 6; return n; }
type Strip<T> = T extends unknown ? Omit<T, 'actorId' | 'expectedStateVersion'> : never;
export const act = (s: BattleState, a: Strip<Action>, expected = true) => resolve(s, { ...a, actorId: activeUnit(s)!.id, expectedStateVersion: s.stateVersion } as Action, { expected });
export const must = (s: BattleState, a: Strip<Action>, expected = true) => { const r = act(s, a, expected); if (!r.ok) throw new Error(r.error); return r; };
export const hold = (s: BattleState, id: string) => { const n = structuredClone(s); n.deck.hand = [{ uid: 'H', id }]; n.deck.draw = []; n.deck.discard = []; return n; };
export const P = (x: number, y: number): Pos => ({ x, y });
