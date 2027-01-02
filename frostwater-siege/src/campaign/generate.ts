// Seeded encounter generation for Expedition and Skirmish. Every map is validated before use; failures reroll deterministically.
import type { Bonus, CardInst, Difficulty, Objective, Pos, BattleState, CardUpgrade, GameEvent } from '../core/types.ts';
import { hashSeed, nextInt, pick, shuffle } from '../core/rng.ts';
import type { ConditionId } from '../content/world.ts';
import { CARDS, STARTER_DECKS } from '../content/cards.ts';
import { EQUIPMENT } from '../content/passives.ts';
import { COMMANDER_AI, UNITS } from '../content/units.ts';
import { TERRAIN } from '../content/terrain.ts';
import { beginBattle } from '../combat/engine.ts';
import { createBattle, parseMap, type EncounterSpec, type Placed } from '../combat/setup.ts';
import { astar } from '../combat/grid.ts';
import { makeCharacter } from './campaign.ts';
import type { Character } from './types.ts';

export interface Biome { id: string; name: string; region: string; fill: [string, number][]; condition: ConditionId; foes: string[]; boss: string }
export const BIOMES: Record<string, Biome> = Object.fromEntries(([
  { id: 'crossing', name: 'The Crossing', region: 'r1', fill: [['f', 9], ['u', 5], ['r', 8], ['h', 5]], condition: 'river', foes: ['reaver', 'bowman', 'hound', 'witch', 'thrall'], boss: 'cmd_bridge' },
  { id: 'highland', name: 'The Heights', region: 'r2', fill: [['h', 16], [',', 8], ['f', 6], ['H', 5], ['#', 2]], condition: 'highwind', foes: ['hound', 'bowman', 'reaver', 'thrall', 'witch'], boss: 'cmd_gale' },
  { id: 'ashen', name: 'The Marches', region: 'r3', fill: [['a', 20], ['f', 9], ['m', 7], ['A', 4]], condition: 'tinder', foes: ['berserker', 'cinder', 'reaver', 'shaman', 'thrall'], boss: 'cmd_ash' },
  { id: 'hollow', name: 'The Hollowwood', region: 'r4', fill: [['f', 24], ['T', 5], ['m', 5], ['u', 4]], condition: 'dusk', foes: ['stalker', 'shaman', 'bowman', 'hound', 'thrall'], boss: 'cmd_root' },
  { id: 'crystal', name: 'The Reach', region: 'r5', fill: [['c', 13], ['C', 5], ['u', 5], ['h', 4]], condition: 'resonance', foes: ['sentinel', 'shardcaller', 'witch', 'stalker', 'crown_knight'], boss: 'cmd_glass' },
] as Biome[]).map(b => [b.id, b]));
export const FOE_COST: Record<string, number> = { reaver: 2, thrall: 3, bowman: 2, hound: 2, witch: 3, berserker: 3, cinder: 3, stalker: 3, shaman: 3, sentinel: 4, shardcaller: 3, crown_knight: 5 };
export type ObjType = 'rout' | 'hold' | 'survive' | 'escape' | 'destroy' | 'slay';
export interface GenOpts { seed: number; biome: string; objective: ObjType; budget: number; tier: number }
const W = 12, H = 9;
function attempt(o: GenOpts, n: number): EncounterSpec {
  const h = { rng: hashSeed(o.seed, o.biome, o.objective, n) }, b = BIOMES[o.biome], g: string[][] = Array.from({ length: H }, () => Array(W).fill('.'));
  const blob = (ch: string, size: number) => { let x = 2 + nextInt(h, W - 4), y = nextInt(h, H); for (let i = 0; i < size; i++) { if (x >= 0 && y >= 0 && x < W && y < H) g[y][x] = ch; if (nextInt(h, 2)) x += nextInt(h, 3) - 1; else y += nextInt(h, 3) - 1; } };
  for (const [ch, pct] of b.fill) { let left = Math.round((pct / 100) * W * H); while (left > 0) { const k = Math.min(left, 2 + nextInt(h, 4)); blob(ch, k); left -= k; } }
  const river = o.biome === 'crossing' || nextInt(h, 3) === 0;
  if (river) { let x = 5 + nextInt(h, 2); const bridges = new Set([2 + nextInt(h, 5)]); for (let y = 0; y < H; y++) { for (let k = 0; k < 3; k++) g[y][Math.min(W - 1, x + k)] = bridges.has(y) ? 'b' : k === 1 && nextInt(h, 3) ? 'W' : '~'; if (!bridges.has(y)) x = Math.max(4, Math.min(7, x + nextInt(h, 3) - 1)); } }
  const start: [number, number][] = [[1, 4], [1, 3], [1, 5], [0, 4], [0, 3]];
  for (const [x, y] of start) if (!'.r'.includes(g[y][x])) g[y][x] = '.';
  const occupied = new Set(start.map(([x, y]) => y * W + x));
  const free = (x0: number, x1: number): Pos | null => { const cells = shuffle(h, Array.from({ length: (x1 - x0) * H }, (_, i) => ({ x: x0 + (i % (x1 - x0)), y: Math.floor(i / (x1 - x0)) }))); for (const p of cells) { const ch = g[p.y][p.x]; if (!'W#~'.includes(ch) && !occupied.has(p.y * W + p.x)) { occupied.add(p.y * W + p.x); return p; } } return null; };
  let objective: Objective = { type: 'rout' }; const enemies: Placed[] = []; let roundLimit: number | undefined;
  if (o.objective === 'hold') { const cx = 7 + nextInt(h, 2), cy = 3 + nextInt(h, 3), tiles = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([dx, dy]) => ({ x: cx + dx, y: cy + dy })); for (const t of tiles) g[t.y][t.x] = 'r'; objective = { type: 'hold', tiles, rounds: 2 }; }
  if (o.objective === 'escape') { const tiles = [3, 4, 5].map(y => ({ x: W - 1, y })); for (const t of tiles) g[t.y][t.x] = 'r'; objective = { type: 'escape', tiles, count: 3, opens: 3 }; roundLimit = 10; }
  if (o.objective === 'survive') objective = { type: 'survive', rounds: 5 };
  if (o.objective === 'destroy') { for (let i = 0; i < 2; i++) { const p = free(6, W); if (p) enemies.push([o.biome === 'ashen' ? 'brazier' : 'anchor', p.x, p.y, 'target']); } objective = { type: 'destroy', tag: 'target' }; }
  let budget = o.budget;
  if (o.objective === 'slay') { const p = free(8, W)!; enemies.push([b.boss, p.x, p.y, 'boss']); objective = { type: 'slay', tag: 'boss' }; budget -= 5; }
  const late: string[] = [];
  while (budget >= 2) { const c = b.foes.filter(f => FOE_COST[f] <= budget); if (!c.length) break; const f = pick(h, c); budget -= FOE_COST[f]; if (o.objective === 'survive' && enemies.length >= 3 || enemies.length >= 7) late.push(f); else { const p = free(7, W); if (p) enemies.push([f, p.x, p.y]); } }
  const spare = free(W - 2, W) ?? { x: W - 1, y: 4 };
  const bonuses: Bonus[] = [pick(h, [{ type: 'noDown' }, { type: 'fast', rounds: 7 }] as Bonus[]), { type: 'combos', n: 3 }];
  return { id: `gen_${o.seed}_${n}`, name: `${pick(h, ['Broken', 'Silent', 'White', 'Bitter', 'Lantern', 'Hollow', 'Crooked', 'Last'])} ${pick(h, ['Ford', 'Mile', 'Watch', 'Gate', 'Hollow', 'Stair', 'Field', 'Cairn'])}`, brief: BIOMES[o.biome].name, map: g.map(r => r.join('')), start, enemies, objective, bonuses, roundLimit, tier: o.tier,
    kind: o.objective === 'slay' ? 'boss' : 'standard', reinforcements: late.length ? [{ round: 3, units: late, at: [spare] }] : undefined };
}
/** Problems with a generated (or authored) encounter; empty means playable. */
export function validateEncounter(e: EncounterSpec): string[] {
  const errs: string[] = [], m = parseMap(e.map), seen = new Set<string>();
  const ok = (x: number, y: number) => x >= 0 && y >= 0 && x < m.w && y < m.h && TERRAIN[m.tiles[y * m.w + x].t].traversable;
  const s = { ...m, units: [] } as unknown as BattleState, from = { x: e.start[0][0], y: e.start[0][1] };
  const place = (x: number, y: number, w: string) => { if (!ok(x, y)) errs.push(`${w} on illegal tile ${x},${y}`); if (seen.has(x + ',' + y)) errs.push(`${w} overlaps at ${x},${y}`); seen.add(x + ',' + y); };
  const reach = (p: Pos, w: string) => { if (ok(p.x, p.y) && !astar(s, null, from, p).length) errs.push(`${w} unreachable at ${p.x},${p.y}`); };
  if (e.start.length < 4) errs.push('Too few start tiles');
  e.start.forEach(([x, y]) => { place(x, y, 'start'); reach({ x, y }, 'start'); });
  for (const [d, x, y] of [...(e.allies ?? []), ...e.enemies]) { place(x, y, d); reach({ x, y }, d); }
  if ('tiles' in e.objective) for (const p of e.objective.tiles) { if (!ok(p.x, p.y)) errs.push('objective on illegal tile'); reach(p, 'objective'); }
  for (const r of e.reinforcements ?? []) for (const p of r.at) { if (!ok(p.x, p.y)) errs.push(`reinforcement on illegal tile ${p.x},${p.y}`); reach(p, 'reinforcement'); }
  if (!e.enemies.some(([d]) => !UNITS[d].structure)) errs.push('No enemies');
  // more than one way through: removing any single tile on the shortest path to the first enemy must not seal the map (bridges excepted on bigger fronts)
  const first = e.enemies.find(([d]) => !UNITS[d].structure);
  if (first) { const path = astar(s, null, from, { x: first[1], y: first[2] }); const mid = path[Math.floor(path.length / 2)]; if (mid && path.length > 4) { const tiles = m.tiles.slice(); tiles[mid.y * m.w + mid.x] = { t: 'wall', elev: 0 }; if (!astar({ ...s, tiles } as BattleState, null, from, { x: first[1], y: first[2] }).length) errs.push('Only one route'); } }
  return errs;
}
export function generate(o: GenOpts): EncounterSpec {
  for (let n = 0; n < 60; n++) { const e = attempt(o, n); if (!validateEncounter(e).length) return e; }
  throw new Error('Generator could not satisfy constraints for seed ' + o.seed);
}

