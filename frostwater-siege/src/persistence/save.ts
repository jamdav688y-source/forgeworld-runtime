// Versioned, checksummed saves. Storage is injected so the same code runs on localStorage, Electron files and in tests.
import type { Campaign } from '../campaign/types.ts';
import type { Expedition } from '../campaign/generate.ts';
import { CARDS } from '../content/cards.ts'; import { EQUIPMENT } from '../content/passives.ts'; import { CLASSES, UNITS } from '../content/units.ts'; import { REGIONS } from '../content/world.ts'; import { ABILITIES } from '../content/abilities.ts'; import { TERRAIN } from '../content/terrain.ts';
import type { BattleState } from '../core/types.ts';
export const SAVE_SCHEMA = 2, SLOTS = 3;
/** write() must be atomic: after a crash the old or the new text is present, never a mixture. */
export interface Store { read(key: string): string | null; write(key: string, text: string): void; remove(key: string): void }
export interface SaveMeta { title: string; detail: string; when: number }
interface Envelope { app: 'frostwater-siege'; schema: number; checksum: string; meta: SaveMeta; payload: unknown }
export interface Settings { master: number; music: number; sfx: number; muted: boolean; reducedMotion: boolean; shake: number; animSpeed: number; quality: 'auto' | 'low' | 'balanced' | 'high' | 'cinematic'; uiScale: number; tutorial: boolean; debugAI: boolean; showFps: boolean }
export const DEFAULT_SETTINGS: Settings = { master: 0.8, music: 0.5, sfx: 0.8, muted: false, reducedMotion: false, shake: 0.6, animSpeed: 1, quality: 'auto', uiScale: 1, tutorial: true, debugAI: false, showFps: false };

