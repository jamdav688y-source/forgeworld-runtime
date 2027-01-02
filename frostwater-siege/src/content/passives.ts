import type { PassiveDef } from '../core/types.ts';
const P = (id: string, name: string, desc: string, d: Partial<PassiveDef>): PassiveDef => ({ id, name, desc, ...d });
const list: PassiveDef[] = [
  // Vanguard — Bastion / Stormbreaker
  P('oathbound', 'Oathbound', 'After intercepting an attack, gain a 3-point Barrier.', { hooks: [{ on: 'protect', fx: [{ k: 'status', s: 'barrier', dur: 1, n: 3, to: 'self' }] }] }),
  P('planted', 'Planted', 'Take 2 less damage if you have not moved since your last turn began.', { def: [{ n: 2, when: 'notMoved' }] }),
  P('unbroken', 'Unbroken', 'Once per battle, survive a lethal blow with 1 health.', { flags: ['unbroken'] }),
  P('momentum', 'Momentum', 'Intercepting or being hit grants Fury (+1 damage, up to 4).', { hooks: [{ on: 'protect', fx: [{ k: 'status', s: 'fury', dur: 2, n: 1, to: 'self' }] }, { on: 'hurt', fx: [{ k: 'status', s: 'fury', dur: 2, n: 1, to: 'self' }] }] }),
  P('crusher', 'Crusher', 'Pushing an enemy into an obstacle deals 3 extra damage.', { flags: ['crush'] }),
  P('avalanche', 'Avalanche', 'Once per turn, defeating an enemy returns 2 action points.', { hooks: [{ on: 'kill', once: 'turn', fx: [{ k: 'ap', n: 2, to: 'self' }] }] }),
  // Frostwarden — Glacier / Whitegale
  P('ice_walker', 'Ice Walker', 'Your first move each turn that touches ice costs no action points.', { flags: ['iceWalker'] }),
  P('permafrost', 'Permafrost', 'Ice you create lasts 2 rounds longer.', { flags: ['permafrost'] }),
  P('mirror_ice', 'Mirror Ice', 'Standing on ice gives +2 defence instead of exposing you.', { flags: ['mirrorIce'] }),
  P('deep_chill', 'Deep Chill', 'Enemies you Chill are also Weakened for 1 turn.', { flags: ['chillWeakens'] }),
  P('shatterheart', 'Shatterheart', '+3 damage to Chilled or Frozen targets.', { dmg: [{ n: 3, when: 'targetCold' }] }),
  P('wintertide', 'Wintertide', 'Gain 1 extra focus when starting a turn on snow or ice.', { hooks: [{ on: 'turnStart', when: 'onCold', fx: [{ k: 'focus', n: 1, to: 'self' }] }] }),
  // Ranger — Skywatch / Trailrunner
  P('eagle_perch', 'Eagle Perch', '+2 attack range from raised ground.', { flags: ['perch'] }),
  P('patient_aim', 'Patient Aim', '+2 damage if you have not moved this turn.', { dmg: [{ n: 2, when: 'notMoved' }] }),
  P('clear_sightline', 'Clear Sightline', 'Your attacks ignore terrain defence on Marked targets.', { flags: ['sightline'] }),
  P('fleetfoot', 'Fleetfoot', '+2 damage after moving 4 or more tiles this turn.', { dmg: [{ n: 2, when: 'moved4' }] }),
  P('pathfinder', 'Pathfinder', 'Forest, ruins, marsh and shallow water cost you 1 movement.', { flags: ['pathfinder'] }),
  P('forest_ghost', 'Ghost of the Hollow', 'Ending a turn in forest or ruins Conceals you.', { hooks: [{ on: 'turnEnd', when: 'inCover', fx: [{ k: 'status', s: 'concealed', dur: 2, to: 'self' }] }] }),
  // Arcanist — Elementalist / Luminary
  P('spell_sequence', 'Spell Sequence', '+2 damage when you use a different element than your last.', { dmg: [{ n: 2, when: 'newElement' }] }),
  P('conduit', 'Conduit', 'Once per turn, causing a combination returns 1 focus.', { hooks: [{ on: 'combo', once: 'turn', fx: [{ k: 'focus', n: 1, to: 'self' }] }] }),
  P('lingering_embers', 'Lingering Embers', 'Your fire damage also sets targets Burning.', { flags: ['embers'] }),
  P('crystal_heart', 'Crystal Heart', 'Standing on crystal: +2 damage and a 3-point Barrier each turn.', { dmg: [{ n: 2, when: 'onCrystal' }], hooks: [{ on: 'turnStart', when: 'onCrystal', fx: [{ k: 'status', s: 'barrier', dur: 1, n: 3, to: 'self' }] }] }),
  P('focus_well', 'Focus Well', '+2 maximum focus and start battles with 2 more.', { stat: { focusMax: 2, focusStart: 2 } }),
  P('overflow', 'Overflow', 'Ending a turn at full focus grants a 4-point Barrier.', { hooks: [{ on: 'turnEnd', when: 'fullFocus', fx: [{ k: 'status', s: 'barrier', dur: 1, n: 4, to: 'self' }] }] }),
  // Duelist — Shadowblade / Champion
  P('backstab', 'Backstab', '+3 damage from behind, on top of the usual bonus.', { dmg: [{ n: 3, when: 'rear' }] }),
  P('vanish', 'Vanish', 'Defeating an enemy Conceals you.', { hooks: [{ on: 'kill', fx: [{ k: 'status', s: 'concealed', dur: 2, to: 'self' }] }] }),
  P('first_blood', 'First Blood', '+3 damage to targets at full health.', { dmg: [{ n: 3, when: 'targetFull' }] }),
  P('single_combat', 'Single Combat', '+2 damage to targets with no adjacent allies.', { dmg: [{ n: 2, when: 'isolated' }] }),
  P('flowing_blade', 'Flowing Blade', 'Countering restores 1 focus and 2 health.', { hooks: [{ on: 'counter', fx: [{ k: 'focus', n: 1, to: 'self' }, { k: 'heal', n: 2, to: 'self' }] }] }),
  P('relentless', 'Relentless', 'Once per turn, defeating an enemy returns 2 action points.', { hooks: [{ on: 'kill', once: 'turn', fx: [{ k: 'ap', n: 2, to: 'self' }] }] }),
  // Tactician — Strategist / Standard-Bearer
  P('planned_assault', 'Planned Assault', 'Allies adjacent to you deal +1 damage.', { aura: { r: 1, dmg: 1 } }),
  P('deep_reserves', 'Deep Reserves', 'Begin battles with 1 extra card and 1 extra Command.', { hooks: [{ on: 'battleStart', fx: [{ k: 'draw', n: 1 }, { k: 'command', n: 1 }] }] }),
  P('opening_gambit', 'Opening Gambit', 'The first card you play on each of your turns costs 1 less.', { flags: ['cheapCard'] }),
  P('tight_ranks', 'Tight Ranks', 'Allies adjacent to you take 1 less damage.', { aura: { r: 1, def: 1 } }),
  P('field_medic', 'Field Medic', 'Rally also heals its target for 4.', { flags: ['medic'] }),
  P('steadfast', 'Steadfast', 'At the start of your turn, shed one harmful effect.', { hooks: [{ on: 'turnStart', fx: [{ k: 'cleanse', to: 'self' }] }] }),
  // Standard banner
  P('banner_aura', 'Standard', 'Allies within 2 tiles deal +1 and take 1 less damage.', { aura: { r: 2, dmg: 1, def: 1 } }),
  // Enemy traits
  P('thick_hide', 'Thick Hide', 'Takes 1 less damage from the front.', { def: [{ n: 1, when: 'front' }] }),
  P('rage', 'Rage', 'Gains Fury whenever it is hurt.', { hooks: [{ on: 'hurt', fx: [{ k: 'status', s: 'fury', dur: 3, n: 1, to: 'self' }] }] }),
  P('ambusher', 'Ambusher', 'Begins battle Concealed. +2 damage to isolated targets.', { dmg: [{ n: 2, when: 'isolated' }], hooks: [{ on: 'battleStart', fx: [{ k: 'status', s: 'concealed', dur: 3, to: 'self' }] }] }),
  P('cold_blood', 'Cold Blood', 'Immune to Chill.', { flags: ['warm'] }),
  P('resonant_shell', 'Resonant Shell', 'On crystal ground, gains a 3-point Barrier each turn.', { hooks: [{ on: 'turnStart', when: 'onCrystal', fx: [{ k: 'status', s: 'barrier', dur: 1, n: 3, to: 'self' }] }] }),
  // Commander signatures
  P('sig_bulwark', "Bridgewarden's Bulwark", 'Takes 2 less damage from the front. Strike from behind, or Expose him.', { def: [{ n: 2, when: 'front' }] }),
  P('sig_galerider', 'Galerider', 'Climbs freely; gains 1 action point each turn. Root or chill her to hold her still.', { flags: ['climber'], hooks: [{ on: 'turnStart', fx: [{ k: 'ap', n: 1, to: 'self' }] }] }),
  P('sig_kindled', 'Kindled Fury', 'Gains Fury every turn. Any frost damage cools it completely.', { hooks: [{ on: 'turnStart', fx: [{ k: 'status', s: 'fury', dur: 3, n: 1, to: 'self' }] }] }),
  P('sig_rootking', 'Court of Roots', 'Allies within 2 tiles take 2 less damage. Separate them from him.', { aura: { r: 2, def: 2 } }),
  P('sig_choir', 'Choir of Glass', 'On crystal ground, gains a 5-point Barrier and 1 focus each turn. Drive her off the crystal.', { hooks: [{ on: 'turnStart', when: 'onCrystal', fx: [{ k: 'status', s: 'barrier', dur: 1, n: 5, to: 'self' }, { k: 'focus', n: 1, to: 'self' }] }] }),
  P('sig_regent', 'The Long Night', 'At half health all shallow water freezes, two Crown Knights answer her call, and she is Inspired.', { flags: ['warm'], hooks: [{ on: 'halfHp', once: 'battle', label: 'The Long Night falls', fx: [{ k: 'freezeWater', dur: 9 }, { k: 'summon', unit: 'crown_knight', dur: 99 }, { k: 'summon', unit: 'crown_knight', dur: 99 }, { k: 'status', s: 'inspired', dur: 3, to: 'self' }] }] }),
  // Equipment
  P('eq_riverglass', 'Riverglass Blade', '+3 damage to Chilled or Frozen targets.', { dmg: [{ n: 3, when: 'targetCold' }] }),
  P('eq_ember_hammer', 'Emberforged Maul', 'Basic attacks become fire.', { basicElement: 'fire' }),
  P('eq_hoarfrost', 'Hoarfrost String', 'Basic attacks become frost and Chill.', { basicElement: 'frost' }),
  P('eq_stormrod', 'Stormcaller Rod', 'Basic attacks become storm.', { basicElement: 'storm' }),
  P('eq_longwatch', 'Longwatch Scope', 'Ranged basic attacks reach 1 tile further. -1 movement.', { stat: { move: -1 }, flags: ['longSight'] }),
  P('eq_oathplate', 'Oathkeeper Plate', '+1 armour and +4 health. Acts later in the round.', { stat: { armor: 1, maxHp: 4, init: -2 } }),
  P('eq_featherstep', 'Featherstep Boots', 'Climbing costs nothing extra and cliffs do not stop you. +1 movement.', { stat: { move: 1 }, flags: ['climber'] }),
  P('eq_lantern', "Warden's Lantern", 'Immune to Chill. Starting a turn on snow or ice restores 1 health.', { flags: ['warm'], hooks: [{ on: 'turnStart', when: 'onCold', fx: [{ k: 'heal', n: 1, to: 'self' }] }] }),
  P('eq_locket', 'Crystal Locket', '+1 maximum focus. Combinations you cause grant a 2-point Barrier.', { stat: { focusMax: 1 }, hooks: [{ on: 'combo', once: 'turn', fx: [{ k: 'status', s: 'barrier', dur: 1, n: 2, to: 'self' }] }] }),
  P('eq_cloak', 'Mourning Cloak', 'When first brought below half health, become Concealed and recover 3.', { hooks: [{ on: 'halfHp', once: 'battle', fx: [{ k: 'status', s: 'concealed', dur: 2, to: 'self' }, { k: 'heal', n: 3, to: 'self' }] }] }),
  P('eq_horn', "Herald's Horn", 'Begin battles with 1 extra Command and Inspired.', { hooks: [{ on: 'battleStart', fx: [{ k: 'command', n: 1 }, { k: 'status', s: 'inspired', dur: 2, to: 'self' }] }] }),
  P('eq_crownshard', 'Crown Shard', '+2 power, -5 health. The crown always takes something.', { stat: { power: 2, maxHp: -5 } }),
];
export const PASSIVES: Record<string, PassiveDef> = Object.fromEntries(list.map(p => [p.id, p]));
export interface EquipDef { id: string; passive: string; slot: 'weapon' | 'relic'; tier: 1 | 2 | 3; gold: number; essence: number }
const E = (id: string, slot: 'weapon' | 'relic', tier: 1 | 2 | 3, gold: number, essence: number): EquipDef => ({ id, passive: id, slot, tier, gold, essence });
export const EQUIPMENT: Record<string, EquipDef> = Object.fromEntries([
  E('eq_riverglass', 'weapon', 1, 40, 0), E('eq_ember_hammer', 'weapon', 2, 50, 1), E('eq_hoarfrost', 'weapon', 1, 45, 0), E('eq_stormrod', 'weapon', 2, 50, 1),
  E('eq_longwatch', 'weapon', 1, 40, 0), E('eq_oathplate', 'relic', 1, 45, 0), E('eq_featherstep', 'relic', 1, 40, 0), E('eq_lantern', 'relic', 1, 35, 0),
  E('eq_locket', 'relic', 2, 50, 1), E('eq_cloak', 'relic', 2, 50, 1), E('eq_horn', 'weapon', 3, 60, 2), E('eq_crownshard', 'relic', 3, 60, 3),
].map(e => [e.id, e]));
