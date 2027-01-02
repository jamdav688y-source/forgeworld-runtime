// Campaign rules. Every mutation goes through a function here that validates first and throws CampaignError when refused.
import type { BattleState, CardInst, CardUpgrade, Difficulty } from '../core/types.ts';
import { hashSeed, nextInt, pick, shuffle } from '../core/rng.ts';
import { CARDS, DECK_SIZE, STARTER_DECKS, validateDeck } from '../content/cards.ts';
import { ITEMS } from '../content/abilities.ts';
import { EQUIPMENT } from '../content/passives.ts';
import { CLASSES, HEROES } from '../content/units.ts';
import { ENCOUNTERS } from '../content/encounters.ts';
import { BUILDINGS, EVENTS, NODE_NEXT, OATHS, REGIONS, type Consequence, type Choice } from '../content/world.ts';
import { beginBattle } from '../combat/engine.ts';
import { createBattle, flipSpec, heroStats, MAX_LEVEL, xpFor, type EncounterSpec } from '../combat/setup.ts';
import type { BuildingId, Campaign, Character, FactionId, Injury, Resource, RewardOption } from './types.ts';
import type { GameEvent, Bonus } from '../core/types.ts';

export class CampaignError extends Error {}
const need = (ok: unknown, msg: string): void => { if (!ok) throw new CampaignError(msg); };
export const makeCharacter = (id: string, level = 1): Character => { const h = HEROES[id]; return { id, name: h.name, classId: h.classId, level, experience: 0, skillPoints: level - 1, skills: [], equipment: {}, injuries: [], battles: 0 }; };
const addCard = (c: Campaign, id: string, up?: CardUpgrade): CardInst => { const k: CardInst = { uid: 'c' + c.nextUid++, id, ...(up ? { up } : {}) }; c.collection.push(k); if (!c.journal.cards.includes(id)) c.journal.cards.push(id); return k; };

export function newCampaign(seed: number, difficulty: Difficulty = 'standard', starter = 'river_guard'): Campaign {
  need(STARTER_DECKS[starter], 'Unknown starter deck');
  const c: Campaign = {
    schema: 2, seed: seed >>> 0, rng: hashSeed(seed, 'campaign'), difficulty, createdTurn: 0, region: 'r1', node: 'r1_1', completed: [], regionsDone: [],
    characters: ['maera', 'sevrin', 'tamsin'].map(i => makeCharacter(i)), squad: ['maera', 'tamsin', 'sevrin'], bonds: {},
    resources: { gold: 40, supplies: 3, essence: 1, influence: 0 }, collection: [], deck: [], armoury: [], items: {},
    buildings: { council: 0, training: 0, archive: 0, forge: 0, infirmary: 0, scout: 0, depot: 0 }, flags: {}, reputation: { crossing: 0, ashen: 0, hollow: 0, crystal: 0 }, log: [],
    pending: null, rewardLog: [], battle: null, journal: { combos: [], foes: [], cards: [] }, ending: null, records: [], nextUid: 1, stats: { won: 0, lost: 0, combos: 0 },
  };
  c.deck = STARTER_DECKS[starter].cards.map(id => addCard(c, id).uid);
  for (const id of ['field_dressing', 'grasping_roots', 'ember_rain', 'hoarfrost_edge']) addCard(c, id);
  return c;
}
// ---------- resources ----------
export function spend(c: Campaign, cost: Partial<Record<Resource, number>>) {
  for (const [k, v] of Object.entries(cost)) need(c.resources[k as Resource] >= v!, `Not enough ${k}`);
  for (const [k, v] of Object.entries(cost)) c.resources[k as Resource] -= v!;
}
export const canAfford = (c: Campaign, cost: Partial<Record<Resource, number>>) => Object.entries(cost).every(([k, v]) => c.resources[k as Resource] >= v!);
const gain = (c: Campaign, r: Resource, n: number) => { c.resources[r] = Math.max(0, c.resources[r] + n); };
const idle = (c: Campaign) => { need(!c.battle, 'Finish the current battle first'); need(!c.ending, 'The campaign is over'); };

