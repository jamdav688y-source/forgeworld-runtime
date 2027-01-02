// Typed contracts shared by simulation, AI, campaign and presentation.
export interface Pos { x: number; y: number }
export type Side = 'player' | 'enemy';
export type Element = 'physical' | 'frost' | 'fire' | 'arcane' | 'storm' | 'wind';
export type TerrainId = 'snow' | 'stone' | 'bridge' | 'forest' | 'ruins' | 'highland' | 'shallow' | 'deep' | 'ice'
  | 'fort' | 'marsh' | 'crystal' | 'ash' | 'wall';
export interface TerrainDef {
  id: TerrainId; name: string; movementCost: number; defenseModifier: number; visibilityModifier: number;
  traversable: boolean; interactionTags: string[]; color: string; note: string;
}
export type StatusId = 'guard' | 'protected' | 'barrier' | 'riposte' | 'overwatch' | 'marked' | 'exposed' | 'chilled' | 'frozen'
  | 'burning' | 'soaked' | 'rooted' | 'inspired' | 'hastened' | 'concealed' | 'weakened' | 'fury' | 'revealed' | 'challenged'
  | 'regen' | 'imbued' | 'resonant';
export interface Status { id: StatusId; dur: number; n: number; src?: string; el?: Element }
export interface StatusDef { id: StatusId; name: string; icon: string; good: boolean; tick: 'source' | 'end'; stacks?: number; desc: string }

export type EffectTo = 'target' | 'self' | 'team' | 'foes' | 'objective';
export type Effect =
  | { k: 'damage'; n: number; flat?: boolean; to?: EffectTo }
  | { k: 'heal'; n: number; to?: EffectTo }
  | { k: 'status'; s: StatusId; dur: number; n?: number; el?: Element; to?: EffectTo }
  | { k: 'cleanse'; to?: EffectTo }
  | { k: 'terrain'; t: TerrainId; dur: number }
  | { k: 'freezeWater'; dur: number }
  | { k: 'mist'; dur: number } | { k: 'burnTile'; dur: number } | { k: 'elev'; n: number }
  | { k: 'push'; n: number } | { k: 'leap' } | { k: 'charge' }
  | { k: 'reposition'; n: number }
  | { k: 'focus'; n: number; to?: EffectTo } | { k: 'ap'; n: number; to?: EffectTo }
  | { k: 'lose'; n: number }
  | { k: 'summon'; unit: string; dur: number }
  | { k: 'allyStrike'; bond?: boolean }
  | { k: 'delay' } | { k: 'advance' }
  | { k: 'draw'; n: number } | { k: 'command'; n: number };

export interface Area { shape: 'single' | 'burst' | 'line'; r: number }
export interface UseDef {
  id: string; name: string; desc: string;
  range: [number, number]; los?: boolean;
  target: 'enemy' | 'ally' | 'self' | 'tile' | 'free' | 'none'; // free = unoccupied, walkable tile
  who?: 'enemies' | 'allies' | 'all';                           // filter for units in the area
  area?: Area; element?: Element; effects: Effect[];
  straight?: boolean;                                           // target must be on a row or column
}
export interface AbilityDef extends UseDef { ap: number; focus: number; cooldown: number; basic?: boolean; tags: string[] }
export type Faction = 'crossing' | 'highland' | 'ashen' | 'hollow' | 'crystal' | 'crown';
export type CardUpgrade = 'swift' | 'potent' | 'lasting';
export interface CardDef extends UseDef {
  faction: Faction; rarity: 'common' | 'rare' | 'epic'; cost: number;
  type: 'spell' | 'tactic' | 'formation' | 'summon' | 'ward' | 'equipment' | 'decree';
  tags: string[]; upgrades: CardUpgrade[]; exhaust?: boolean; synergy: string;
}
/** A card the player owns. `up` is its chosen upgrade variant. */
export interface CardInst { uid: string; id: string; up?: CardUpgrade }

export type Cond = 'highGround' | 'targetMarked' | 'targetCold' | 'targetWet' | 'notMoved' | 'moved4' | 'isolated' | 'targetFull' | 'rear'
  | 'newElement' | 'onCrystal' | 'onIce' | 'onCold' | 'inCover' | 'belowHalf' | 'fullFocus' | 'front' | 'adjacentAlly' | 'crystalCombo';
export type HookOn = 'battleStart' | 'turnStart' | 'turnEnd' | 'kill' | 'protect' | 'hurt' | 'combo' | 'counter' | 'cast' | 'halfHp';
export interface Hook { on: HookOn; when?: Cond; once?: 'turn' | 'battle'; fx: Effect[]; label?: string }
export type Flag = 'iceWalker' | 'permafrost' | 'mirrorIce' | 'perch' | 'sightline' | 'pathfinder' | 'unbroken' | 'crush' | 'embers'
  | 'climber' | 'warm' | 'cheapCard' | 'longSight' | 'chillWeakens' | 'medic';
