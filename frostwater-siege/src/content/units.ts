import type { ClassDef, ClassId, Personality, SkillNode, UnitTemplate } from '../core/types.ts';
const nodes = (cls: string, a: [string, string, string, string], b: [string, string, string, string]): SkillNode[] =>
  ([a, b] as const).flatMap((p, path) => p.map((v, tier): SkillNode => ({ id: `${cls}.${path}.${tier}`, path: path as 0 | 1, tier, ...(tier === 0 ? { ability: v } : { passive: v }) })));
const C = (id: ClassId, name: string, s: [hp: number, pow: number, arm: number, mov: number, ini: number, foc: number], color: string, abilities: string[], paths: [string, string], n: SkillNode[], role: string, desc: string, strengths: string, weaknesses: string): ClassDef =>
  ({ id, name, hp: s[0], power: s[1], armor: s[2], move: s[3], init: s[4], focus: s[5], color, abilities, passives: [], look: id, paths, nodes: n, role, desc, strengths, weaknesses });
export const CLASSES: Record<ClassId, ClassDef> = {
  vanguard: C('vanguard', 'Vanguard', [26, 5, 2, 4, 4, 3], '#5d8fd6', ['strike', 'shield_oath', 'shield_bash'], ['Bastion', 'Stormbreaker'],
    nodes('vanguard', ['hold_the_line', 'oathbound', 'planted', 'unbroken'], ['breaker_charge', 'momentum', 'crusher', 'avalanche']),
    'Frontline protection', 'Holds the ground others fight from.', 'Armour, interception, displacement.', 'Slow, no reach, weak against magic in groups.'),
  frostwarden: C('frostwarden', 'Frostwarden', [20, 4, 0, 4, 5, 5], '#7fd3ee', ['frostbolt', 'freeze_ford', 'frost_ward'], ['Glacier', 'Whitegale'],
    nodes('frostwarden', ['glacial_wall', 'ice_walker', 'mirror_ice', 'permafrost'], ['blizzard', 'deep_chill', 'shatterheart', 'wintertide']),
    'Terrain control', 'Redraws the river.', 'Opens routes, slows enemies, shields allies.', 'Low damage alone; fire undoes the work.'),
  ranger: C('ranger', 'Ranger', [18, 5, 0, 5, 7, 3], '#7cb77a', ['shot', 'hunters_mark', 'vault'], ['Skywatch', 'Trailrunner'],
    nodes('ranger', ['overwatch', 'eagle_perch', 'patient_aim', 'clear_sightline'], ['skirmish_shot', 'fleetfoot', 'pathfinder', 'forest_ghost']),
    'Positioning and precision', 'Finds the angle nobody guarded.', 'Range, height, mobility, marks.', 'Fragile, and helpless at arm’s length.'),
  arcanist: C('arcanist', 'Arcanist', [16, 5, 0, 4, 5, 6], '#b58cf0', ['spark', 'ember_lance', 'attune'], ['Elementalist', 'Luminary'],
    nodes('arcanist', ['tempest', 'spell_sequence', 'conduit', 'lingering_embers'], ['starfall', 'crystal_heart', 'focus_well', 'overflow']),
    'Magical combinations', 'Every terrain is a loaded question.', 'Area damage, elemental combinations.', 'Least health; empties focus quickly.'),
  duelist: C('duelist', 'Duelist', [20, 6, 0, 5, 8, 4], '#e07a72', ['strike', 'riposte', 'lunge'], ['Shadowblade', 'Champion'],
    nodes('duelist', ['cut_the_tempo', 'backstab', 'vanish', 'first_blood'], ['challenge', 'single_combat', 'flowing_blade', 'relentless']),
    'Focused engagements', 'One opponent at a time, quickly.', 'High single-target damage, initiative control.', 'No armour; suffers when surrounded.'),
  tactician: C('tactician', 'Tactician', [20, 4, 1, 4, 6, 4], '#e8c069', ['bolt', 'rally', 'read_intent'], ['Strategist', 'Standard-Bearer'],
    nodes('tactician', ['coordinated_assault', 'planned_assault', 'opening_gambit', 'deep_reserves'], ['raise_standard', 'tight_ranks', 'field_medic', 'steadfast']),
    'Team coordination', 'Wins with other people’s hands.', 'Extra actions, reveals intent, strengthens formations.', 'Weak attacks; needs allies close by.'),
};
export const HEROES: Record<string, { id: string; name: string; classId: ClassId; epithet: string; bio: string }> = Object.fromEntries(([
  ['maera', 'Maera Holt', 'vanguard', 'Last Sergeant of the Crossing', 'She held the bridge the night it broke. Forty stood with her. She still counts them before sleeping.'],
  ['sevrin', 'Sevrin Coldwell', 'frostwarden', 'Ferryman’s Child', 'Raised on a river that stopped moving. Sevrin speaks to the ice as others speak to dogs.'],
  ['tamsin', 'Tamsin Reed', 'ranger', 'Poacher, Pardoned', 'Pardoned on the condition that she poach for the right side from now on.'],
  ['oriel', 'Oriel Vash', 'arcanist', 'Exile of the Conclave', 'Expelled from Crystal Reach for asking what the crystals were remembering.'],
  ['kesh', 'Kesh Varrow', 'duelist', 'Ash-Clan Champion', 'Won nine duels for a chieftain who lost the war anyway.'],
  ['dain', 'Dain Merrowick', 'tactician', 'Disgraced Marshal', 'Gave the order to burn the bridge. Has never said whether it was the right one.'],
] as const).map(h => [h[0], { id: h[0], name: h[1], classId: h[2], epithet: h[3], bio: h[4] }]));

