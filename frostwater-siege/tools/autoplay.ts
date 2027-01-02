// Headless players used by the balance harness and the tests. They use only public campaign and battle functions.
import type { BattleState, Difficulty } from '../src/core/types.ts';
import { hashSeed, nextInt, pick } from '../src/core/rng.ts';
import { activeUnit, resolve } from '../src/combat/engine.ts';
import { plan } from '../src/ai/ai.ts';
import { checkInvariants } from './invariants.ts';
import * as C from '../src/campaign/campaign.ts';
import type { Campaign } from '../src/campaign/types.ts';
import { CLASSES } from '../src/content/units.ts'; import { ENCOUNTERS } from '../src/content/encounters.ts'; import { EVENTS, BUILDINGS } from '../src/content/world.ts';
import { EQUIPMENT } from '../src/content/passives.ts'; import { CARDS, DECK_SIZE, copyLimit } from '../src/content/cards.ts';
import type { BuildingId } from '../src/campaign/types.ts';

export interface Perf { ms: number[]; nodes: number[] }
/** Play a battle to completion. `player` is how well the human side is played. */
export function autoBattle(s: BattleState, player: Difficulty = 'standard', perf?: Perf, check = false): BattleState {
  for (let i = 0; i < 3000 && s.phase !== 'COMPLETE'; i++) {
    const u = activeUnit(s)!, human = u.ctrl === 'human', t0 = performance.now();
    const p = plan(s, human ? { difficulty: player, cards: true } : {});
    if (perf) { perf.ms.push(performance.now() - t0); perf.nodes.push(p.nodes); }
    const r = resolve(s, p.action); if (!r.ok) throw new Error(`AI proposed an illegal action: ${r.error} ${JSON.stringify(p.action)}`);
    if (check) checkInvariants(r.state, s);
    s = r.state;
  }
  if (s.phase !== 'COMPLETE') throw new Error('Battle did not finish');
  return s;
}
function manage(c: Campaign, h: { rng: number }) {
  for (const ch of c.characters) while (ch.skillPoints > 0) {
    const nodes = CLASSES[ch.classId].nodes, lead = (hashSeed(c.seed, ch.id) % 2) as 0 | 1;
    const n = nodes.filter(x => !ch.skills.includes(x.id) && (x.tier === 0 || ch.skills.includes(`${ch.classId}.${x.path}.${x.tier - 1}`))).sort((a, b) => +(b.path === lead) - +(a.path === lead))[0]; if (!n) break; C.learnSkill(c, ch.id, n.id);
  }
  for (const id of c.armoury.slice()) { const e = EQUIPMENT[id], ch = c.characters.find(x => !x.equipment[e.slot] && c.squad.includes(x.id) && (e.slot === 'relic' || id !== 'eq_longwatch' || x.classId === 'ranger')); if (ch) C.equip(c, ch.id, id, e.slot); }
  const order: BuildingId[] = ['council', 'infirmary', 'archive', 'training', 'council', 'infirmary', 'forge', 'depot', 'infirmary', 'archive', 'council', 'scout'];
  for (const b of order) { const d = BUILDINGS[b].levels[c.buildings[b]]; if (d && C.canAfford(c, d.cost)) C.build(c, b); }
  for (const ch of c.characters) if (ch.injuries.length && c.buildings.infirmary && c.resources.supplies > 1) C.treat(c, ch.id);
  for (const id of C.craftable(c).slice(0, 1)) if (C.canAfford(c, { gold: EQUIPMENT[id].gold, essence: EQUIPMENT[id].essence })) C.craft(c, id);
  // put unseen cards into the deck in place of the first common
  const inDeck = new Set(c.deck);
  for (const k of c.collection) if (!inDeck.has(k.uid) && CARDS[k.id].rarity !== 'common' && C.deckIds(c).filter(x => x === k.id).length < copyLimit(CARDS[k.id])) { const i = c.deck.findIndex(u => CARDS[c.collection.find(x => x.uid === u)!.id].rarity === 'common'); if (i >= 0 && c.deck.length === DECK_SIZE) { const d = c.deck.slice(); d[i] = k.uid; C.setDeck(c, d); inDeck.add(k.uid); } }
  const size = C.squadSize(c), ready = c.characters.slice().sort((a, b) => a.injuries.length - b.injuries.length || a.battles - b.battles || nextInt(h, 3) - 1);
  const squad = ready.slice(0, size); if (!squad.some(x => x.classId === 'vanguard' || x.classId === 'duelist')) { const f = c.characters.find(x => x.classId === 'vanguard'); if (f) squad[squad.length - 1] = f; }
  C.setSquad(c, [...new Set(squad.map(x => x.id))]);
}
export interface BattleSample { node: string; attempt: number; won: boolean; rounds: number; actions: number; aiMs: number; state: BattleState }
export function autoCampaign(seed: number, difficulty: Difficulty, player: Difficulty, onBattle?: (b: BattleSample) => void, o: { check?: boolean; maxTries?: number; perf?: Perf } = {}): Campaign {
  const h = { rng: hashSeed(seed, 'bot') }, c = C.newCampaign(seed, difficulty, pick(h, ['river_guard', 'storm_and_ember', 'hollow_road'])), tries: Record<string, number> = {};
  for (let step = 0; step < 400 && !c.ending; step++) {
    if (c.pending) { C.claimReward(c, nextInt(h, c.pending.options.length)); continue; }
    const nodes = C.availableNodes(c);
    if (!nodes.length) { C.travel(c, pick(h, C.availableRegions(c))); continue; }
    const node = pick(h, nodes);
    if (EVENTS[node]) { const ok = EVENTS[node].choices.filter(x => !C.choiceBlocked(c, x)); C.chooseEvent(c, node, pick(h, ok).id); continue; }
    manage(c, h); C.startBattle(c, node); tries[node] = (tries[node] ?? 0) + 1;
    const t0 = performance.now(); let s = autoBattle(c.battle!, player, o.perf, o.check);
    onBattle?.({ node, attempt: tries[node], won: s.outcome === 'victory', rounds: s.round, actions: s.actions, aiMs: performance.now() - t0, state: s });
    c.battle = s; C.finishBattle(c);
    if (s.outcome === 'defeat' && tries[node] >= (o.maxTries ?? 8)) throw new Error(`Stuck at ${node} (${ENCOUNTERS[node].name})`);
  }
  return c;
}
