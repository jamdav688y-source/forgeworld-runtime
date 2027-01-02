import test from 'node:test'; import assert from 'node:assert/strict';
import * as C from '../src/campaign/campaign.ts'; import { Saves, MemoryStore, pack, unpack, campaignProblems, SAVE_SCHEMA, DEFAULT_SETTINGS } from '../src/persistence/save.ts'; import type { Campaign } from '../src/campaign/types.ts';
import { autoBattle, autoCampaign } from '../tools/autoplay.ts'; import { EVENTS, ENDINGS, REGIONS } from '../src/content/world.ts'; import { newExpedition, startStage, finishStage, claimStage, EXPEDITION_STAGES } from '../src/campaign/generate.ts'; import { resolve, activeUnit } from '../src/combat/engine.ts'; import { plan } from '../src/ai/ai.ts';
const win = (c: Campaign) => { c.battle = { ...c.battle!, phase: 'COMPLETE', outcome: 'victory', outcomeReason: 'test' }; return C.finishBattle(c); }, lose = (c: Campaign) => { c.battle = { ...c.battle!, phase: 'COMPLETE', outcome: 'defeat', outcomeReason: 'test', downed: c.squad.slice(0, 1) }; return C.finishBattle(c); };
/** Walk the campaign graph with scripted wins. */
function walk(c: Campaign, pickChoice: (ev: string) => string, until = '', region = (o: string[]) => o[0]) { for (let i = 0; i < 99 && !c.ending; i++) { if (c.pending) C.claimReward(c, 0); const n = C.availableNodes(c); if (!n.length) { C.travel(c, region(C.availableRegions(c))); continue; } if (n[0] === until) return c; if (EVENTS[n[0]]) C.chooseEvent(c, n[0], pickChoice(n[0])); else { C.startBattle(c, n[0]); win(c); } } return c; }
const GOOD: Record<string, string> = { r1_e1: 'feed', r1_e2: 'trial', r2_e1: 'duel', r2_e2: 'return', r3_e1: 'share', r3_e2: 'oath', r4_e1: 'memory', r4_e2: 'empty', r5_e1: 'listen', r5_e2: 'open', r6_e1: 'read', r6_e2: 'share' };
const BAD: Record<string, string> = { r1_e1: 'hire', r1_e2: 'spare', r2_e1: 'climb', r2_e2: 'sell', r3_e1: 'burn', r3_e2: 'leave', r4_e1: 'refuse', r4_e2: 'seed', r5_e1: 'silence', r5_e2: 'seal', r6_e1: 'burn', r6_e2: 'break' };
test('a battle result commits once; a reward is claimed once', () => {
  const c = C.newCampaign(1); C.startBattle(c, 'r1_1'); assert.throws(() => C.finishBattle(c), /not over/); assert.throws(() => C.startBattle(c, 'r1_1')); const gold = c.resources.gold; win(c); assert.ok(c.resources.gold > gold); assert.throws(() => C.finishBattle(c)); assert.throws(() => C.claimReward(c, 9)); const o = C.claimReward(c, 0); assert.equal(o.kind, 'card'); assert.throws(() => C.claimReward(c, 0), /No reward/); assert.throws(() => C.startBattle(c, 'r1_1'), /not available/); assert.equal(c.rewardLog.length, 1);
});
test('defeat is survivable: injury, retry, no farming', () => { const c = C.newCampaign(2); C.startBattle(c, 'r1_1'); const r = lose(c); assert.equal(r.injuries.length, 1); assert.deepEqual(C.availableNodes(c), ['r1_1']); assert.equal(c.pending, null); const xp = c.characters[0].experience; C.startBattle(c, 'r1_1'); lose(c); assert.equal(c.characters[0].experience, xp); });
test('choosing a route closes the other', () => { const c = walk(C.newCampaign(3), e => GOOD[e], 'r1_2'); assert.deepEqual(C.availableNodes(c), ['r1_2', 'r1_2b']); C.startBattle(c, 'r1_2b'); win(c); C.claimReward(c, 0); assert.deepEqual(C.availableNodes(c), ['r1_3']); assert.throws(() => C.startBattle(c, 'r1_2')); });
test('the campaign completes along generous and ruthless paths, in either region order', () => {
  for (const [p, end] of [[GOOD, 'share'], [BAD, 'break']] as const) for (const r of [0, 1]) { const c = walk(C.newCampaign(10 + r), e => (p as Record<string, string>)[e], '', o => o[Math.min(r, o.length - 1)]); assert.equal(c.ending, end); assert.ok(ENDINGS[c.ending!]); assert.equal(c.regionsDone.length, Object.keys(REGIONS).length); assert.equal(c.characters.length, 6); assert.throws(() => C.build(c, 'forge'), /over/); }
});
test('choices change later encounters and the available ending', () => {
  const g = walk(C.newCampaign(20), e => GOOD[e], 'r6_3'), b = walk(C.newCampaign(20), e => BAD[e], 'r6_3'); assert.equal(C.oaths(g).length, 4); assert.equal(C.encounterFor(g, 'r6_3').notes.length, 4); assert.equal(C.encounterFor(b, 'r6_3').notes.length, 0);
  const share = EVENTS.r6_e2.choices.find(x => x.id === 'share')!; assert.equal(C.choiceBlocked(g, share), null); assert.match(C.choiceBlocked(b, share)!, /3 sworn/); assert.match(C.choiceBlocked(b, EVENTS.r3_e2.choices[0])!, /goodwill/);
  const a = walk(C.newCampaign(21), e => GOOD[e], 'r1_3'), i = walk(C.newCampaign(21), e => (e === 'r1_e1' ? 'pass' : GOOD[e]), 'r1_3'); assert.notDeepEqual(C.encounterFor(a, 'r1_3').spec.reinforcements, C.encounterFor(i, 'r1_3').spec.reinforcements);
});
test('no two choices of an event have identical consequences', () => { for (const e of Object.values(EVENTS)) { const s = e.choices.map(c => JSON.stringify(c.does)); assert.equal(new Set(s).size, s.length, e.id); for (const c of e.choices) { assert.ok(c.hint); for (const d of c.does) if (d.k === 'res' && d.n < 0) assert.ok((c.needs?.res?.[d.r] ?? 0) >= -d.n, `${e.id}.${c.id} can go negative`); } } });
test('kingdom: costs are enforced and every building changes what is possible', () => {
  const c = C.newCampaign(4); c.resources = { gold: 9999, supplies: 20, essence: 20, influence: 20 }; assert.throws(() => C.respec(c, 'maera')); assert.throws(() => C.buyItem(c, 'draught'), /Depot/); assert.throws(() => C.treat(c, 'maera')); assert.throws(() => C.upgradeCard(c, c.deck[0], 'swift')); assert.equal(C.craftable(c).length, 0); assert.equal(C.squadSize(c), 4);
  for (const b of ['council', 'training', 'archive', 'forge', 'infirmary', 'scout', 'depot'] as const) for (let i = 0; i < 3; i++) C.build(c, b); assert.throws(() => C.build(c, 'forge'), /complete/); assert.equal(C.craftable(c).length, 12); C.craft(c, 'eq_oathplate'); assert.throws(() => C.craft(c, 'eq_oathplate')); C.equip(c, 'maera', 'eq_oathplate', 'relic'); assert.equal(c.armoury.length, 0); assert.equal(C.heroStats(c.characters[0]).armor, 3); assert.throws(() => C.equip(c, 'sevrin', 'eq_oathplate', 'relic')); C.equip(c, 'maera', null, 'relic'); assert.deepEqual(c.armoury, ['eq_oathplate']);
  for (let i = 0; i < 6; i++) C.buyItem(c, 'draught'); assert.throws(() => C.buyItem(c, 'draught'), /full/); C.upgradeCard(c, c.deck[0], 'swift'); assert.throws(() => C.upgradeCard(c, c.deck[0], 'swift')); assert.equal(C.squadSize(c), 5); c.resources = { gold: 0, supplies: 0, essence: 0, influence: 0 }; assert.throws(() => C.exchange(c), /gold/); assert.ok(Object.values(c.resources).every(v => v === 0));
});
test('skills: points, order, respec', () => { const c = C.newCampaign(5), m = c.characters[0]; assert.throws(() => C.learnSkill(c, 'maera', 'vanguard.0.0'), /points/); m.skillPoints = 3; assert.throws(() => C.learnSkill(c, 'maera', 'vanguard.0.1'), /previous/); C.learnSkill(c, 'maera', 'vanguard.0.0'); C.learnSkill(c, 'maera', 'vanguard.0.1'); assert.ok(C.heroStats(m).abilities.includes('hold_the_line') && C.heroStats(m).passives.includes('oathbound')); c.buildings.training = 1; C.respec(c, 'maera'); assert.equal(m.skillPoints, 3); assert.equal(c.resources.essence, 0); });
test('deck rules are enforced before battle', () => { const c = C.newCampaign(6), d = c.deck.slice(); C.setDeck(c, d.slice(1)); assert.throws(() => C.startBattle(c, 'r1_1'), /exactly 15/); assert.throws(() => C.setDeck(c, [...d.slice(1), d[2]]), /Duplicate/); assert.throws(() => C.setDeck(c, ['zzz'])); C.setDeck(c, d); C.startBattle(c, 'r1_1'); });
test('bonds form and unlock a cooperative action', () => { const c = C.newCampaign(7); c.bonds['maera|sevrin'] = C.BOND_LEVEL; C.startBattle(c, 'r1_1'); assert.ok(c.battle!.units.filter(u => u.abilities.includes('bond_strike')).length === 2); });
// ---- persistence
const play = (s: Campaign['battle'], n: number) => { for (let i = 0; i < n && s!.phase !== 'COMPLETE'; i++) s = resolve(s!, plan(s!, activeUnit(s!)!.ctrl === 'human' ? { cards: true } : {}).action).state; return s; };
test('save/load equivalence, including mid-battle: the future is identical', () => { const c = C.newCampaign(8), st = new Saves(new MemoryStore()); C.startBattle(c, 'r1_1'); c.battle = play(c.battle, 9); st.saveCampaign(1, c, 1); const l = st.loadCampaign(1)!; assert.ok('value' in l); assert.deepEqual(l.value, JSON.parse(JSON.stringify(c))); assert.deepEqual(JSON.parse(JSON.stringify(play(l.value.battle, 200))), JSON.parse(JSON.stringify(play(c.battle, 200)))); });
test('corruption falls back to the backup; total loss is reported, not thrown', () => {
  const m = new MemoryStore(), st = new Saves(m), c = C.newCampaign(9); st.saveCampaign(1, c, 1); c.resources.gold = 77; st.saveCampaign(1, c, 2); const good = m.read('slot1')!;
  for (const bad of ['', '{', good.slice(0, 500), good.replace('77', '99'), '{"app":"x"}', 'null']) { m.write('slot1', bad); const l = st.loadCampaign(1)!; assert.ok('value' in l, bad.slice(0, 20)); assert.ok(l.recovered); assert.equal(l.value.resources.gold, 40); } m.write('slot1', 'x'); st.saveCampaign(1, c, 3); assert.ok(m.read('slot1.bak')!.includes('40'), 'a damaged save never replaces the backup'); m.write('slot1', 'x'); m.write('slot1.bak', 'y'); assert.ok('error' in st.loadCampaign(1)!); assert.equal(st.loadCampaign(2), null);
});
test('migration: a schema 1 campaign loads, validates and is playable', () => {
  const c = C.newCampaign(11), ids = C.deckIds(c), { collection, deck: _d, nextUid: _n, items: _i, journal: _j, bonds: _b, rewardLog: _r, buildings: _bd, ...rest } = c; const v1 = { ...rest, schema: 1, cards: collection.map(k => k.id), deck: ids, buildings: { forge: 1 } }; const u = unpack<Campaign>(pack(v1, { title: '', detail: '', when: 0 }), campaignProblems); assert.ok(u.ok, JSON.stringify(u)); assert.equal(u.migratedFrom, 1); assert.deepEqual(C.deckIds(u.value), ids); assert.equal(u.value.buildings.forge, 1); assert.equal(u.value.schema, SAVE_SCHEMA); C.startBattle(u.value, 'r1_1');
  const f = unpack(pack({ ...c, schema: 99 }, { title: '', detail: '', when: 0 }), campaignProblems); assert.ok(!f.ok && /newer/.test(f.error));
});
test('invalid data is refused on save and load', () => { const st = new Saves(new MemoryStore()), c = C.newCampaign(12); c.resources.gold = -1; assert.throws(() => st.saveCampaign(1, c, 1), /invalid/); });
test('settings persist and survive junk', () => { const m = new MemoryStore(), st = new Saves(m); st.saveSettings({ ...DEFAULT_SETTINGS, music: 0.1, muted: true }); assert.equal(new Saves(m).settings().music, 0.1); m.write('settings', '{"music":"loud","shake":0.2'); assert.deepEqual(st.settings(), DEFAULT_SETTINGS); m.write('settings', '{"music":"loud","shake":0.2}'); assert.deepEqual(st.settings(), { ...DEFAULT_SETTINGS, shake: 0.2 }); });
// ---- expedition
test('expedition: seeded, resumable, varied, completable', () => {
  const party = ['maera', 'sevrin', 'tamsin', 'oriel'], a = newExpedition(5, party, 'standard', 'river_guard'), b = newExpedition(5, party, 'standard', 'river_guard'); assert.deepEqual(a, b); assert.notDeepEqual(a.options, newExpedition(6, party, 'standard', 'river_guard').options); assert.throws(() => newExpedition(1, ['maera'], 'standard', 'river_guard'));
  startStage(a, 0); startStage(b, 0); assert.deepEqual(a.battle, b.battle); const st = new Saves(new MemoryStore()); st.saveExpedition(a, 1); const l = st.loadExpedition()!; assert.ok('value' in l); assert.deepEqual(l.value, JSON.parse(JSON.stringify(a))); assert.throws(() => startStage(a, 0));
  for (let i = 0; i < EXPEDITION_STAGES; i++) { if (!a.battle) startStage(a, i % 2); a.battle = { ...a.battle!, phase: 'COMPLETE', outcome: 'victory' }; finishStage(a); if (a.reward) { claimStage(a, 0); assert.throws(() => claimStage(a, 0)); } } assert.equal(a.over, 'won');
});
test('a whole campaign is winnable by the headless player through public functions', () => { const c = autoCampaign(1, 'story', 'story', undefined, { check: true, maxTries: 12 }); assert.ok(c.ending); assert.ok(autoBattle); });
test('opening plans change the opening state and nothing is free', () => {
  for (const k of Object.keys(C.STRATEGIES) as C.Strategy[]) {
    const c = C.newCampaign(5, 'standard', 'river_guard'), { state } = C.startBattle(c, 'r1_1', k), hs = state.units.filter(u => u.charId);
    if (k === 'press') assert.ok(hs.every(u => u.statuses.some(s => s.id === 'inspired')));
    if (k === 'brace') assert.ok(hs.every(u => u.statuses.some(s => s.id === 'barrier')) && !hs.some(u => u.statuses.some(s => s.id === 'inspired')));
    if (k === 'prepare') { const d = C.newCampaign(5, 'standard', 'river_guard'), other = C.startBattle(d, 'r1_1', 'brace').state; assert.equal(state.command, other.command + 1); }
  }
});
test('expedition stages vary: no biome or objective twice running, and seeds differ', () => {
  const firsts = new Set<string>();
  for (let seed = 0; seed < 30; seed++) {
    const x = newExpedition(seed, ['maera', 'sevrin', 'tamsin', 'oriel'], 'standard', 'river_guard'); firsts.add(x.options[0].biome + x.options[0].objective);
    for (let i = 0; i < 2; i++) { const o = x.options[0], r = startStage(x, 0); x.battle = { ...r.state, phase: 'COMPLETE', outcome: 'victory', outcomeReason: '' }; finishStage(x); claimStage(x, 0); for (const n of x.options) { assert.notEqual(n.biome, o.biome); assert.notEqual(n.objective, o.objective); } }
  }
  assert.ok(firsts.size > 10, `only ${firsts.size} different openings in 30 seeds`);
});
test('an escape exit does nothing before it opens', () => {
  const x = newExpedition(1, ['maera', 'sevrin', 'tamsin', 'oriel'], 'standard', 'river_guard'); x.options[0] = { ...x.options[0], objective: 'escape' }; const { state } = startStage(x, 0), o = state.objective; assert.equal(o.type, 'escape'); if (o.type !== 'escape') return;
  const s = structuredClone(state), u = s.units.find(k => k.id === s.order[s.turnIdx])!; if (u.ctrl !== 'human') return; u.x = o.tiles[0].x; u.y = o.tiles[0].y; const early = resolve(s, { type: 'end', actorId: u.id, expectedStateVersion: s.stateVersion }); assert.ok(!early.state.units.find(k => k.id === u.id)!.escaped);
  const late = structuredClone(s); late.round = o.opens!; const r = resolve(late, { type: 'end', actorId: u.id, expectedStateVersion: late.stateVersion }); assert.ok(r.state.units.find(k => k.id === u.id)!.escaped);
});
test('resolve grows with defeats, so a campaign cannot stall', () => {
  const c = C.newCampaign(9); const first = C.startBattle(c, 'r1_1').state.units.find(u => u.charId === 'maera')!.power; lose(c);
  for (let i = 0; i < 5; i++) { C.startBattle(c, 'r1_1'); lose(c); } assert.equal(C.resolveBonus(c, 'r1_1'), 5); const u = C.startBattle(c, 'r1_1').state.units.find(x => x.charId)!; void u;
  const m = c.battle!.units.find(x => x.charId === 'maera'); if (m) assert.ok(m.power >= first + 2); assert.match(C.resolveText(c, 'r1_1'), /\+2 Command, a 15-point Barrier and \+3 power/);
});
