import type { BattleState, CardInst, ClassId, Difficulty } from '../core/types.ts';
export type Injury = 'wound' | 'arm' | 'leg';
export interface Character {
  id: string; name: string; classId: ClassId; level: number; experience: number; skillPoints: number; skills: string[];
  equipment: { weapon?: string; relic?: string }; injuries: Injury[]; battles: number;
}
export type Resource = 'gold' | 'supplies' | 'essence' | 'influence';
export type FactionId = 'crossing' | 'ashen' | 'hollow' | 'crystal';
export type BuildingId = 'council' | 'training' | 'archive' | 'forge' | 'infirmary' | 'scout' | 'depot';
export interface Journal { combos: string[]; foes: string[]; cards: string[] }
export interface RewardOption { kind: 'card' | 'equipment' | 'resource' | 'upgrade' | 'xp'; id: string; n?: number }
export interface PendingReward { nodeId: string; options: RewardOption[]; claimed: boolean }
export interface BattleRecord { node: string; outcome: string; rounds: number; seed: number }
export interface Campaign {
  schema: 2; seed: number; rng: number; difficulty: Difficulty; createdTurn: number;
  region: string; node: string | null; completed: string[]; regionsDone: string[];
  characters: Character[]; squad: string[]; bonds: Record<string, number>;
  resources: Record<Resource, number>; collection: CardInst[]; deck: string[]; // deck holds card uids
  armoury: string[]; items: Record<string, number>; buildings: Record<BuildingId, number>;
  flags: Record<string, number>; reputation: Record<FactionId, number>; log: string[];
  pending: PendingReward | null; rewardLog: string[]; battle: BattleState | null; journal: Journal; ending: string | null;
  records: BattleRecord[]; nextUid: number; stats: { won: number; lost: number; combos: number };
}