// ---------- expedition ----------
export const EXPEDITION_STAGES = 7;
export interface StageOption { biome: string; objective: ObjType; budget: number; tier: number; seed: number; spoils: 'card' | 'equipment' | 'training' }
export interface Expedition {
  schema: 2; seed: number; stage: number; difficulty: Difficulty; party: Character[]; hp: Record<string, number>; collection: CardInst[]; nextUid: number;
  options: StageOption[]; battle: BattleState | null; current: StageOption | null; reward: { kind: string; id: string; up?: CardUpgrade }[] | null; armoury: string[]; over: null | 'won' | 'lost'; score: number; history: { stage: number; biome: string; objective: string; rounds: number; won: boolean }[];
}
function rollOptions(x: Expedition): StageOption[] {
  const h = { rng: hashSeed(x.seed, 'stage', x.stage) }, last = x.stage === EXPEDITION_STAGES - 1, mid = x.stage === 3, was = x.history[x.history.length - 1], biomes = shuffle(h, Object.keys(BIOMES).filter(b => b !== was?.biome)), objs = shuffle(h, (['rout', 'hold', 'survive', 'escape', 'destroy'] as ObjType[]).filter(o => o !== was?.objective)), spoils = shuffle(h, ['card', 'equipment', 'training'] as const);
  return [0, 1].map(i => ({ biome: biomes[i], objective: last || (mid && i === 0) ? 'slay' : objs[i], budget: 8 + x.stage * 2 + (i === 1 ? 1 : 0), tier: Math.min(4, Math.floor(x.stage * 0.65)), seed: hashSeed(x.seed, x.stage, i), spoils: spoils[i] }));
}
export function newExpedition(seed: number, party: string[], difficulty: Difficulty, starter: string): Expedition {
  if (party.length !== 4 || new Set(party).size !== 4) throw new Error('An expedition needs four different heroes');
  const x: Expedition = { schema: 2, seed: seed >>> 0, stage: 0, difficulty, party: party.map(p => makeCharacter(p, 2)), hp: {}, collection: [], nextUid: 1, options: [], battle: null, current: null, reward: null, armoury: [], over: null, score: 0, history: [] };
  x.collection = STARTER_DECKS[starter].cards.map(id => ({ uid: 'x' + x.nextUid++, id }));
  x.options = rollOptions(x); return x;
}
export function startStage(x: Expedition, i: number): { state: BattleState; events: GameEvent[]; spec: EncounterSpec } {
  if (x.over || x.battle || x.reward || !x.options[i]) throw new Error('Cannot start that stage');
  const o = x.options[i], spec = generate({ ...o });
  const s = createBattle(spec, x.party, { seed: o.seed, difficulty: x.difficulty, deck: x.collection, commandBonus: 1 }); s.condition = BIOMES[o.biome].condition;
  for (const u of s.units) if (u.charId && x.hp[u.charId] !== undefined) u.hp = Math.max(1, Math.min(u.maxHp, x.hp[u.charId]));
  const r = beginBattle(s); x.battle = r.state; x.current = o; return { ...r, spec };
}
export function finishStage(x: Expedition): { won: boolean; points: number } {
  const s = x.battle, o = x.current; if (!s || s.phase !== 'COMPLETE' || !o) throw new Error('The battle is not over');
  const won = s.outcome === 'victory', combos = Object.values(s.combos).reduce((a, b) => a + b, 0);
  x.battle = null; x.current = null; x.history.push({ stage: x.stage, biome: o.biome, objective: o.objective, rounds: s.round, won });
  if (!won) { x.over = 'lost'; return { won, points: 0 }; }
  const points = 100 + o.budget * 5 + Math.max(0, 8 - s.round) * 10 + combos * 5 - s.downed.length * 20; x.score += points;
  for (const u of s.units) if (u.charId) x.hp[u.charId] = Math.min(u.maxHp, (u.alive || u.escaped ? u.hp : 0) + Math.ceil(u.maxHp * 0.4)); // rest between stages
  for (const ch of x.party) { ch.level = Math.min(8, ch.level + 1); ch.skillPoints++; ch.battles++; }
  const h = { rng: hashSeed(x.seed, 'spoils', x.stage) };
  if (x.stage === EXPEDITION_STAGES - 1) { x.over = 'won'; x.stage++; return { won, points }; }
  const have = new Set([...x.armoury, ...x.party.flatMap(p => [p.equipment.weapon, p.equipment.relic])]);
  if (o.spoils === 'equipment') x.reward = shuffle(h, Object.keys(EQUIPMENT).filter(e => !have.has(e))).slice(0, 3).map(id => ({ kind: 'equipment', id }));
  else if (o.spoils === 'training') { const ups = shuffle(h, x.collection.filter(c => !c.up)).slice(0, 3); x.reward = ups.map(c => ({ kind: 'upgrade', id: c.uid, up: pick(h, CARDS[c.id].upgrades) })); }
  else x.reward = shuffle(h, Object.values(CARDS).filter(c => c.rarity !== 'common')).slice(0, 3).map(c => ({ kind: 'card', id: c.id }));
  return { won, points };
}
export function claimStage(x: Expedition, i: number) {
  const r = x.reward?.[i]; if (!r) throw new Error('No such reward');
  if (r.kind === 'card') x.collection.push({ uid: 'x' + x.nextUid++, id: r.id }); else if (r.kind === 'equipment') x.armoury.push(r.id); else { const c = x.collection.find(k => k.uid === r.id)!; c.up = r.up; }
  x.reward = null; x.stage++; x.options = rollOptions(x);
}
export const foeName = (id: string) => UNITS[id].name;
export const commanderStyle = (id: string) => COMMANDER_AI[id];