const U = (id: string, name: string, s: [number, number, number, number, number, number], abilities: string[], passives: string[], look: string, role: string, desc: string, structure = false): UnitTemplate =>
  ({ id, name, hp: s[0], power: s[1], armor: s[2], move: s[3], init: s[4], focus: s[5], abilities, passives, look, role, desc, structure });
const list: UnitTemplate[] = [
  // 12 enemy archetypes
  U('reaver', 'River Reaver', [13, 4, 0, 4, 5, 1], ['strike'], [], 'reaver', 'Skirmisher', 'Deserters who sell the crossing back to those who need it.'),
  U('thrall', 'Shield Thrall', [17, 4, 1, 3, 3, 1], ['strike', 'shield_up', 'shove'], ['thick_hide'], 'shield', 'Defender', 'Guards itself and its neighbours. Flank it or break it apart.'),
  U('bowman', 'Mire Bowman', [11, 4, 0, 4, 6, 1], ['shot'], [], 'bow', 'Archer', 'Prefers height and distance. Helpless adjacent.'),
  U('hound', 'Frost Hound', [10, 4, 0, 6, 9, 1], ['strike', 'pounce'], ['cold_blood'], 'hound', 'Flanker', 'Fast, fragile, hunts the isolated.'),
  U('witch', 'Rime Witch', [12, 4, 0, 4, 5, 4], ['frostbolt', 'rime_curse'], ['cold_blood'], 'caster', 'Frost caster', 'Soaks, then freezes. Interrupt the pair.'),
  U('berserker', 'Ash Berserker', [18, 4, 0, 4, 5, 1], ['strike'], ['rage'], 'brute', 'Bruiser', 'Every wound makes it stronger. Finish it fast, or cool it with frost.'),
  U('cinder', 'Cinder Adept', [12, 4, 0, 4, 5, 4], ['firebrand', 'cinder_burst'], [], 'caster', 'Fire caster', 'Burns forests and melts ice beneath your feet.'),
  U('stalker', 'Hollow Stalker', [13, 5, 0, 5, 7, 2], ['strike', 'fade'], ['ambusher'], 'rogue', 'Assassin', 'Concealed. Preys on units without neighbours.'),
  U('shaman', 'Thorn Shaman', [13, 3, 0, 4, 4, 4], ['spark', 'thorn_snare', 'mend_bark'], [], 'caster', 'Support', 'Roots and heals. Usually the right first target.'),
  U('sentinel', 'Crystal Sentinel', [20, 5, 2, 3, 2, 1], ['strike', 'shove'], ['resonant_shell'], 'golem', 'Guardian', 'Slow and armoured. Draw it off crystal ground.'),
  U('shardcaller', 'Shard Caller', [13, 4, 0, 4, 5, 5], ['spark', 'shard_volley'], [], 'caster', 'Arcane caster', 'Punishes clustered squads.'),
  U('crown_knight', 'Crown Knight', [20, 5, 2, 4, 5, 3], ['strike', 'crown_sweep', 'shield_up'], ['cold_blood'], 'knight', 'Elite', 'The Regent’s own. Dangerous when surrounded by you.'),
  // 6 commanders
  U('cmd_bridge', 'Halvard, the Bridgewarden', [34, 5, 1, 3, 4, 3], ['strike', 'shove', 'shield_up', 'war_cry'], ['sig_bulwark'], 'boss_shield', 'Sentinel', 'Once Maera’s captain. Holds the bridge for whoever pays.'),
  U('cmd_gale', 'Ysolt Galerider', [32, 6, 0, 5, 9, 4], ['bolt', 'wind_wall', 'pounce'], ['sig_galerider', 'cold_blood'], 'boss_rider', 'Raider', 'Queen of the high passes. Never where you left her.'),
  U('cmd_ash', 'Warlord Gorrath', [44, 5, 1, 4, 5, 3], ['strike', 'breaker_charge', 'war_cry'], ['sig_kindled'], 'boss_brute', 'Vanguard', 'Burns so that his clans may be warm.'),
  U('cmd_root', 'Alder-King Ruun', [42, 5, 1, 3, 4, 6], ['spark', 'thorn_snare', 'mend_bark', 'war_cry'], ['sig_rootking'], 'boss_root', 'Marshal', 'Old as the wood, and as patient.'),
  U('cmd_glass', 'Cantor Ilyth', [38, 5, 0, 4, 6, 7], ['spark', 'shard_volley', 'stormlash'], ['sig_choir'], 'boss_glass', 'Oracle', 'Hears the winter thinking, and obeys.'),
  U('cmd_regent', 'Ysmaire, the Pale Regent', [60, 6, 1, 4, 6, 8], ['frostbolt', 'regent_winter', 'regent_light', 'stormlash'], ['sig_regent'], 'boss_regent', 'Oracle', 'Put on the crown to stop a flood. Has not been able to take it off.'),
  // allies, summons, structures
  U('militia', 'Ford Militia', [14, 4, 1, 4, 4, 1], ['strike'], [], 'militia', 'Ally', 'Ferrymen with borrowed spears.'),
  U('ash_guard', 'Ash-Clan Guard', [18, 5, 0, 4, 5, 1], ['strike'], ['rage'], 'brute', 'Ally', 'They remember who shared the grain.'),
  U('hollow_archer', 'Hollow Archer', [13, 5, 0, 4, 6, 1], ['shot'], [], 'bow', 'Ally', 'Sent by the Court, which keeps its promises literally.'),
  U('conclave_adept', 'Conclave Adept', [14, 5, 0, 4, 5, 5], ['spark', 'shard_volley'], [], 'caster', 'Ally', 'Came to listen. Stayed to fight.'),
  U('wolf', 'Spirit Wolf', [10, 4, 0, 6, 9, 1], ['strike', 'pounce'], ['cold_blood'], 'hound', 'Summon', 'A hunting memory given teeth.'),
  U('villager', 'Refugee', [18, 1, 0, 3, 1, 0], [], [], 'villager', 'Civilian', 'Cannot fight. Must live.', true),
  U('granary', 'Granary', [26, 0, 0, 0, 0, 0], [], [], 'granary', 'Structure', 'A winter’s food.', true),
  U('standard', 'Rallying Standard', [8, 0, 0, 0, 0, 0], [], ['banner_aura'], 'banner', 'Structure', 'Allies within 2 tiles deal +1 and take 1 less damage.', true),
  U('ice_wall', 'Ice Pillar', [10, 0, 0, 0, 0, 0], [], [], 'icewall', 'Structure', 'Blocks movement and sight.', true),
  U('brazier', 'War Brazier', [22, 0, 1, 0, 0, 0], [], ['banner_aura'], 'brazier', 'Structure', 'Foes near it hit harder. Put it out.', true),
  U('anchor', 'Crown Anchor', [28, 0, 1, 0, 0, 0], [], [], 'anchor', 'Structure', 'Pins the winter to the ground.', true),
];
export const UNITS: Record<string, UnitTemplate> = Object.fromEntries(list.map(u => [u.id, u]));
export const COMMANDER_AI: Record<string, Personality> = { cmd_bridge: 'sentinel', cmd_gale: 'raider', cmd_ash: 'vanguard', cmd_root: 'marshal', cmd_glass: 'oracle', cmd_regent: 'oracle' };
export const ROLE_AI: Record<string, Personality> = { reaver: 'vanguard', thrall: 'sentinel', bowman: 'marshal', hound: 'raider', witch: 'oracle', berserker: 'vanguard', cinder: 'oracle', stalker: 'raider', shaman: 'marshal', sentinel: 'sentinel', shardcaller: 'oracle', crown_knight: 'vanguard' };