export interface PassiveDef {
  id: string; name: string; desc: string;
  stat?: Partial<Record<'maxHp' | 'power' | 'armor' | 'move' | 'init' | 'focusMax' | 'focusStart', number>>;
  dmg?: { n: number; when?: Cond }[]; def?: { n: number; when?: Cond }[];
  aura?: { r: number; dmg?: number; def?: number };
  hooks?: Hook[]; flags?: Flag[]; basicElement?: Element;
}
export type ClassId = 'vanguard' | 'frostwarden' | 'ranger' | 'arcanist' | 'duelist' | 'tactician';
export interface SkillNode { id: string; path: 0 | 1; tier: number; ability?: string; passive?: string }
export interface UnitTemplate {
  id: string; name: string; hp: number; power: number; armor: number; move: number; init: number; focus: number;
  abilities: string[]; passives: string[]; look: string; role: string; structure?: boolean; desc: string;
}
export interface ClassDef extends UnitTemplate { id: ClassId; paths: [string, string]; nodes: SkillNode[]; strengths: string; weaknesses: string; color: string }

export type Personality = 'sentinel' | 'vanguard' | 'oracle' | 'marshal' | 'raider';
export type Difficulty = 'story' | 'standard' | 'hard';

export interface Tile { t: TerrainId; elev: number; base?: TerrainId; until?: number; fire?: number; mist?: number }
export interface Unit {
  id: string; name: string; side: Side; ctrl: 'human' | 'ai'; def: string; look: string; charId?: string; tag?: string;
  x: number; y: number; face: number; hp: number; maxHp: number; power: number; armor: number; move: number; init: number;
  ap: number; focus: number; focusMax: number; abilities: string[]; cds: Record<string, number>; statuses: Status[]; passives: string[];
  alive: boolean; escaped?: boolean; structure: boolean; commander?: boolean; personality: Personality; life?: number;
  turn: { moved: number; iceUsed?: boolean; once: string[]; cheap?: boolean }; battleOnce: string[]; lastEl?: Element; bond?: string;
}
export type Objective =
  | { type: 'rout' } | { type: 'slay'; tag: string } | { type: 'hold'; tiles: Pos[]; rounds: number }
  | { type: 'survive'; rounds: number } | { type: 'escape'; tiles: Pos[]; count: number; opens?: number } | { type: 'destroy'; tag: string };
export type Bonus = { type: 'fast'; rounds: number } | { type: 'noDown' } | { type: 'combos'; n: number } | { type: 'protect'; tag: string; name: string };
export interface Reinforcement { round: number; units: string[]; at: Pos[]; side?: Side }
export type Phase = 'INITIALIZE' | 'ROUND_START' | 'TURN_START' | 'AWAIT_ACTION' | 'VALIDATE_ACTION' | 'RESOLVE_ACTION' | 'PRESENT_EVENTS'
  | 'TURN_END' | 'ROUND_END' | 'CHECK_VICTORY' | 'COMPLETE';
export interface UnitStats { dmg: number; taken: number; heal: number; kills: number; uses: Record<string, number> }
export interface BattleState {
  schema: 1; id: string; seed: number; rng: number; stateVersion: number; phase: Phase; round: number;
  w: number; h: number; tiles: Tile[]; terrainVersion: number; units: Unit[]; order: string[]; turnIdx: number; nextId: number;
  objective: Objective; holdProgress: number; protect: string[]; roundLimit?: number; bonuses: Bonus[]; reinforcements: Reinforcement[];
  deck: { draw: CardInst[]; hand: CardInst[]; discard: CardInst[]; gone: CardInst[] }; command: number; commandMax: number;
  items: Record<string, number>; difficulty: Difficulty; tier: number;
  condition?: string;
  outcome: null | 'victory' | 'defeat'; outcomeReason: string;
  combos: Record<string, number>; downed: string[]; stats: Record<string, UnitStats>; cardUses: Record<string, number>; actions: number;
}
export type Action =
  | { type: 'move'; actorId: string; to: Pos; expectedStateVersion: number }
  | { type: 'ability'; actorId: string; abilityId: string; target: Pos; target2?: Pos; expectedStateVersion: number }
  | { type: 'card'; actorId: string; cardUid: string; target: Pos; target2?: Pos; expectedStateVersion: number }
  | { type: 'item'; actorId: string; itemId: string; target: Pos; target2?: Pos; expectedStateVersion: number }
  | { type: 'end'; actorId: string; expectedStateVersion: number };
export type GameEvent =
  | { e: 'round'; round: number } | { e: 'turn'; id: string }
  | { e: 'move'; id: string; path: Pos[]; kind: 'walk' | 'leap' | 'push' | 'charge' }
  | { e: 'use'; id: string; name: string; useId: string; el?: Element; target: Pos; tiles: Pos[]; card?: boolean }
  | { e: 'damage'; id: string; src?: string; n: number; absorbed: number; el: Element; crit?: boolean; hp: number; why: string }
  | { e: 'heal'; id: string; n: number; hp: number } | { e: 'status'; id: string; s: StatusId; n: number } | { e: 'statusEnd'; id: string; s: StatusId }
  | { e: 'terrain'; tiles: Pos[]; to: TerrainId } | { e: 'tilefx'; tiles: Pos[]; fx: 'fire' | 'mist' | 'elev' | 'spark' }
  | { e: 'combo'; rule: string; name: string; at: Pos } | { e: 'down'; id: string } | { e: 'spawn'; id: string } | { e: 'escape'; id: string }
  | { e: 'note'; id?: string; text: string } | { e: 'draw'; n: number } | { e: 'hold'; n: number; of: number }
  | { e: 'end'; outcome: 'victory' | 'defeat'; reason: string };
export interface Result { ok: boolean; error?: string; state: BattleState; events: GameEvent[] }
