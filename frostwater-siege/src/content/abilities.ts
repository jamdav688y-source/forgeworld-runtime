import type { AbilityDef, Area, Effect, Element, UseDef } from '../core/types.ts';
type Opt = { los?: boolean; who?: UseDef['who']; area?: Area; el?: Element; straight?: boolean; basic?: boolean; tags?: string[] };
const A = (id: string, name: string, cost: [ap: number, focus: number, cd: number], target: UseDef['target'], range: [number, number], effects: Effect[], desc: string, o: Opt = {}): AbilityDef => ({
  id, name, desc, ap: cost[0], focus: cost[1], cooldown: cost[2], target, range, effects, los: o.los ?? range[1] > 1, who: o.who, area: o.area, element: o.el, straight: o.straight, basic: o.basic, tags: o.tags ?? [],
});
const burst = (r: number): Area => ({ shape: 'burst', r }), line = (r: number): Area => ({ shape: 'line', r });
const list: AbilityDef[] = [
  // --- basics
  A('strike', 'Strike', [2, 0, 0], 'enemy', [1, 1], [{ k: 'damage', n: 0 }], 'A melee blow.', { el: 'physical', basic: true }),
  A('shot', 'Longbow Shot', [2, 0, 0], 'enemy', [2, 5], [{ k: 'damage', n: 0 }], 'A ranged shot. Cannot fire point-blank.', { el: 'physical', basic: true }),
  A('bolt', 'Crossbow', [2, 0, 0], 'enemy', [1, 3], [{ k: 'damage', n: 0 }], 'A short-range bolt.', { el: 'physical', basic: true }),
  A('frostbolt', 'Frostbolt', [2, 0, 0], 'enemy', [1, 4], [{ k: 'damage', n: 0 }, { k: 'status', s: 'chilled', dur: 1 }], 'Frost damage. Chills.', { el: 'frost', basic: true }),
  A('spark', 'Arcane Bolt', [2, 0, 0], 'enemy', [1, 4], [{ k: 'damage', n: 0 }], 'Arcane damage.', { el: 'arcane', basic: true }),
  A('firebrand', 'Firebrand', [2, 0, 0], 'enemy', [1, 3], [{ k: 'damage', n: 0 }], 'Fire damage.', { el: 'fire', basic: true }),
  // --- vanguard
  A('shield_oath', 'Shield Oath', [1, 0, 1], 'ally', [1, 2], [{ k: 'status', s: 'protected', dur: 1 }, { k: 'status', s: 'guard', dur: 1, to: 'self' }], 'Protect an ally: you intercept direct attacks on them while within 2 tiles. You also Guard.'),
  A('shield_bash', 'Shield Bash', [2, 1, 2], 'enemy', [1, 1], [{ k: 'damage', n: -1 }, { k: 'push', n: 2 }], 'Strike and push 2 tiles. Pushing into water soaks; into deep water or a wall hurts.', { el: 'physical' }),
  A('hold_the_line', 'Hold the Line', [1, 1, 2], 'self', [0, 0], [{ k: 'status', s: 'barrier', dur: 1, n: 4 }, { k: 'status', s: 'guard', dur: 1, to: 'self' }], 'You Guard; you and adjacent allies gain a 4-point Barrier.', { area: burst(1), who: 'allies' }),
  A('breaker_charge', 'Breaker Charge', [2, 1, 2], 'enemy', [2, 4], [{ k: 'charge' }, { k: 'damage', n: 2 }], 'Charge in a straight line to an enemy and strike for +2 damage.', { el: 'physical', straight: true, los: false }),
  // --- frostwarden
  A('freeze_ford', 'Freeze the Ford', [1, 1, 1], 'tile', [1, 4], [{ k: 'status', s: 'chilled', dur: 1 }], 'Frost on a cross of tiles. Water and marsh become ice; enemies are Chilled.', { el: 'frost', area: burst(1), who: 'enemies', los: false }),
  A('frost_ward', 'Frost Ward', [1, 1, 1], 'ally', [0, 4], [{ k: 'status', s: 'barrier', dur: 1, n: 5 }], 'Give an ally a 5-point Barrier.'),
  A('glacial_wall', 'Glacial Wall', [1, 2, 3], 'free', [1, 4], [{ k: 'summon', unit: 'ice_wall', dur: 3 }], 'Raise a pillar of ice that blocks movement and sight for 3 rounds.'),
  A('blizzard', 'Blizzard', [2, 3, 3], 'tile', [2, 5], [{ k: 'damage', n: -1 }, { k: 'status', s: 'chilled', dur: 2 }], 'Frost damage and Chill to all enemies in a cross.', { el: 'frost', area: burst(1), who: 'enemies' }),
  // --- ranger
  A('hunters_mark', "Hunter's Mark", [1, 0, 1], 'enemy', [1, 7], [{ k: 'status', s: 'marked', dur: 2 }], 'Mark an enemy: it takes +2 damage from everyone.'),
  A('vault', 'Vault', [1, 1, 2], 'free', [2, 3], [{ k: 'leap' }], 'Leap to a tile, ignoring terrain and enemies between.', { los: false }),
  A('overwatch', 'Overwatch', [2, 1, 1], 'self', [0, 0], [{ k: 'status', s: 'overwatch', dur: 1 }], 'Fire at the first enemy to move within range and sight before your next turn.'),
  A('skirmish_shot', 'Skirmish Shot', [1, 2, 2], 'enemy', [2, 4], [{ k: 'damage', n: -1 }], 'A quick shot that leaves time to move.', { el: 'physical' }),
  // --- arcanist
  A('ember_lance', 'Ember Lance', [2, 2, 2], 'tile', [1, 1], [{ k: 'damage', n: 0 }], 'Fire in a 4-tile line. Hits enemies and lights what it crosses.', { el: 'fire', area: line(4), who: 'enemies', straight: true }),
  A('attune', 'Attune', [1, 0, 2], 'self', [0, 0], [{ k: 'focus', n: 2 }, { k: 'status', s: 'inspired', dur: 2 }], 'Recover 2 focus and become Inspired. On crystal ground, recover more.', { el: 'arcane' }),
  A('tempest', 'Tempest', [2, 3, 3], 'tile', [1, 5], [{ k: 'damage', n: 0 }], 'Storm damage to enemies in a cross. Conducts through water.', { el: 'storm', area: burst(1), who: 'enemies' }),
  A('starfall', 'Starfall', [2, 3, 3], 'tile', [1, 4], [{ k: 'damage', n: -1 }, { k: 'status', s: 'marked', dur: 1 }], 'Arcane damage to enemies in a cross, leaving them Marked.', { el: 'arcane', area: burst(1), who: 'enemies' }),
  // --- duelist
  A('riposte', 'Riposte', [1, 1, 1], 'self', [0, 0], [{ k: 'status', s: 'riposte', dur: 1 }, { k: 'status', s: 'guard', dur: 1 }], 'Guard, and counter the next melee attack against you.'),
  A('lunge', 'Lunge', [2, 1, 2], 'enemy', [2, 3], [{ k: 'charge' }, { k: 'damage', n: 0 }], 'Dash in a straight line to an enemy and strike.', { el: 'physical', straight: true, los: false }),
  A('cut_the_tempo', 'Cut the Tempo', [2, 2, 2], 'enemy', [1, 1], [{ k: 'damage', n: 0 }, { k: 'delay' }, { k: 'status', s: 'weakened', dur: 1 }], 'Strike, Weaken, and push the target to the end of the turn order if it has not acted.', { el: 'physical' }),
  A('challenge', 'Challenge', [1, 0, 2], 'enemy', [1, 3], [{ k: 'status', s: 'challenged', dur: 2 }, { k: 'status', s: 'exposed', dur: 1 }], 'The target deals 3 less damage to anyone but you, and is Exposed.'),
  // --- tactician
  A('rally', 'Rally', [1, 1, 1], 'ally', [1, 3], [{ k: 'status', s: 'hastened', dur: 1 }], 'Give another ally +1 action point on their next turn.'),
  A('read_intent', 'Read Intent', [1, 0, 1], 'enemy', [1, 7], [{ k: 'status', s: 'revealed', dur: 2 }, { k: 'status', s: 'exposed', dur: 1 }], "Show an enemy's next intended action and Expose it."),
  A('coordinated_assault', 'Coordinated Assault', [2, 2, 2], 'enemy', [1, 5], [{ k: 'allyStrike' }], 'The best-placed ally immediately makes a basic attack on the target.'),
  A('raise_standard', 'Raise the Standard', [1, 2, 3], 'free', [1, 2], [{ k: 'summon', unit: 'standard', dur: 3 }], 'Plant a banner for 3 rounds: allies within 2 tiles deal +1 and take 1 less damage.'),
  // --- bond
  A('bond_strike', 'Bond Strike', [1, 1, 4], 'enemy', [1, 5], [{ k: 'allyStrike', bond: true }], 'Your bonded partner immediately makes a basic attack on the target, if they can reach it.'),
  // --- enemies
  A('shove', 'Shove', [2, 0, 2], 'enemy', [1, 1], [{ k: 'damage', n: -2 }, { k: 'push', n: 2 }], 'A light blow that pushes 2 tiles.', { el: 'physical' }),
  A('shield_up', 'Lock Shields', [1, 0, 2], 'self', [0, 0], [{ k: 'status', s: 'guard', dur: 1 }], 'Guards itself and adjacent allies.', { area: burst(1), who: 'allies' }),
  A('pounce', 'Pounce', [2, 0, 2], 'enemy', [2, 3], [{ k: 'charge' }, { k: 'damage', n: 1 }], 'Leaps in a line to its prey.', { el: 'physical', straight: true, los: false }),
  A('rime_curse', 'Rime Curse', [2, 2, 2], 'tile', [1, 4], [{ k: 'damage', n: -2 }, { k: 'status', s: 'soaked', dur: 2 }], 'Freezing sleet in a cross: soaks everyone hit.', { el: 'frost', area: burst(1), who: 'enemies' }),
  A('cinder_burst', 'Cinder Burst', [2, 2, 2], 'tile', [1, 4], [{ k: 'damage', n: -1 }, { k: 'status', s: 'burning', dur: 2, n: 1 }], 'Fire in a cross; burns.', { el: 'fire', area: burst(1), who: 'enemies' }),
  A('thorn_snare', 'Thorn Snare', [1, 1, 2], 'enemy', [1, 4], [{ k: 'status', s: 'rooted', dur: 1 }], 'Roots a target in place.'),
  A('mend_bark', 'Mend', [2, 1, 2], 'ally', [0, 3], [{ k: 'heal', n: 5 }], 'Heals an ally for 5.'),
  A('shard_volley', 'Shard Volley', [2, 2, 2], 'tile', [1, 5], [{ k: 'damage', n: -1 }], 'Arcane shards in a cross.', { el: 'arcane', area: burst(1), who: 'enemies' }),
  A('fade', 'Fade', [1, 1, 2], 'self', [0, 0], [{ k: 'status', s: 'concealed', dur: 2 }], 'Becomes concealed.'),
  A('war_cry', 'War Cry', [1, 1, 3], 'self', [0, 0], [{ k: 'status', s: 'inspired', dur: 1 }], 'Inspires allies within 2.', { area: burst(2), who: 'allies' }),
  A('crown_sweep', 'Crown Sweep', [2, 1, 2], 'self', [0, 0], [{ k: 'damage', n: -1 }], 'A wide cut that hits every adjacent foe.', { el: 'physical', area: burst(1), who: 'enemies' }),
  A('wind_wall', 'Howling Gust', [2, 1, 2], 'enemy', [1, 4], [{ k: 'damage', n: -2 }, { k: 'push', n: 2 }], 'Wind that hurls its target back.', { el: 'wind' }),
  A('stormlash', 'Stormlash', [2, 2, 2], 'enemy', [1, 4], [{ k: 'damage', n: 1 }], 'Storm damage; conducts through water.', { el: 'storm' }),
  A('regent_winter', 'Regent Winter', [2, 2, 3], 'tile', [1, 5], [{ k: 'damage', n: 0 }, { k: 'status', s: 'chilled', dur: 2 }], 'Killing cold in a wide diamond.', { el: 'frost', area: burst(2), who: 'enemies' }),
  A('regent_light', 'Shattering Light', [2, 2, 2], 'enemy', [1, 5], [{ k: 'damage', n: 2 }, { k: 'status', s: 'exposed', dur: 1 }], 'Arcane ruin on a single target.', { el: 'arcane' }),
];
export const ABILITIES: Record<string, AbilityDef> = Object.fromEntries(list.map(a => [a.id, a]));
// Consumables share the ability pipeline. They cost 1 AP and no focus.
export const ITEMS: Record<string, AbilityDef & { price: number }> = Object.fromEntries(([
  [A('draught', 'Healing Draught', [1, 0, 0], 'ally', [0, 1], [{ k: 'heal', n: 7 }], 'Heal yourself or an adjacent ally for 7.'), 1],
  [A('fire_flask', 'Fire Flask', [1, 0, 0], 'tile', [1, 4], [{ k: 'damage', n: 2, flat: true }], 'Fire on one tile: 2 damage to enemies. Melts ice, lights forest and marsh.', { el: 'fire', who: 'enemies' }), 1],
  [A('frost_salt', 'Frost Salt', [1, 0, 0], 'tile', [1, 4], [], 'Frost on a cross of tiles. Freezes water and marsh.', { el: 'frost', area: burst(1), who: 'enemies', los: false }), 1],
  [A('smoke_pot', 'Smoke Pot', [1, 0, 0], 'tile', [0, 4], [{ k: 'mist', dur: 2 }], 'Conceals a cross of tiles for 2 rounds.', { area: burst(1) }), 1],
] as [AbilityDef, number][]).map(([a, price]) => [a.id, { ...a, price }]));