// ---------- map ----------
/** Nodes the player may enter right now. Choosing one route closes the other. */
export function availableNodes(c: Campaign): string[] {
  if (c.ending) return [];
  const last = c.completed.filter(n => n.startsWith(c.region + '_')).at(-1);
  if (!last) return [REGIONS[c.region].nodes[0]];
  return NODE_NEXT[last];
}
export function availableRegions(c: Campaign): string[] {
  if (!c.regionsDone.includes(c.region)) return [];
  return Object.values(REGIONS).filter(r => !c.regionsDone.includes(r.id) && r.after.every(a => c.regionsDone.includes(a))).map(r => r.id);
}
export function travel(c: Campaign, region: string) {
  idle(c); need(!c.pending, 'Claim your reward first'); need(availableRegions(c).includes(region), 'That road is not open');
  c.region = region; c.node = REGIONS[region].nodes[0]; c.log.push(`Chapter ${REGIONS[region].chapter}: ${REGIONS[region].name}`);
}
export const squadSize = (c: Campaign) => (c.buildings.council >= 2 ? 5 : 4);
export function setSquad(c: Campaign, ids: string[]) {
  idle(c); need(ids.length >= 1 && ids.length <= squadSize(c), `Choose 1 to ${squadSize(c)} heroes`);
  need(new Set(ids).size === ids.length && ids.every(i => c.characters.some(x => x.id === i)), 'Invalid squad'); c.squad = ids.slice();
}
// ---------- bonds ----------
export const BOND_LEVEL = 4;
const bondKey = (a: string, b: string) => [a, b].sort().join('|');
export function activeBonds(c: Campaign, squad = c.squad): [string, string][] {
  const used = new Set<string>(), out: [string, string][] = [];
  for (const [k, v] of Object.entries(c.bonds).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))) {
    const [a, b] = k.split('|'); if (v < BOND_LEVEL || used.has(a) || used.has(b) || !squad.includes(a) || !squad.includes(b)) continue;
    used.add(a); used.add(b); out.push([a, b]);
  }
  return out;
}
// ---------- encounters ----------
export const oaths = (c: Campaign): FactionId[] => (Object.keys(OATHS) as FactionId[]).filter(f => OATHS[f].flag.some(x => c.flags[x]));
const SWAPS: Record<string, string[]> = { reaver: ['reaver', 'hound'], bowman: ['bowman', 'bowman', 'witch'], hound: ['hound', 'reaver'], witch: ['witch', 'bowman'], stalker: ['stalker', 'hound'], shardcaller: ['shardcaller', 'witch'] };
/** The encounter as this campaign will meet it: seed variation plus the consequences of earlier choices. */
export function encounterFor(c: Campaign, node: string): { spec: EncounterSpec; notes: string[] } {
  const base = ENCOUNTERS[node]; need(base, 'No such encounter');
  const h = { rng: hashSeed(c.seed, node) }, notes: string[] = [];
  let spec: EncounterSpec = { ...base, reinforcements: (base.reinforcements ?? []).slice(), enemies: base.enemies.slice() };
  if (base.kind !== 'intro') {
    if (nextInt(h, 2)) spec = flipSpec(spec);
    let swaps = 0; spec.enemies = spec.enemies.map(e => { if (!e[3] && swaps < 2 && SWAPS[e[0]] && nextInt(h, 3) === 0) { const d = pick(h, SWAPS[e[0]]); if (d !== e[0]) { swaps++; return [d, e[1], e[2]]; } } return e; });
  }
  const at = spec.start.map(([x, y]) => ({ x, y })), W = spec.map[0].length, far = [{ x: W - 1, y: 3 }, { x: W - 1, y: 4 }];
  const friend = (unit: string, why: string, round = 2) => { spec.reinforcements!.push({ round, units: [unit], at: [at[0]], side: 'player' }); notes.push(why); };
  const foe = (unit: string, why: string, round = 2) => { spec.reinforcements!.push({ round, units: [unit], at: far }); notes.push(why); };
  const drop = (def: string, why: string) => { const i = spec.enemies.findIndex(e => e[0] === def && !e[3]); if (i >= 0) { spec.enemies.splice(i, 1); notes.push(why); } };
  const F = c.flags;
  if (node === 'r1_3') { if (F.brackwater_fed) friend('militia', 'Brackwater’s spears march with you.'); if (F.brackwater_ignored) foe('reaver', 'Men of Brackwater have joined the Bridgewarden.'); }
  if ((node === 'r2_2' || node === 'r2_2b') && F.night_climb) drop('bowman', 'You came from above: one archer never reached his post.');
  if (node === 'r3_3') { if (F.grain_shared) drop('berserker', 'A berserker has stayed home with his daughters.'); if (F.store_burned) foe('berserker', 'The clans have not forgotten the storehouse.'); }
  if (node.startsWith('r4_2') && F.court_refused) foe('stalker', 'The wood is less polite today.', 3);
  if (node === 'r4_3' && F.memory_given) drop('stalker', 'The Court has recalled one of its own, out of respect.');
  if (node === 'r5_3' && F.stone_silenced) drop('shardcaller', 'Without the hymn, one of the choir has gone home.');
  // the region you left for later had time to prepare
  const other = c.region === 'r3' ? 'r4' : c.region === 'r4' ? 'r3' : null;
  if (other && c.regionsDone.includes(other) && ENCOUNTERS[node].kind === 'boss') foe('thrall', 'They had warning. The commander has called in the reserve.', 3);
  if (node === 'r6_1' && F.halvard_spared) friend('thrall', 'A man in a battered helmet steps out of the snow, and stands beside Maera without a word.');
  if (node === 'r6_2' && F.riders_oath) friend('wolf', 'A horn sounds on the wind. Once, she said.');
  if (node === 'r6_3') for (const f of oaths(c)) friend(OATHS[f].unit, `${OATHS[f].name} keeps its oath.`);
  return { spec, notes };
}
/** Resolve: each earlier defeat here (up to 2) grants 1 Command and a 3-point Barrier to every hero. Shown before battle. */
/** Help after repeated defeats, in words. Power joins from the third, because Barrier fades before a long fight ends. */
export const resolveText = (c: Campaign, node: string) => { const n = resolveBonus(c, node); return `+${Math.min(2, n)} Command, a ${3 * n}-point Barrier${n > 2 ? ` and +${n - 2} power` : ''} for every hero`; };
export const resolveBonus = (c: Campaign, node: string) => Math.min(5, c.records.filter(r => r.node === node && r.outcome === 'defeat').length);
export const STRATEGIES = {
  press: { name: 'Press', icon: '⚔', desc: 'Every hero begins Inspired: +2 damage through their first two turns.' },
  brace: { name: 'Brace', icon: '⛨', desc: 'Every hero begins with a 4-point Barrier and Guard until their first turn.' },
  prepare: { name: 'Prepare', icon: '✦', desc: 'Begin with 1 extra Command and every hero at full focus.' },
} as const;
export type Strategy = keyof typeof STRATEGIES;
/** Opening plan chosen during preparation. Applied to the board before the first round. */
export function applyStrategy(s: BattleState, k: Strategy) {
  for (const u of s.units) if (u.ctrl === 'human') {
    if (k === 'press') u.statuses.push({ id: 'inspired', dur: 2, n: 1 });
    if (k === 'brace') { const b = u.statuses.find(x => x.id === 'barrier'); if (b) b.n = Math.min(12, b.n + 4); else u.statuses.push({ id: 'barrier', dur: 2, n: 4, src: u.id }); u.statuses.push({ id: 'guard', dur: 1, n: 1, src: u.id }); }
    if (k === 'prepare') u.focus = u.focusMax;
  }
  if (k === 'prepare') s.command++;
}
export function startBattle(c: Campaign, node: string, strategy: Strategy = 'brace'): { state: BattleState; events: GameEvent[] } {
  idle(c); need(!c.pending, 'Claim your reward first'); need(ENCOUNTERS[node] && availableNodes(c).includes(node), 'That encounter is not available');
  const errs = deckErrors(c); need(!errs.length, errs[0]); need(c.squad.length, 'Choose a squad');
  const { spec } = encounterFor(c, node), tries = c.records.filter(r => r.node === node).length;
  const party = c.squad.map(id => c.characters.find(x => x.id === id)!);
  const s = createBattle(spec, party, {
    seed: hashSeed(c.seed, node, tries), difficulty: c.difficulty, deck: c.deck.map(u => c.collection.find(k => k.uid === u)!), items: c.items,
    commandBonus: [0, 1, 1, 2][c.buildings.council] + Math.min(2, resolveBonus(c, node)), powerBonus: Math.max(0, resolveBonus(c, node) - 2), startBarrier: 3 * resolveBonus(c, node) + (c.buildings.infirmary >= 3 ? 3 : 0) + (node === 'r6_3' && c.flags.letter_read ? 5 : 0), bondPairs: activeBonds(c),
  });
  s.condition = REGIONS[c.region].condition;
  for (const u of s.units) if (u.commander) {
    if (c.buildings.scout >= 3) u.statuses.push({ id: 'marked', dur: 2, n: 1 }, { id: 'revealed', dur: 2, n: 1 });
    if (node === 'r6_3' && c.flags.letter_answered) u.statuses.push({ id: 'weakened', dur: 3, n: 1 });
  }
  need(STRATEGIES[strategy], 'Unknown strategy'); applyStrategy(s, strategy);
  const r = beginBattle(s); c.battle = r.state; c.node = node;
  return { state: r.state, events: r.events };
}
export const bonusText = (b: Bonus) => b.type === 'fast' ? `Win by the end of round ${b.rounds}` : b.type === 'noDown' ? 'No hero falls' : b.type === 'combos' ? `Cause ${b.n} magical combinations` : `Keep ${b.name} standing`;
export function bonusMet(s: BattleState, b: Bonus): boolean {
  switch (b.type) {
    case 'fast': return s.round <= b.rounds; case 'noDown': return s.downed.length === 0;
    case 'combos': return Object.values(s.combos).reduce((a, n) => a + n, 0) >= b.n; case 'protect': return s.units.some(u => u.tag === b.tag && u.alive);
  }
}
export interface Report { outcome: 'victory' | 'defeat'; reason: string; rounds: number; xp: Record<string, number>; levels: string[]; injuries: [string, Injury][]; gains: Partial<Record<Resource, number>>; bonuses: { text: string; met: boolean }[]; newCombos: string[]; bonded: string[] }
function giveXp(c: Campaign, ch: Character, n: number): number { // returns levels gained
  let up = 0; if (ch.level >= MAX_LEVEL) return 0;
  ch.experience += n;
  while (ch.level < MAX_LEVEL && ch.experience >= xpFor(ch.level)) { ch.experience -= xpFor(ch.level); ch.level++; ch.skillPoints++; up++; }
  if (ch.level >= MAX_LEVEL) ch.experience = 0;
  return up;
}
/** Commit a finished battle exactly once. */
export function finishBattle(c: Campaign): Report {
  const s = c.battle; need(s && s.phase === 'COMPLETE' && s.outcome, 'The battle is not over');
  const b = s!, node = c.node!, won = b.outcome === 'victory', kind = ENCOUNTERS[node].kind, first = !c.records.some(r => r.node === node);
  const rep: Report = { outcome: b.outcome!, reason: b.outcomeReason, rounds: b.round, xp: {}, levels: [], injuries: [], gains: {}, bonuses: b.bonuses.map(x => ({ text: bonusText(x), met: won && bonusMet(b, x) })), newCombos: [], bonded: [] };
  c.battle = null; c.records.push({ node, outcome: b.outcome!, rounds: b.round, seed: b.seed });
  for (const k of Object.keys(b.items)) c.items[k] = b.items[k];
  for (const k of Object.keys(b.combos)) { c.stats.combos += b.combos[k]; if (!c.journal.combos.includes(k)) { c.journal.combos.push(k); rep.newCombos.push(k); } }
  for (const u of b.units) if (u.side === 'enemy' && !c.journal.foes.includes(u.def)) c.journal.foes.push(u.def);
  // rest: injured heroes who stayed home recover
  for (const ch of c.characters) if (!c.squad.includes(ch.id) && ch.injuries.length) ch.injuries.shift();
  for (const id of b.downed) { const ch = c.characters.find(x => x.id === id)!; const left = (['wound', 'arm', 'leg'] as Injury[]).filter(i => !ch.injuries.includes(i)); if (left.length) { const i = pick(c, left); ch.injuries.push(i); rep.injuries.push([id, i]); } }
  const met = rep.bonuses.filter(x => x.met).length, mult = c.buildings.training >= 3 ? 1.25 : 1;
  const xp = won ? 55 + met * 8 + (kind === 'elite' ? 15 : kind === 'boss' ? 20 : 0) : first ? 15 : 0;
  for (const ch of c.characters) { const n = Math.round(xp * mult * (c.squad.includes(ch.id) || c.buildings.training >= 2 ? 1 : 0.5)); rep.xp[ch.id] = n; if (giveXp(c, ch, n)) rep.levels.push(ch.id); if (c.squad.includes(ch.id)) ch.battles++; }
  if (!won) { c.stats.lost++; const lost = Math.min(1, c.resources.supplies); gain(c, 'supplies', -lost); rep.gains.supplies = -lost; c.log.push(`Repelled at ${ENCOUNTERS[node].name}.`); return rep; }
  c.stats.won++; c.completed.push(node); c.log.push(`Victory at ${ENCOUNTERS[node].name}.`);
  const g: Partial<Record<Resource, number>> = { gold: 24 + ENCOUNTERS[node].tier * 4, supplies: 1 + (c.buildings.depot >= 3 ? 1 : 0), essence: kind === 'elite' || kind === 'boss' ? 2 : 1, influence: met };
  for (const [k, v] of Object.entries(g)) gain(c, k as Resource, v!); rep.gains = g;
  for (let i = 0; i < c.squad.length; i++) for (let j = i + 1; j < c.squad.length; j++) { const k = bondKey(c.squad[i], c.squad[j]); c.bonds[k] = (c.bonds[k] ?? 0) + 1; if (c.bonds[k] === BOND_LEVEL) rep.bonded.push(k); }
  if (c.buildings.infirmary >= 2) { const hurt = c.characters.find(x => x.injuries.length); hurt?.injuries.shift(); }
  c.pending = { nodeId: node, options: rollRewards(c, node), claimed: false };
  c.flags.research = 1;
  return rep;
}
// ---------- rewards ----------
function unownedEquip(c: Campaign) { const have = new Set([...c.armoury, ...c.characters.flatMap(x => [x.equipment.weapon, x.equipment.relic])]); return Object.keys(EQUIPMENT).filter(e => !have.has(e)); }
export function offerCards(c: Campaign, seedKey: string, n: number, minRare = false): string[] {
  const h = { rng: hashSeed(c.seed, seedKey) }, pool = shuffle(h, Object.values(CARDS).filter(k => (minRare ? k.rarity !== 'common' : true) && c.collection.filter(x => x.id === k.id).length < (k.rarity === 'epic' ? 1 : 2)));
  return pool.sort((a, b) => +c.journal.cards.includes(a.id) - +c.journal.cards.includes(b.id)).slice(0, n).map(k => k.id);
}
function rollRewards(c: Campaign, node: string): RewardOption[] {
  const e = ENCOUNTERS[node], rich = e.kind === 'boss' || e.kind === 'elite', h = { rng: hashSeed(c.seed, node, 'reward') }, out: RewardOption[] = [];
  const cards = offerCards(c, node + 'cards', 2, rich); for (const id of cards) out.push({ kind: 'card', id });
  const maxTier = e.tier >= 3 ? 3 : e.tier >= 1 ? 2 : 1, eq = unownedEquip(c).filter(x => EQUIPMENT[x].tier <= maxTier);
  if (eq.length) out.push({ kind: 'equipment', id: pick(h, eq) }); else out.push({ kind: 'resource', id: 'essence', n: 2 });
  if (c.buildings.archive >= 3 || out.length < 3) out.push(nextInt(h, 2) ? { kind: 'resource', id: 'gold', n: 40 } : { kind: 'resource', id: 'influence', n: 2 });
  return out;
}
/** Claim one option. A node's reward can be claimed once, ever. */
export function claimReward(c: Campaign, index: number): RewardOption {
  const p = c.pending; need(p && !p.claimed, 'No reward to claim'); need(!c.rewardLog.includes(p!.nodeId), 'Reward already claimed'); need(Number.isInteger(index) && p!.options[index], 'No such option');
  const o = p!.options[index];
  if (o.kind === 'card') addCard(c, o.id); else if (o.kind === 'equipment') c.armoury.push(o.id); else if (o.kind === 'resource') gain(c, o.id as Resource, o.n!);
  c.rewardLog.push(p!.nodeId); c.pending = null; return o;
}
// ---------- events ----------
export function choiceBlocked(c: Campaign, ch: Choice): string | null {
  const n = ch.needs; if (!n) return null;
  for (const [k, v] of Object.entries(n.res ?? {})) if (c.resources[k as Resource] < v!) return `Needs ${v} ${k}`;
  for (const [k, v] of Object.entries(n.rep ?? {})) if (c.reputation[k as FactionId] < v!) return `Needs goodwill with ${OATHS[k as FactionId].name} (${v})`;
  if (n.allies && oaths(c).length < n.allies) return `Needs ${n.allies} sworn peoples (you have ${oaths(c).length})`;
  return null;
}
function apply(c: Campaign, x: Consequence, notes: string[]) {
  switch (x.k) {
    case 'res': gain(c, x.r, x.n); notes.push(`${x.n > 0 ? '+' : ''}${x.n} ${x.r}`); break;
    case 'rep': c.reputation[x.f] = Math.max(-5, Math.min(5, c.reputation[x.f] + x.n)); notes.push(`${OATHS[x.f].name} ${x.n > 0 ? 'warms to you' : 'cools towards you'}`); break;
    case 'flag': c.flags[x.id] = 1; break;
    case 'recruit': if (!c.characters.some(k => k.id === x.id)) { const avg = Math.max(1, Math.round(c.characters.reduce((a, k) => a + k.level, 0) / c.characters.length)); c.characters.push(makeCharacter(x.id, avg)); if (c.squad.length < squadSize(c)) c.squad.push(x.id); notes.push(`${HEROES[x.id].name} joins you`); } break;
    case 'card': addCard(c, x.id); notes.push(`Card: ${CARDS[x.id].name}`); break;
    case 'equip': if (unownedEquip(c).includes(x.id)) { c.armoury.push(x.id); notes.push('New equipment'); } else { gain(c, 'essence', 2); notes.push('+2 essence (already owned)'); } break;
    case 'injury': { const ch = c.characters.find(k => k.id === x.who); if (ch && !ch.injuries.includes('wound')) { ch.injuries.push('wound'); notes.push(`${ch.name} is wounded`); } break; }
    case 'xp': for (const ch of c.characters) giveXp(c, ch, x.n); notes.push(`+${x.n} experience each`); break;
    case 'ending': c.ending = x.id; break;
  }
}
export function chooseEvent(c: Campaign, node: string, choiceId: string): { outcome: string; notes: string[]; then?: string } {
  idle(c); need(!c.pending, 'Claim your reward first'); const ev = EVENTS[node]; need(ev && availableNodes(c).includes(node), 'That event is not available');
  const ch = ev.choices.find(x => x.id === choiceId); need(ch, 'No such choice'); const b = choiceBlocked(c, ch!); need(!b, b ?? '');
  const notes: string[] = [], before = c.characters.length; for (const x of ch!.does) apply(c, x, notes);
  const mid = c.characters.length; for (const x of ev.then ?? []) apply(c, x, notes);
  c.completed.push(node); c.log.push(`${ev.title}: ${ch!.text}`);
  if (!NODE_NEXT[node].length && !c.regionsDone.includes(c.region)) c.regionsDone.push(c.region);
  void before;
  return { outcome: ch!.outcome, notes, then: ev.then && c.characters.length > mid ? ev.thenText : undefined };
}
// ---------- kingdom ----------
export function build(c: Campaign, id: BuildingId) { idle(c); const d = BUILDINGS[id], lv = c.buildings[id]; need(d && lv < d.levels.length, 'Already complete'); spend(c, d.levels[lv].cost); c.buildings[id]++; }
export function learnSkill(c: Campaign, who: string, node: string) {
  idle(c); const ch = c.characters.find(x => x.id === who); need(ch, 'No such hero'); learnNode(ch!, node);
}
export function learnNode(ch: Character, node: string) {
  const n = CLASSES[ch.classId].nodes.find(x => x.id === node); need(n, 'No such skill');
  need(ch!.skillPoints > 0, 'No skill points'); need(!ch!.skills.includes(node), 'Already learned');
  need(n!.tier === 0 || ch!.skills.includes(`${ch!.classId}.${n!.path}.${n!.tier - 1}`), 'Learn the previous skill on this path first');
  ch!.skills.push(node); ch!.skillPoints--;
}
export function respec(c: Campaign, who: string) { idle(c); need(c.buildings.training >= 1, 'Needs a Training Hall'); const ch = c.characters.find(x => x.id === who); need(ch && ch.skills.length, 'Nothing to retrain'); spend(c, { essence: 1 }); ch!.skillPoints += ch!.skills.length; ch!.skills = []; }
export function equip(c: Campaign, who: string, id: string | null, slot: 'weapon' | 'relic') { idle(c); equipOn(c, who, id, slot); }
export function equipOn(c: { characters: Character[]; armoury: string[] }, who: string, id: string | null, slot: 'weapon' | 'relic') {
  const ch = c.characters.find(x => x.id === who); need(ch, 'No such hero');
  if (id) { need(c.armoury.includes(id), 'Not in the armoury'); need(EQUIPMENT[id].slot === slot, 'Wrong slot'); c.armoury.splice(c.armoury.indexOf(id), 1); }
  const old = ch!.equipment[slot]; if (old) c.armoury.push(old);
  if (id) ch!.equipment[slot] = id; else delete ch!.equipment[slot];
}
export const craftable = (c: Campaign) => unownedEquip(c).filter(e => EQUIPMENT[e].tier <= c.buildings.forge);
export function craft(c: Campaign, id: string) { idle(c); need(craftable(c).includes(id), 'Cannot craft that'); const e = EQUIPMENT[id]; spend(c, { gold: e.gold, essence: e.essence }); c.armoury.push(id); }
export function treat(c: Campaign, who: string) { idle(c); need(c.buildings.infirmary >= 1, 'Needs an Infirmary'); const ch = c.characters.find(x => x.id === who); need(ch?.injuries.length, 'Not injured'); spend(c, { supplies: 1 }); ch!.injuries.shift(); }
export const carryLimit = (c: Campaign) => c.buildings.depot * 2;
export function buyItem(c: Campaign, id: string) { idle(c); need(ITEMS[id], 'No such item'); need(Object.values(c.items).reduce((a, b) => a + b, 0) < carryLimit(c), carryLimit(c) ? 'Packs are full' : 'Needs a Supply Depot'); spend(c, { supplies: ITEMS[id].price }); c.items[id] = (c.items[id] ?? 0) + 1; }
export function upgradeCard(c: Campaign, uid: string, up: CardUpgrade) { idle(c); need(c.buildings.archive >= 1, 'Needs an Arcane Archive'); const k = c.collection.find(x => x.uid === uid); need(k && !k.up, 'Already upgraded'); need(CARDS[k!.id].upgrades.includes(up), 'Invalid upgrade'); spend(c, { essence: 1 }); k!.up = up; }
export const researchOffer = (c: Campaign) => (c.buildings.archive >= 2 && c.flags.research ? offerCards(c, 'research' + c.stats.won, 3) : []);
export function research(c: Campaign, id: string) { idle(c); need(researchOffer(c).includes(id), 'Not on offer'); spend(c, { essence: 1 }); delete c.flags.research; addCard(c, id); }
export function exchange(c: Campaign) { idle(c); spend(c, { gold: 25 }); gain(c, 'supplies', 1); }
// ---------- deck ----------
export const deckIds = (c: Campaign) => c.deck.map(u => c.collection.find(k => k.uid === u)?.id ?? '?');
export const deckErrors = (c: Campaign) => [...validateDeck(deckIds(c)), ...(new Set(c.deck).size !== c.deck.length ? ['A card is in the deck twice.'] : [])];
export function setDeck(c: Campaign, uids: string[]) { idle(c); need(uids.every(u => c.collection.some(k => k.uid === u)), 'You do not own that card'); need(uids.length <= DECK_SIZE, 'Deck is full'); need(new Set(uids).size === uids.length, 'Duplicate card'); c.deck = uids.slice(); }
export { heroStats, xpFor };