export function checksum(text: string): string { let a = 0x811c9dc5, b = 5381; for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0'); }

type Json = Record<string, any>;
/** MIGRATIONS[n] upgrades a campaign payload from schema n to n+1. */
export const MIGRATIONS: Record<number, (p: Json) => Json> = {
  // 1 -> 2: decks became lists of card uids (were card ids); items, journal, bonds, reward log and the seven-building kingdom were added.
  1: p => {
    const collection: Json[] = [], taken = new Set<string>(); let uid = 1;
    for (const id of p.cards ?? []) collection.push({ uid: 'c' + uid++, id });
    const deck = (p.deck ?? []).map((id: string) => { const k = collection.find(c => c.id === id && !taken.has(c.uid)); if (k) { taken.add(k.uid); return k.uid; } const n = { uid: 'c' + uid++, id }; collection.push(n); taken.add(n.uid); return n.uid; });
    const { cards: _cards, ...rest } = p;
    return { difficulty: 'standard', createdTurn: 0, bonds: {}, armoury: [], items: {}, flags: {}, log: [], pending: null, rewardLog: [], battle: null, ending: null, records: [], stats: { won: 0, lost: 0, combos: 0 }, ...rest, schema: 2, collection, deck, nextUid: uid,
      buildings: { council: 0, training: 0, archive: 0, forge: 0, infirmary: 0, scout: 0, depot: 0, ...(p.buildings ?? {}) }, journal: p.journal ?? { combos: [], foes: [], cards: [...new Set(collection.map(c => c.id))] } };
  },
};
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x), arr = Array.isArray;
export function battleProblems(b: BattleState): string | null {
  if (b.schema !== 1 || !arr(b.units) || !arr(b.tiles) || b.tiles.length !== b.w * b.h) return 'battle shape';
  if (!b.tiles.every(t => TERRAIN[t.t])) return 'battle terrain';
  if (!b.units.every(u => (UNITS[u.def] || CLASSES[u.def as 'ranger']) && num(u.hp) && u.hp >= 0 && u.hp <= u.maxHp && u.x >= 0 && u.y >= 0 && u.x < b.w && u.y < b.h && u.abilities.every(a => ABILITIES[a]))) return 'battle units';
  if (b.phase !== 'AWAIT_ACTION' && b.phase !== 'COMPLETE') return 'battle phase';
  return null;
}
/** Returns null when valid, otherwise what is wrong. */
export function campaignProblems(c: Json): string | null {
  if (!c || typeof c !== 'object') return 'not an object'; if (c.schema !== SAVE_SCHEMA) return 'schema';
  if (!num(c.seed) || !num(c.rng) || !num(c.nextUid)) return 'seed'; if (!REGIONS[c.region]) return 'region';
  for (const r of ['gold', 'supplies', 'essence', 'influence']) if (!num(c.resources?.[r]) || c.resources[r] < 0) return 'resources';
  if (!arr(c.characters) || !c.characters.length || !c.characters.every((h: Json) => CLASSES[h.classId as 'ranger'] && num(h.level) && h.level >= 1 && arr(h.skills) && arr(h.injuries) && h.equipment && Object.values(h.equipment).every(e => EQUIPMENT[e as string]))) return 'characters';
  if (!arr(c.squad) || !c.squad.every((i: string) => c.characters.some((h: Json) => h.id === i))) return 'squad';
  if (!arr(c.collection) || !c.collection.every((k: Json) => CARDS[k.id] && k.uid)) return 'collection'; if (!arr(c.deck) || !c.deck.every((u: string) => c.collection.some((k: Json) => k.uid === u))) return 'deck';
  if (!arr(c.completed) || !arr(c.regionsDone) || !arr(c.rewardLog) || !arr(c.records) || !c.flags || !c.reputation || !c.buildings || !c.journal || !c.items) return 'progress';
  return c.battle ? battleProblems(c.battle) : null;
}
export function expeditionProblems(x: Json): string | null {
  if (!x || x.schema !== SAVE_SCHEMA) return 'schema'; if (!num(x.seed) || !num(x.stage) || !arr(x.party) || x.party.length !== 4 || !arr(x.collection) || !x.collection.every((k: Json) => CARDS[k.id])) return 'expedition shape';
  return x.battle ? battleProblems(x.battle) : null;
}
export const pack = (payload: unknown, meta: SaveMeta): string => { const body = JSON.stringify(payload); return JSON.stringify({ app: 'frostwater-siege', schema: SAVE_SCHEMA, checksum: checksum(body), meta, payload: body }); };
export type Unpacked<T> = { ok: true; value: T; meta: SaveMeta; migratedFrom?: number } | { ok: false; error: string };
export function unpack<T>(text: string | null, problems: (p: Json) => string | null): Unpacked<T> {
  if (!text) return { ok: false, error: 'empty' };
  try {
    const e = JSON.parse(text) as Envelope; if (e.app !== 'frostwater-siege' || typeof e.payload !== 'string') return { ok: false, error: 'not a Frostwater Siege save' };
    if (checksum(e.payload) !== e.checksum) return { ok: false, error: 'damaged (checksum mismatch)' };
    let p = JSON.parse(e.payload) as Json; const from = p.schema as number;
    if (from > SAVE_SCHEMA) return { ok: false, error: `made by a newer version (schema ${from})` };
    while (p.schema < SAVE_SCHEMA) { const m = MIGRATIONS[p.schema as number]; if (!m) return { ok: false, error: `unsupported old format (schema ${p.schema})` }; p = m(p); }
    const bad = problems(p); if (bad) return { ok: false, error: 'invalid data: ' + bad };
    return { ok: true, value: p as T, meta: e.meta, ...(from !== SAVE_SCHEMA ? { migratedFrom: from } : {}) };
  } catch (err) { return { ok: false, error: 'unreadable: ' + (err as Error).message }; }
}
export interface Loaded<T> { value: T; meta: SaveMeta; recovered?: string; migratedFrom?: number }
export class Saves {
  store: Store;
  constructor(store: Store) { this.store = store; }
  private put(key: string, payload: unknown, meta: SaveMeta, ok: (p: Json) => string | null) {
    const bad = ok(payload as Json); if (bad) throw new Error('Refusing to save invalid data: ' + bad);
    const cur = this.store.read(key); if (cur && unpack(cur, ok).ok) this.store.write(key + '.bak', cur); // only a good save may become the backup
    this.store.write(key, pack(payload, meta));
  }
  private get<T>(key: string, ok: (p: Json) => string | null): Loaded<T> | { error: string } | null {
    const main = this.store.read(key), bak = this.store.read(key + '.bak'); if (!main && !bak) return null;
    const a = unpack<T>(main, ok); if (a.ok) return a;
    const b = unpack<T>(bak, ok); if (b.ok) return { ...b, recovered: `The latest save was ${a.error}. Restored the previous one.` };
    return { error: a.error };
  }
  saveCampaign(slot: number, c: Campaign, when: number) { this.put('slot' + slot, c, { title: c.ending ? 'Complete' : `Chapter ${REGIONS[c.region].chapter}: ${REGIONS[c.region].name}`, detail: `${c.characters.length} heroes, level ${Math.max(...c.characters.map(h => h.level))}, ${c.stats.won} victories${c.battle ? ', in battle' : ''}`, when }, campaignProblems); }
  loadCampaign(slot: number) { return this.get<Campaign>('slot' + slot, campaignProblems); }
  saveExpedition(x: Expedition, when: number) { this.put('expedition', x, { title: `Stage ${Math.min(7, x.stage + 1)} of 7`, detail: `Seed ${x.seed}, score ${x.score}`, when }, expeditionProblems); }
  loadExpedition() { return this.get<Expedition>('expedition', expeditionProblems); }
  remove(key: string) { this.store.remove(key); this.store.remove(key + '.bak'); }
  settings(): Settings { try { const s = JSON.parse(this.store.read('settings') ?? '{}') as Json, out = { ...DEFAULT_SETTINGS } as Json; for (const k of Object.keys(out)) if (typeof s[k] === typeof out[k]) out[k] = s[k]; return out as Settings; } catch { return { ...DEFAULT_SETTINGS }; } }
  saveSettings(s: Settings) { this.store.write('settings', JSON.stringify(s)); }
}
export class MemoryStore implements Store { m = new Map<string, string>(); read(k: string) { return this.m.get(k) ?? null; } write(k: string, t: string) { this.m.set(k, t); } remove(k: string) { this.m.delete(k); } }
