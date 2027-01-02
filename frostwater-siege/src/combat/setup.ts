import type { BattleState, Bonus, CardInst, Difficulty, Objective, Pos, Reinforcement, Side, TerrainId, Tile, Unit } from '../core/types.ts';
import { CLASSES, HEROES } from '../content/units.ts';
import { PASSIVES } from '../content/passives.ts';
import type { Character } from '../campaign/types.ts';
import { makeUnit } from './engine.ts';
import { idx } from './grid.ts';

// Map legend. Capitals are raised one level above their lower-case form.
export const LEGEND: Record<string, [TerrainId, number]> = {
  '.': ['snow', 0], ',': ['snow', 1], r: ['stone', 0], R: ['stone', 1], b: ['bridge', 0], f: ['forest', 0], T: ['forest', 1], u: ['ruins', 0], U: ['ruins', 1],
  h: ['highland', 1], H: ['highland', 2], '~': ['shallow', 0], W: ['deep', 0], i: ['ice', 0], F: ['fort', 1], m: ['marsh', 0], c: ['crystal', 0], C: ['crystal', 1],
  a: ['ash', 0], A: ['ash', 1], '#': ['wall', 0],
};
export type Placed = [def: string, x: number, y: number, tag?: string];
export interface EncounterSpec {
  id: string; name: string; brief: string; map: string[]; start: [number, number][]; enemies: Placed[]; allies?: Placed[];
  objective: Objective; protect?: string[]; bonuses?: Bonus[]; reinforcements?: Reinforcement[]; roundLimit?: number; tier: number;
  kind?: 'intro' | 'standard' | 'elite' | 'boss'; tips?: string[];
}
export function parseMap(rows: string[]): { w: number; h: number; tiles: Tile[] } {
  const w = rows[0].length;
  const tiles = rows.flatMap((r, y) => { if (r.length !== w) throw new Error(`Map row ${y} has width ${r.length}, expected ${w}`); return [...r].map(ch => { const l = LEGEND[ch]; if (!l) throw new Error('Unknown map glyph ' + ch); return { t: l[0], elev: l[1] } as Tile; }); });
  return { w, h: rows.length, tiles };
}
/** Mirror a spec top-to-bottom: cheap, always-legal layout variety driven by the campaign seed. */
export function flipSpec(s: EncounterSpec): EncounterSpec {
  const H = s.map.length - 1, fp = (p: Pos): Pos => ({ x: p.x, y: H - p.y }), fu = (p: Placed): Placed => [p[0], p[1], H - p[2], p[3]];
  const o = s.objective;
  return { ...s, map: s.map.slice().reverse(), start: s.start.map(([x, y]) => [x, H - y]), enemies: s.enemies.map(fu), allies: s.allies?.map(fu), objective: 'tiles' in o ? { ...o, tiles: o.tiles.map(fp) } : o, reinforcements: s.reinforcements?.map(r => ({ ...r, at: r.at.map(fp) })) };
}
export const xpFor = (level: number) => 60 + level * 30; // xp needed to go from `level` to the next
export const MAX_LEVEL = 8;
/** Derived stats for a character; the single place level, equipment and injuries become numbers. */
export function heroStats(ch: Character) {
  const c = CLASSES[ch.classId], passives = [...ch.skills.map(id => c.nodes.find(n => n.id === id)?.passive), ch.equipment.weapon, ch.equipment.relic].filter((x): x is string => !!x);
  const sum = (k: keyof NonNullable<(typeof PASSIVES)[string]['stat']>) => passives.reduce((a, p) => a + (PASSIVES[p].stat?.[k] ?? 0), 0);
  const L = ch.level - 1;
  return {
    passives, abilities: [...c.abilities, ...ch.skills.map(id => c.nodes.find(n => n.id === id)?.ability).filter((x): x is string => !!x)],
    maxHp: Math.max(5, c.hp + L * 2 + sum('maxHp') - (ch.injuries.includes('wound') ? 4 : 0)), power: c.power + Math.floor(L / 2) + sum('power') - (ch.injuries.includes('arm') ? 1 : 0), armor: c.armor + sum('armor'),
    move: Math.max(2, c.move + sum('move') - (ch.injuries.includes('leg') ? 1 : 0)), init: c.init + sum('init'), focusMax: c.focus + sum('focusMax'), focusStart: Math.ceil(c.focus / 2) + sum('focusStart'),
  };
}
export interface BattleOpts { seed: number; difficulty: Difficulty; deck: CardInst[]; commandBonus?: number; items?: Record<string, number>; startBarrier?: number; powerBonus?: number; bondPairs?: [string, string][] }
export function createBattle(spec: EncounterSpec, party: Character[], o: BattleOpts): BattleState {
  const m = parseMap(spec.map);
  const s: BattleState = {
    schema: 1, id: spec.id, seed: o.seed, rng: o.seed >>> 0, stateVersion: 0, phase: 'INITIALIZE', round: 0, ...m, terrainVersion: 0, units: [], order: [], turnIdx: 0, nextId: 1,
    objective: spec.objective, holdProgress: 0, protect: spec.protect ?? [], roundLimit: spec.roundLimit, bonuses: spec.bonuses ?? [], reinforcements: spec.reinforcements ?? [],
    deck: { draw: o.deck.slice(), hand: [], discard: [], gone: [] }, command: 1 + (o.commandBonus ?? 0), commandMax: 6, items: { ...(o.items ?? {}) }, difficulty: o.difficulty, tier: spec.tier,
    outcome: null, outcomeReason: '', combos: {}, downed: [], stats: {}, cardUses: {}, actions: 0,
  };
  const used = new Set<number>();
  const place = (x: number, y: number, what: string) => { const i = idx(s, x, y); if (used.has(i)) throw new Error(`${spec.id}: overlapping spawn for ${what} at ${x},${y}`); used.add(i); };
  party.forEach((ch, i) => {
    const [x, y] = spec.start[i]; place(x, y, ch.name);
    const st = heroStats(ch), c = CLASSES[ch.classId], partner = o.bondPairs?.find(p => p.includes(ch.id))?.find(p => p !== ch.id);
    const u: Unit = {
      id: 'u' + s.nextId++, name: HEROES[ch.id]?.name.split(' ')[0] ?? ch.name, side: 'player', ctrl: 'human', def: ch.classId, look: c.look, charId: ch.id, x, y, face: 0, hp: st.maxHp, maxHp: st.maxHp, power: st.power, armor: st.armor, move: st.move, init: st.init,
      ap: 0, focus: Math.min(st.focusMax, st.focusStart), focusMax: st.focusMax, abilities: partner ? [...st.abilities, 'bond_strike'] : st.abilities, cds: {}, statuses: [], passives: st.passives, alive: true, structure: false,
      personality: 'vanguard', turn: { moved: 0, once: [] }, battleOnce: [], bond: partner,
    };
    if (o.powerBonus) u.power += o.powerBonus;
    if (o.startBarrier) u.statuses.push({ id: 'barrier', dur: 2, n: o.startBarrier, src: u.id });
    s.units.push(u);
  });
  const add = (list: Placed[], side: Side) => { for (const [def, x, y, tag] of list) { place(x, y, def); s.units.push(makeUnit(s, def, side, { x, y }, spec.tier, tag ? { tag } : {})); } };
  add(spec.allies ?? [], 'player'); add(spec.enemies, 'enemy');
  return s;
}
