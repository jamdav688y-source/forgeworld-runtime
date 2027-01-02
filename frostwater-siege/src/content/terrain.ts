import type { StatusDef, StatusId, TerrainDef, TerrainId } from '../core/types.ts';
const T = (id: TerrainId, name: string, movementCost: number, defenseModifier: number, visibilityModifier: number, interactionTags: string[], color: string, note: string, traversable = true): TerrainDef =>
  ({ id, name, movementCost, defenseModifier, visibilityModifier, interactionTags, color, note, traversable });
// visibilityModifier = how tall the tile's obstruction is, in elevation steps (used by line of sight).
export const TERRAIN: Record<TerrainId, TerrainDef> = {
  snow: T('snow', 'Snowfield', 1, 0, 0, ['snow'], '#cfdcea', 'Open ground. Wind whips it into a whiteout.'),
  stone: T('stone', 'Old Road', 1, 0, 0, ['stone'], '#7d8694', 'Firm footing.'),
  bridge: T('bridge', 'Frozen Bridge', 1, 0, 0, ['bridge'], '#8b6f57', 'Narrow. Whoever holds it decides who crosses.'),
  forest: T('forest', 'Forest', 2, 1, 1.5, ['forest', 'flammable'], '#3f5b52', 'Slows movement, blocks sight, +1 defence. Burns.'),
  ruins: T('ruins', 'Ruins', 2, 2, 0.9, ['ruins'], '#6e6a73', 'Slow to cross. +2 defence.'),
  highland: T('highland', 'Highland', 1, 0, 0, ['highland'], '#9aa6b4', 'Raised ground. Attacking downhill deals more damage.'),
  shallow: T('shallow', 'Shallow Water', 3, -1, 0, ['water', 'wet'], '#4c86a8', 'Slow, exposed (-1 defence) and soaks. Frost freezes it; storm conducts through it.'),
  deep: T('deep', 'Deep Water', 9, 0, 0, ['deep'], '#1d4560', 'Impassable. Too deep to freeze.', false),
  ice: T('ice', 'Ice Field', 1, -1, 0, ['ice'], '#a9dcf0', 'Fast but exposed (-1 defence). Fire melts it.'),
  fort: T('fort', 'Fortification', 1, 3, 0.9, ['fort'], '#8a7f6d', '+3 defence. Worth fighting over.'),
  marsh: T('marsh', 'Marsh', 3, 0, 0, ['marsh', 'wet'], '#5d6b4a', 'Very slow. Fire ignites its gas; frost hardens it.'),
  crystal: T('crystal', 'Crystal Ground', 1, 0, 0, ['crystal'], '#9a84e0', 'Arcane magic cast here or onto it returns focus.'),
  ash: T('ash', 'Ashfield', 1, 0, 0, ['ash'], '#5b504d', 'Dead ground. Nothing left to burn.'),
  wall: T('wall', 'Wall', 9, 0, 3, ['wall'], '#4b4f5a', 'Impassable. Blocks sight.', false),
};
const S = (id: StatusId, name: string, icon: string, good: boolean, tick: 'source' | 'end', desc: string, stacks?: number): StatusDef => ({ id, name, icon, good, tick, desc, stacks });
// tick 'source': lasts until the start of its source's turn. tick 'end': counts down at the end of the bearer's turn.
export const STATUS: Record<StatusId, StatusDef> = {
  guard: S('guard', 'Guard', '⛨', true, 'source', 'Takes 2 less damage and cannot be struck from behind.'),
  protected: S('protected', 'Protected', '♜', true, 'source', 'A Vanguard within 2 tiles intercepts direct attacks.'),
  barrier: S('barrier', 'Barrier', '◇', true, 'source', 'Absorbs damage before health.', 12),
  riposte: S('riposte', 'Riposte', '⤺', true, 'source', 'Counterattacks the next melee attack.'),
  overwatch: S('overwatch', 'Overwatch', '◉', true, 'source', 'Fires at the first enemy that moves in range and sight.'),
  marked: S('marked', 'Marked', '⌖', false, 'end', 'Takes 2 more damage; critical hits are more likely.'),
  exposed: S('exposed', 'Exposed', '⊘', false, 'end', 'Terrain and formation give no defence.'),
  chilled: S('chilled', 'Chilled', '❄', false, 'end', '-2 movement. Fire melts it for bonus damage.'),
  frozen: S('frozen', 'Frozen', '❅', false, 'end', 'Starts its turn with 2 fewer action points, cannot react. Physical hits shatter it.'),
  burning: S('burning', 'Burning', '♨', false, 'end', 'Takes damage at the start of each turn.', 4),
  soaked: S('soaked', 'Soaked', '≈', false, 'end', 'Frost freezes it solid. Storm deals +2.'),
  rooted: S('rooted', 'Rooted', '⚘', false, 'end', 'Cannot move.'),
  inspired: S('inspired', 'Inspired', '✦', true, 'end', 'Deals 2 more damage.'),
  hastened: S('hastened', 'Hastened', '»', true, 'end', 'Gains 1 extra action point at the start of its next turn.'),
  concealed: S('concealed', 'Concealed', '☾', true, 'end', 'Cannot be targeted from more than 2 tiles away. Ends on attacking.'),
  weakened: S('weakened', 'Weakened', '↓', false, 'end', 'Deals 2 less damage.'),
  fury: S('fury', 'Fury', '▲', true, 'end', 'Deals 1 more damage per stack. Frost cools it.', 4),
  revealed: S('revealed', 'Revealed', '◎', false, 'end', 'Its next intended action is shown.'),
  challenged: S('challenged', 'Challenged', '⚔', false, 'end', 'Deals 3 less damage to anyone but the challenger.'),
  regen: S('regen', 'Mending', '✚', true, 'end', 'Recovers health at the start of each turn.', 4),
  imbued: S('imbued', 'Imbued', '✧', true, 'end', 'Basic attacks carry an element.'),
  resonant: S('resonant', 'Resonant', '❖', true, 'end', 'Crystal interactions it causes restore 2 more focus.'),
};
