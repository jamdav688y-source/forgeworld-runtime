import type { Area, CardDef, CardUpgrade, Effect, Element, Faction, UseDef } from '../core/types.ts';
type Opt = { los?: boolean; who?: UseDef['who']; area?: Area; el?: Element; up?: CardUpgrade[]; tags?: string[]; exhaust?: boolean };
const burst = (r: number): Area => ({ shape: 'burst', r });
const K = (id: string, name: string, faction: Faction, rarity: CardDef['rarity'], cost: number, type: CardDef['type'], target: UseDef['target'], range: [number, number], effects: Effect[], desc: string, synergy: string, o: Opt = {}): CardDef => ({
  id, name, faction, rarity, cost, type, target, range, effects, desc, synergy, los: o.los ?? false, who: o.who, area: o.area, element: o.el, tags: o.tags ?? [], upgrades: o.up ?? ['swift', 'potent'], exhaust: o.exhaust,
});
const list: CardDef[] = [
  // Crossing — oaths and ground held
  K('oath_of_the_crossing', 'Oath of the Crossing', 'crossing', 'rare', 2, 'decree', 'none', [0, 0], [{ k: 'status', s: 'inspired', dur: 2, to: 'objective' }, { k: 'status', s: 'barrier', dur: 1, n: 4, to: 'objective' }], 'Allies on or beside an objective tile are Inspired and gain a 4-point Barrier. With no objective tile, affects allies beside the caster.', 'Strongest in hold and escape battles. Pairs with Vanguards.', { tags: ['objective'] }),
  K('shield_wall', 'Shield Wall', 'crossing', 'common', 1, 'formation', 'tile', [0, 4], [{ k: 'status', s: 'guard', dur: 1 }], 'Allies in a cross Guard until your caster’s next turn.', 'Reward for a tight formation on a bridge.', { area: burst(1), who: 'allies', up: ['swift'] }),
  K('rallying_standard', 'Rallying Standard', 'crossing', 'common', 2, 'summon', 'free', [1, 3], [{ k: 'summon', unit: 'standard', dur: 3 }], 'Plant a banner for 3 rounds: allies within 2 tiles deal +1 and take 1 less damage.', 'Place it where you mean to stand, not where you are.', { up: ['swift', 'lasting'] }),
  K('second_formation', 'Second Formation', 'crossing', 'common', 1, 'formation', 'ally', [0, 6], [{ k: 'reposition', n: 3 }], 'An ally immediately moves up to 3 movement.', 'Pull a caster out of reach, or slide a Duelist behind a shield.', { tags: ['movement'] }),
  K('ford_militia', 'Ford Militia', 'crossing', 'rare', 3, 'summon', 'free', [1, 3], [{ k: 'summon', unit: 'militia', dur: 4 }], 'A militia spear fights beside you for 4 rounds. Exhausts.', 'An extra body on a narrow front changes everything.', { exhaust: true, up: ['swift', 'lasting'] }),
  K('field_dressing', 'Field Dressing', 'crossing', 'common', 1, 'spell', 'ally', [0, 4], [{ k: 'heal', n: 5 }], 'Heal an ally for 5.', 'Keeps injuries from following you home.'),
  // Highland — wind and height
  K('gale', 'Gale', 'highland', 'common', 1, 'tactic', 'enemy', [1, 4], [{ k: 'push', n: 2 }], 'Push an enemy 2 tiles. Wind over snow raises a whiteout.', 'Push into water to soak, then freeze.', { el: 'wind', los: true }),
  K('eagle_eye', "Eagle's Eye", 'highland', 'common', 1, 'tactic', 'enemy', [1, 12], [{ k: 'status', s: 'marked', dur: 2 }, { k: 'status', s: 'revealed', dur: 2 }], 'Mark and Reveal any enemy.', 'Sets up Refraction for arcane casters.', { up: ['swift', 'lasting'] }),
  K('raise_the_stone', 'Raise the Stone', 'highland', 'rare', 1, 'tactic', 'tile', [0, 4], [{ k: 'elev', n: 1 }], 'Raise a tile by one level for the rest of the battle.', 'Make your own high ground for a Ranger.', { up: ['swift'] }),
  K('avalanche_call', 'Call the Avalanche', 'highland', 'epic', 4, 'spell', 'tile', [1, 6], [{ k: 'damage', n: 4, flat: true }, { k: 'status', s: 'chilled', dur: 2 }], '4 frost damage and Chill to enemies in a wide diamond.', 'Freezes every ford it crosses.', { el: 'frost', area: burst(2), who: 'enemies' }),
  K('hoarfrost_edge', 'Hoarfrost Edge', 'highland', 'common', 1, 'equipment', 'ally', [0, 4], [{ k: 'status', s: 'imbued', dur: 3, el: 'frost' }], "An ally's basic attacks become frost for 3 turns.", 'Attack soaked targets to freeze them.', { up: ['swift', 'lasting'] }),
  K('tailwind', 'Tailwind', 'highland', 'common', 1, 'tactic', 'ally', [0, 5], [{ k: 'status', s: 'hastened', dur: 2 }], 'An ally gains +1 action point on their next turn.', 'Three actions become four: move, strike, and get out.', { up: ['swift'] }),
  // Ashen — fire and price
  K('ember_rain', 'Ember Rain', 'ashen', 'common', 2, 'spell', 'tile', [1, 5], [{ k: 'damage', n: 3, flat: true }], '3 fire damage to enemies in a cross.', 'Melts ice, lights forest, ignites marsh.', { el: 'fire', area: burst(1), who: 'enemies' }),
  K('kindle', 'Kindle', 'ashen', 'common', 1, 'equipment', 'ally', [0, 4], [{ k: 'status', s: 'imbued', dur: 3, el: 'fire' }], "An ally's basic attacks become fire for 3 turns.", 'Thermal Shock on anything a Frostwarden has chilled.', { up: ['swift', 'lasting'] }),
  K('scorched_earth', 'Scorched Earth', 'ashen', 'rare', 2, 'tactic', 'tile', [1, 5], [{ k: 'burnTile', dur: 2 }], 'Set a cross of ground burning for 2 rounds.', 'Close a route completely. The AI will go around.', { area: burst(1), up: ['swift', 'lasting'] }),
  K('blood_price', 'Blood Price', 'ashen', 'rare', 0, 'tactic', 'ally', [0, 3], [{ k: 'lose', n: 3 }, { k: 'command', n: 2 }], 'An ally loses 3 health. Gain 2 Command.', 'Pays for a second card when one is not enough.', { up: ['potent'] }),
  K('war_drums', 'War Drums', 'ashen', 'rare', 3, 'decree', 'none', [0, 0], [{ k: 'status', s: 'inspired', dur: 1, to: 'team' }], 'All allies are Inspired for their next turn.', 'Best the round you commit.', { up: ['swift', 'lasting'] }),
  K('cauterize', 'Cauterize', 'ashen', 'common', 1, 'spell', 'ally', [0, 3], [{ k: 'cleanse' }, { k: 'heal', n: 3 }], 'Remove all harmful effects from an ally and heal 3.', 'The answer to frost, roots and marks alike.'),
  // Hollow — mist, root and wolf
  K('hollow_mist', 'Hollow Mist', 'hollow', 'common', 1, 'tactic', 'tile', [0, 5], [{ k: 'mist', dur: 2 }], 'Conceal a cross of tiles for 2 rounds.', 'Cross open ground under archers.', { area: burst(1), up: ['swift', 'lasting'] }),
  K('grasping_roots', 'Grasping Roots', 'hollow', 'common', 1, 'tactic', 'enemy', [1, 5], [{ k: 'status', s: 'rooted', dur: 1 }], 'Root an enemy for 1 turn.', 'Stops raiders and chargers cold.', { up: ['swift', 'lasting'] }),
  K('wolf_spirit', 'Wolf Spirit', 'hollow', 'rare', 2, 'summon', 'free', [1, 3], [{ k: 'summon', unit: 'wolf', dur: 3 }], 'A spirit wolf fights for 3 rounds. Exhausts.', 'Breaks formations and draws fire.', { exhaust: true, up: ['swift', 'lasting'] }),
  K('thornward', 'Thornward', 'hollow', 'common', 1, 'ward', 'ally', [0, 4], [{ k: 'status', s: 'barrier', dur: 1, n: 3 }, { k: 'status', s: 'riposte', dur: 1 }], 'An ally gains a 3-point Barrier and counters the next melee attack.', 'Give it to whoever is about to be swarmed.'),
  K('overgrowth', 'Overgrowth', 'hollow', 'common', 1, 'tactic', 'tile', [1, 5], [{ k: 'terrain', t: 'forest', dur: 3 }], 'Dry ground in a cross becomes forest for 3 rounds.', 'Cover for you now, kindling for later.', { area: burst(1), up: ['swift', 'lasting'] }),
  K('ambush', 'Ambush', 'hollow', 'rare', 2, 'tactic', 'enemy', [1, 8], [{ k: 'status', s: 'exposed', dur: 1 }, { k: 'allyStrike' }], 'Expose an enemy; your best-placed ally immediately attacks it.', 'A free hit from a Duelist behind the line.', { up: ['swift'] }),
  // Crystal — focus and light
  K('crystal_resonance_card', 'Crystal Resonance', 'crystal', 'rare', 1, 'ward', 'ally', [0, 4], [{ k: 'status', s: 'resonant', dur: 3 }, { k: 'focus', n: 1 }], 'An ally gains 1 focus. For 3 turns, crystal interactions they cause restore 2 more.', 'Arcanist on crystal ground: nearly endless.', { up: ['swift', 'lasting'] }),
  K('prism_ray', 'Prism Ray', 'crystal', 'common', 2, 'spell', 'enemy', [1, 6], [{ k: 'damage', n: 5, flat: true }], '5 arcane damage.', 'Refracts off Marked targets.', { el: 'arcane', los: true }),
  K('crystallize', 'Crystallize', 'crystal', 'rare', 1, 'tactic', 'tile', [0, 4], [{ k: 'terrain', t: 'crystal', dur: 3 }], 'Dry ground in a cross becomes crystal for 3 rounds.', 'Bring crystal ground to a fight that has none.', { area: burst(1), up: ['swift', 'lasting'] }),
  K('insight', 'Insight', 'crystal', 'common', 1, 'tactic', 'none', [0, 0], [{ k: 'draw', n: 2 }], 'Draw 2 cards.', 'Finds the other half of a combination.'),
  K('arc_lightning', 'Arc Lightning', 'crystal', 'common', 2, 'spell', 'enemy', [1, 5], [{ k: 'damage', n: 4, flat: true }], '4 storm damage. Conducts through water.', 'Gale them into the ford first.', { el: 'storm', los: true }),
  K('mirror_ward', 'Mirror Ward', 'crystal', 'rare', 2, 'ward', 'ally', [0, 4], [{ k: 'status', s: 'barrier', dur: 1, n: 8 }], 'An ally gains an 8-point Barrier.', 'Blunts a commander’s best turn.'),
  // Crown — winter itself
  K('winters_grasp', "Winter's Grasp", 'crown', 'common', 1, 'spell', 'tile', [1, 5], [{ k: 'status', s: 'chilled', dur: 1 }], 'Frost on a cross: water and marsh freeze, enemies are Chilled.', 'A road for you; a trap once someone lights it.', { el: 'frost', area: burst(1), who: 'enemies', up: ['swift', 'lasting'] }),
  K('deep_winter', 'Deep Winter', 'crown', 'epic', 3, 'decree', 'none', [0, 0], [{ k: 'freezeWater', dur: 3 }], 'All shallow water and marsh on the field freezes for 3 rounds. Exhausts.', 'Turns a one-bridge map into an open field.', { exhaust: true, up: ['swift', 'lasting'] }),
  K('frozen_moment', 'Frozen Moment', 'crown', 'epic', 3, 'spell', 'enemy', [1, 5], [{ k: 'status', s: 'frozen', dur: 1 }], 'Freeze an enemy solid. Exhausts.', 'Shatter it with a physical hit for +4.', { exhaust: true, los: true, up: ['swift'] }),
  K('regents_tempo', "Regent's Tempo", 'crown', 'rare', 2, 'tactic', 'ally', [0, 6], [{ k: 'advance' }, { k: 'status', s: 'inspired', dur: 1 }], 'An ally who has not acted goes next, Inspired.', 'Strike before the healer does.', { up: ['swift'] }),
  K('black_ice', 'Black Ice', 'crown', 'common', 1, 'spell', 'tile', [1, 5], [{ k: 'status', s: 'chilled', dur: 2 }, { k: 'status', s: 'exposed', dur: 1 }], 'Enemies in a cross are Chilled and Exposed.', 'Peels defenders out of fortifications.', { area: burst(1), who: 'enemies', up: ['swift', 'lasting'] }),
  K('pale_decree', 'Pale Decree', 'crown', 'epic', 3, 'decree', 'none', [0, 0], [{ k: 'status', s: 'weakened', dur: 1, to: 'foes' }], 'All enemies are Weakened for their next turn. Exhausts.', 'Buys one round when one round is the whole plan.', { exhaust: true, up: ['swift', 'lasting'] }),
];
export const CARDS: Record<string, CardDef> = Object.fromEntries(list.map(c => [c.id, c]));
export const FACTION: Record<Faction, { name: string; color: string }> = {
  crossing: { name: 'Crossing', color: '#5d8fd6' }, highland: { name: 'Highland', color: '#9fc3c9' }, ashen: { name: 'Ashen', color: '#e0764a' },
  hollow: { name: 'Hollow', color: '#6fae74' }, crystal: { name: 'Crystal', color: '#b58cf0' }, crown: { name: 'Crown', color: '#d7e6f5' },
};
export const DECK_SIZE = 15;
export const copyLimit = (c: CardDef): number => (c.rarity === 'epic' ? 1 : 2);
/** The card as actually played, with its chosen upgrade folded in. */
export function resolveCard(id: string, up?: CardUpgrade): CardDef {
  const c = CARDS[id];
  if (!up || !c.upgrades.includes(up)) return c;
  if (up === 'swift') return { ...c, name: c.name + ' ›', cost: Math.max(0, c.cost - 1) };
  const effects = c.effects.map((e): Effect => {
    if (up === 'potent') {
      if (e.k === 'damage' || e.k === 'heal') return { ...e, n: e.n + 2 };
      if (e.k === 'push' || e.k === 'reposition' || e.k === 'draw' || e.k === 'command') return { ...e, n: e.n + 1 };
      if (e.k === 'status' && e.s === 'barrier') return { ...e, n: (e.n ?? 0) + 3 };
      return e;
    }
    if ('dur' in e && !(e.k === 'status' && e.s === 'barrier')) return { ...e, dur: e.dur + 1 };
    return e;
  });
  // For frost spells the lasting variant is applied to the ice as well (see engine: iceBonus).
  return { ...c, name: c.name + (up === 'potent' ? ' +' : ' ∞'), effects, tags: up === 'lasting' ? [...c.tags, 'lasting'] : c.tags };
}
export const UPGRADE_TEXT: Record<CardUpgrade, string> = { swift: 'Swift: costs 1 less Command', potent: 'Potent: larger numbers', lasting: 'Lasting: +1 duration' };
const pair = (...ids: string[]) => ids.flatMap(i => [i, i]);
export const STARTER_DECKS: Record<string, { name: string; desc: string; cards: string[] }> = {
  river_guard: { name: 'River Guard', desc: 'Hold ground, protect the line, freeze a second road.', cards: [...pair('shield_wall', 'second_formation', 'field_dressing', 'winters_grasp', 'gale', 'tailwind'), 'rallying_standard', 'eagle_eye', 'insight'] },
  storm_and_ember: { name: 'Storm & Ember', desc: 'Aggressive elements. Wet them, shock them, burn them.', cards: [...pair('ember_rain', 'arc_lightning', 'gale', 'kindle', 'insight', 'black_ice'), 'winters_grasp', 'field_dressing', 'prism_ray'] },
  hollow_road: { name: 'Hollow Road', desc: 'Concealment, roots and ambush.', cards: [...pair('hollow_mist', 'grasping_roots', 'thornward', 'overgrowth', 'eagle_eye', 'field_dressing'), 'wolf_spirit', 'ambush', 'second_formation'] },
};
/** Returns a list of problems; an empty list means the deck is legal. */
export function validateDeck(ids: string[], owned?: Record<string, number>): string[] {
  const errs: string[] = [], n: Record<string, number> = {};
  if (ids.length !== DECK_SIZE) errs.push(`Deck must contain exactly ${DECK_SIZE} cards (has ${ids.length}).`);
  for (const id of ids) { if (!CARDS[id]) errs.push(`Unknown card: ${id}`); n[id] = (n[id] ?? 0) + 1; }
  for (const [id, k] of Object.entries(n)) {
    const c = CARDS[id]; if (!c) continue;
    if (k > copyLimit(c)) errs.push(`Too many copies of ${c.name} (${k}/${copyLimit(c)}).`);
    if (owned && k > (owned[id] ?? 0)) errs.push(`You own only ${owned[id] ?? 0} of ${c.name}.`);
  }
  return errs;
}
