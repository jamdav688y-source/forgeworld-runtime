import test from 'node:test'; import assert from 'node:assert/strict';
import { act, arena, hold, must, P, turnOf, U } from './helpers.ts';
import { activeUnit, forecast, resolve, setPhase, beginBattle, rangeOf, withImbue } from '../src/combat/engine.ts'; import { astar, destinations, has, lineOfSight, tileAt, getStatus, dist } from '../src/combat/grid.ts';
import { legalActions, plan, SKILL, MAX_NODES, predictIntent } from '../src/ai/ai.ts'; import { checkInvariants } from '../tools/invariants.ts'; import { autoBattle } from '../tools/autoplay.ts';
import { generate, BIOMES, type ObjType } from '../src/campaign/generate.ts'; import { createBattle } from '../src/combat/setup.ts'; import { makeCharacter } from '../src/campaign/campaign.ts'; import { deck } from './helpers.ts'; import { nextInt } from '../src/core/rng.ts'; import { ABILITIES } from '../src/content/abilities.ts'; import { CARDS } from '../src/content/cards.ts'; import { CLASSES } from '../src/content/units.ts'; import { RULES } from '../src/content/interactions.ts';
import type { BattleState } from '../src/core/types.ts';
const A = (abilityId: string, x: number, y: number) => ({ type: 'ability' as const, abilityId, target: P(x, y) });

test('movement: legal destinations only; water costs more; walls and cliffs block', () => {
  const s = turnOf(arena({ map: ['....#.....', '.~~.#.....', '....#.....', 'H...#.....', '....#.....', '..........'], at: [[0, 1]] }), 'maera'), u = U(s, 'maera'), d = destinations(s, u);
  assert.equal(d.get(1 * 10 + 1)!.cost, 3); assert.ok(!d.has(0 * 10 + 4)); assert.ok(!d.has(3 * 10 + 0), 'two-level cliff');
  assert.equal(act(s, { type: 'move', to: P(4, 0) }).ok, false); assert.equal(act(s, { type: 'move', to: P(9, 5) }).error, 'Cannot reach that tile'); assert.equal(must(s, { type: 'move', to: P(0, 2) }).state.units[0].ap, 2);
});
test('occupancy: cannot end on or pass through an enemy, may pass through an ally', () => {
  const m = ['......', '######', '######', '######']; const s = turnOf(arena({ map: m, heroes: ['maera', 'tamsin'], at: [[0, 0], [1, 0]], enemies: [['thrall', 4, 0]] }), 'maera'), d = destinations(s, U(s, 'maera'));
  assert.ok(!d.has(1)); assert.ok(d.has(2)); assert.ok(d.has(3)); assert.ok(!d.has(4) && !d.has(5));
});
test('paths are deterministic and A* agrees with Dijkstra on cost', () => {
  const s = arena({ map: ['..f...h...', '.~~...hH..', '...m..h...', '.f....,...', '..........', '..u.......'], at: [[0, 2]] }), u = U(s, 'maera');
  const p1 = astar(s, u, P(0, 2), P(9, 1)); assert.deepEqual(p1, astar(structuredClone(s), u, P(0, 2), P(9, 1))); assert.equal(dist(p1[0], P(0, 2)), 0); for (let i = 1; i < p1.length; i++) assert.equal(dist(p1[i], p1[i - 1]), 1);
});
test('line of sight is symmetric, blocked by walls and trees, opened by height', () => {
  const s = arena({ map: ['...#......', '...f......', 'H..f......', '..........'] });
  assert.equal(lineOfSight(s, P(1, 0), P(6, 0)), false); assert.equal(lineOfSight(s, P(1, 1), P(6, 1)), false); assert.equal(lineOfSight(s, P(0, 2), P(5, 2)), true); assert.equal(lineOfSight(s, P(1, 3), P(6, 3)), true);
  for (let i = 0; i < 400; i++) { const h = { rng: i }, a = P(nextInt(h, 10), nextInt(h, 4)), b = P(nextInt(h, 10), nextInt(h, 4)); assert.equal(lineOfSight(s, a, b), lineOfSight(s, b, a)); }
});
test('rejected actions leave state untouched', () => {
  const s = turnOf(arena({ enemies: [['thrall', 2, 1]] }), 'maera'), before = JSON.stringify(s), id = s.units[0].id, v = s.stateVersion;
  const bad: any[] = [{ type: 'move', actorId: id, to: P(-1, 0), expectedStateVersion: v }, { type: 'move', actorId: id, to: P(1.5, 1), expectedStateVersion: v }, { type: 'ability', actorId: id, abilityId: 'nope', target: P(2, 1), expectedStateVersion: v }, { type: 'ability', actorId: id, abilityId: 'ember_lance', target: P(2, 1), expectedStateVersion: v }, { type: 'ability', actorId: id, abilityId: 'strike', target: P(5, 5), expectedStateVersion: v }, { type: 'end', actorId: 'ghost', expectedStateVersion: v }, { type: 'end', actorId: s.units[1].id, expectedStateVersion: v }, { type: 'end', actorId: id, expectedStateVersion: v - 1 }, { type: 'card', actorId: id, cardUid: 'nope', target: P(1, 1), expectedStateVersion: v }, { type: 'item', actorId: id, itemId: 'draught', target: P(1, 1), expectedStateVersion: v }, { type: 'dance', actorId: id, expectedStateVersion: v }];
  for (const a of bad) { const r = resolve(s, a); assert.equal(r.ok, false, JSON.stringify(a)); assert.ok(r.error); assert.equal(r.state, s); } assert.equal(JSON.stringify(s), before);
});
test('an accepted action cannot be replayed', () => { const s = turnOf(arena(), 'maera'), a = { type: 'move' as const, actorId: s.units[0].id, to: P(2, 1), expectedStateVersion: s.stateVersion }; const r = resolve(s, a); assert.ok(r.ok); assert.equal(resolve(r.state, a).error, 'Stale action'); });
test('resources: AP, focus, cooldowns are spent and enforced', () => {
  let s = turnOf(arena({ heroes: ['tamsin'], enemies: [['thrall', 4, 1]] }), 'tamsin'); s = must(s, A('hunters_mark', 4, 1)).state; assert.equal(U(s, 'tamsin').ap, 2); assert.match(act(s, A('hunters_mark', 4, 1)).error!, /cooldown/);
  s = must(s, A('shot', 4, 1)).state; assert.equal(U(s, 'tamsin').ap, 0); assert.match(act(s, { type: 'move', to: P(0, 1) }).error!, /action points/);
  const t = turnOf(arena({ heroes: ['sevrin'], enemies: [['thrall', 4, 1]] }), 'sevrin'); U(t, 'sevrin').focus = 0; assert.match(act(t, A('freeze_ford', 3, 1)).error!, /focus/);
  let e = must(s, { type: 'end' }).state; while (activeUnit(e)!.charId !== 'tamsin') e = must(e, { type: 'end' }).state; assert.ok(act(e, A('hunters_mark', 4, 1)).ok, 'cooldown 1 is ready next turn');
});
test('targeting: range, minimum range, line of sight, concealment', () => {
  const s = turnOf(arena({ map: ['..........', '....#.....', '..........'], heroes: ['tamsin'], enemies: [['thrall', 2, 1], ['reaver', 6, 1], ['hound', 6, 2], ['witch', 9, 2]] }), 'tamsin');
  assert.equal(act(s, A('shot', 2, 1)).error, 'Too close'); assert.equal(act(s, A('shot', 6, 1)).error, 'No line of sight'); assert.equal(act(s, A('shot', 9, 2)).error, 'Out of range'); assert.ok(act(s, A('hunters_mark', 6, 2)).ok);
  U(s, 'hound').statuses.push({ id: 'concealed', dur: 2, n: 1 }); assert.equal(act(s, A('hunters_mark', 6, 2)).error, 'Target is concealed');
});
test('forecast is itemised, sums correctly and bounds the real result', () => {
  for (let seed = 0; seed < 120; seed++) {
    const s = turnOf(arena({ map: ['.h........', '..........', '..........'], heroes: ['tamsin'], at: [[1, 0]], enemies: [['thrall', 4, 0]], seed }), 'tamsin'), a = U(s, 'tamsin'), t = U(s, 'thrall'), f = forecast(s, a, t, 0, false, 'physical', false);
    assert.ok(f.lines.some(l => l.label === 'High ground' && l.n === 2)); const r = must(s, A('shot', 4, 0), false), d = r.events.find(e => e.e === 'damage') as any; assert.ok(d.n >= f.min && d.n <= f.max + 3, `${d.n} in ${f.min}-${f.max}`); assert.equal(d.crit, d.n > f.max || d.crit);
  }
});
test('positioning: rear, formation, cover, guard, armour and magic', () => {
  const s = arena({ map: ['....F.....', '..........', '..........'], at: [[3, 1]], enemies: [['thrall', 4, 1], ['reaver', 8, 1]] }), a = U(s, 'maera'), t = U(s, 'thrall'), sum = (el: any) => forecast(s, a, t, 0, false, el, true).min; t.face = 2; const front = sum('physical');
  t.face = 0; assert.equal(sum('physical'), front + 2 + 1, 'rear bonus, and Thick Hide no longer applies'); t.statuses.push({ id: 'guard', dur: 1, n: 1 }); assert.equal(sum('physical'), front + 1 - 2, 'guard negates rear'); t.statuses = [];
  assert.equal(sum('arcane') - sum('physical'), t.armor); U(s, 'reaver').x = 5; assert.equal(sum('physical'), front + 2, 'formation'); t.statuses.push({ id: 'exposed', dur: 1, n: 1 }); assert.equal(sum('physical'), front + 3);
});
test('Vanguard intercepts for a protected ally, in range only', () => {
  const s = turnOf(arena({ heroes: ['maera', 'oriel'], at: [[2, 1], [2, 2]], enemies: [['reaver', 3, 2]] }), 'maera'); let r = must(s, A('shield_oath', 2, 2)); const n = turnOf(r.state, 'reaver'); r = must(n, A('strike', 2, 2)); assert.equal(U(r.state, 'oriel').hp, U(s, 'oriel').hp); assert.ok(U(r.state, 'maera').hp < U(s, 'maera').hp);
  const far = structuredClone(n); U(far, 'maera').x = 8; assert.ok(U(must(far, A('strike', 2, 2)).state, 'oriel').hp < U(s, 'oriel').hp);
});
test('Riposte counters once; Overwatch interrupts movement once', () => {
  let s = turnOf(arena({ heroes: ['kesh'], at: [[2, 1]], enemies: [['thrall', 3, 1]] }), 'kesh'); s = turnOf(must(s, A('riposte', 2, 1)).state, 'thrall'); let r = must(s, A('strike', 2, 1)); assert.ok(U(r.state, 'thrall').hp < U(s, 'thrall').hp); assert.ok(!has(U(r.state, 'kesh'), 'riposte'));
  s = turnOf(arena({ heroes: ['tamsin'], at: [[0, 1]], enemies: [['hound', 7, 1]], skills: { tamsin: ['ranger.0.0'] } }), 'tamsin'); s = turnOf(must(s, A('overwatch', 0, 1)).state, 'hound'); r = must(s, { type: 'move', to: P(3, 1) }); assert.equal(r.events.filter(e => e.e === 'damage').length, 1); assert.ok(!has(U(r.state, 'tamsin'), 'overwatch'));
});
test('pushes: into water soaks, into a wall hurts, never onto another unit', () => {
  const s = turnOf(arena({ map: ['..........', '....~~....', '..........'], at: [[2, 1]], enemies: [['reaver', 3, 1]] }), 'maera'), r = must(s, A('shield_bash', 3, 1)).state; assert.deepEqual([U(r, 'reaver').x, has(U(r, 'reaver'), 'soaked')], [5, true]);
  const w = turnOf(arena({ map: ['..........', '....#.....', '..........'], at: [[2, 1]], enemies: [['reaver', 3, 1]] }), 'maera'), q = must(w, A('shield_bash', 3, 1)); assert.equal(U(q.state, 'reaver').x, 3); assert.ok(q.events.some(e => e.e === 'damage' && e.why === 'Slammed'));
});
// ---- terrain & combination engine
const river = ['....~~....', '....~~....', '....~~....', '....~~....'];
test('Frozen Crossing: frost makes ice, ice carries troops, ice expires and soaks', () => {
  let s = turnOf(arena({ map: river, heroes: ['sevrin', 'maera'], at: [[3, 1], [2, 1]], enemies: [['thrall', 9, 3]] }), 'sevrin'); const r = must(s, A('freeze_ford', 4, 1)); s = r.state; assert.ok(r.events.some(e => e.e === 'combo' && e.rule === 'frozen_crossing')); assert.equal(tileAt(s, P(4, 1)).t, 'ice'); assert.equal(s.combos.frozen_crossing, 1);
  const m = turnOf(s, 'maera'); assert.equal(destinations(m, U(m, 'maera')).get(1 * 10 + 5)?.cost, 3); s = must(m, { type: 'move', to: P(4, 1) }).state; assert.ok(!has(U(s, 'maera'), 'soaked'));
  for (let i = 0; i < 40 && s.round < 4; i++) s = must(s, { type: 'end' }).state; assert.equal(tileAt(s, P(4, 1)).t, 'shallow'); assert.ok(has(U(s, 'maera'), 'soaked'));
});
test('Thaw: fire melts ice under a unit', () => { let s = turnOf(arena({ map: river, heroes: ['sevrin'], at: [[3, 1]], enemies: [['reaver', 5, 1]], items: { fire_flask: 1 } }), 'sevrin'); s = must(s, A('freeze_ford', 4, 1)).state; U(s, 'reaver').statuses = []; const r = must(s, { type: 'item', itemId: 'fire_flask', target: P(5, 1) }); assert.equal(tileAt(r.state, P(5, 1)).t, 'shallow'); assert.ok(has(U(r.state, 'reaver'), 'soaked')); assert.equal(r.state.items.fire_flask, 0); assert.match(act(r.state, { type: 'item', itemId: 'fire_flask', target: P(5, 1) }).error!, /None left/); });
test('Deep Freeze then Shatter', () => { let s = turnOf(arena({ heroes: ['sevrin', 'maera'], at: [[3, 1], [5, 2]], enemies: [['thrall', 5, 1]] }), 'sevrin'); U(s, 'thrall').statuses.push({ id: 'soaked', dur: 2, n: 1 }); s = must(s, A('frostbolt', 5, 1)).state; assert.ok(has(U(s, 'thrall'), 'frozen') && !has(U(s, 'thrall'), 'soaked')); s = turnOf(s, 'maera'); assert.ok(forecast(s, U(s, 'maera'), U(s, 'thrall'), 0, false, 'physical', true).lines.some(l => l.label === 'Shatter' && l.n === 4)); s = must(s, A('strike', 5, 1)).state; assert.ok(!has(U(s, 'thrall'), 'frozen')); });
test('Conduction hits each unit in connected water once and is bounded', () => { const s = turnOf(hold(arena({ map: river, heroes: ['oriel'], at: [[3, 0]], enemies: [['reaver', 4, 1], ['hound', 5, 3], ['bowman', 8, 1]] }), 'arc_lightning'), 'oriel'), r = must(s, { type: 'card', cardUid: 'H', target: P(4, 1) }); const h = r.events.filter(e => e.e === 'damage' && e.why === 'Conduction') as any[]; assert.equal(new Set(h.map(e => e.id)).size, h.length); assert.equal(h.length, 2); assert.equal(U(r.state, 'bowman').hp, U(s, 'bowman').hp); });
test('Wildfire burns cover; frost smothers it', () => { let s = turnOf(hold(arena({ map: ['..........', '....fff...', '..........'], heroes: ['sevrin'], at: [[1, 1]], enemies: [['stalker', 5, 1]] }), 'ember_rain'), 'sevrin'); s = must(s, { type: 'card', cardUid: 'H', target: P(5, 1) }).state; assert.ok(tileAt(s, P(5, 1)).fire); assert.ok(!has(U(s, 'stalker'), 'concealed')); s = must(s, A('freeze_ford', 5, 1)).state; assert.ok(!tileAt(s, P(5, 1)).fire && tileAt(s, P(5, 1)).mist); });
test('Crystal Resonance returns focus once per cast', () => { const s = turnOf(arena({ map: Array(4).fill('cccccccccc'), heroes: ['oriel'], at: [[1, 1]], enemies: [['thrall', 4, 1]] }), 'oriel'); U(s, 'oriel').focus = 3; assert.equal(U(must(s, A('spark', 4, 1)).state, 'oriel').focus, 4); });
test('every interaction rule can fire', () => {
  const g: Record<string, string> = { water: '~', marsh: 'm', ice: 'i', flammable: 'f', crystal: 'c', snow: '.', burning: '.' }, card: Record<string, string> = { frost: 'winters_grasp', fire: 'ember_rain', storm: 'arc_lightning', arcane: 'prism_ray', wind: 'gale' };
  for (const r of RULES) { const unit = r.trigger === 'unit', ch = unit ? '.' : g[r.requiredTags[0]]; const s = turnOf(hold(arena({ map: Array(4).fill('..' + ch.repeat(8)), heroes: ['maera'], at: [[1, 1]], enemies: [['golem' in {} ? 'x' : 'sentinel', r.element === 'physical' ? 2 : 4, 1]] }), card[r.element] ?? 'gale'), 'maera'); if (r.requiredTags[0] === 'burning') s.tiles = s.tiles.map(t => ({ ...t, fire: 2 })); if (unit) U(s, 'sentinel').statuses.push({ id: r.requiredTags[0] as never, dur: 2, n: 1 });
    let res; if (r.element === 'physical') res = must(s, A('strike', 2, 1)); else if (r.id === 'deep_freeze') { const q = turnOf(arena({ heroes: ['sevrin'], enemies: [['thrall', 4, 1]] }), 'sevrin'); U(q, 'thrall').statuses.push({ id: 'soaked', dur: 2, n: 1 }); res = must(q, A('frostbolt', 4, 1)); } else res = must(s, { type: 'card', cardUid: 'H', target: P(4, 1) }); assert.ok(res.events.some(e => e.e === 'combo' && e.rule === r.id), r.id); checkInvariants(res.state); }
});
// ---- cards, status, lifecycle
test('cards: command, discard, exhaust, hand limit, reshuffle', () => {
  let s = turnOf(hold(arena(), 'insight'), 'maera'); s.command = 0; assert.match(act(s, { type: 'card', cardUid: 'H', target: P(1, 1) }).error!, /Command/); s.command = 1; s.deck.discard = [{ uid: 'a', id: 'gale' }, { uid: 'b', id: 'gale' }]; const r = must(s, { type: 'card', cardUid: 'H', target: P(1, 1) }).state; assert.equal(r.command, 0); assert.deepEqual(r.deck.hand.map(c => c.uid).sort(), ['a', 'b']); assert.deepEqual(r.deck.discard.map(c => c.uid), ['H']);
  s = turnOf(hold(arena(), 'wolf_spirit'), 'maera'); const w = must(s, { type: 'card', cardUid: 'H', target: P(2, 1) }).state; assert.equal(w.deck.gone.length, 1); assert.ok(w.units.some(u => u.def === 'wolf'));
  let e = arena(); for (let i = 0; i < 60 && e.phase !== 'COMPLETE'; i++) { e = must(e, { type: 'end' }).state; assert.ok(e.deck.hand.length <= 6); }
});
test('every card can be played and does something', () => {
  for (const c of Object.values(CARDS)) { const s0 = arena({ map: ['f.........', '...~~.....', '..........', '..........'], heroes: ['maera', 'oriel'], at: [[1, 1], [1, 2]], enemies: [['thrall', 3, 2], ['reaver', 4, 2]], objective: { type: 'hold', tiles: [P(1, 1)], rounds: 2 } }); U(s0, 'maera').hp = 5; U(s0, 'maera').statuses.push({ id: 'marked', dur: 2, n: 1 }); const s = turnOf(hold(s0, c.id), 'maera'); s.command = c.id === 'blood_price' ? 1 : 6; s.deck.draw = [{ uid: 'q', id: 'gale' }, { uid: 'r', id: 'gale' }]; if (c.id === 'regents_tempo') { s.order = [U(s, 'maera').id, U(s, 'thrall').id, U(s, 'oriel').id]; s.turnIdx = 0; }
    const t = c.target === 'enemy' ? P(3, 2) : c.target === 'free' ? P(2, 1) : c.target === 'ally' ? (c.id === 'regents_tempo' || c.id === 'crystal_resonance_card' ? P(1, 2) : P(1, 1)) : c.target === 'tile' ? (c.who === 'allies' ? P(1, 1) : P(3, 2)) : P(1, 1); const r = act(s, { type: 'card', cardUid: 'H', target: t, ...(c.id === 'second_formation' ? { target2: P(0, 1) } : {}) }); assert.ok(r.ok, `${c.id}: ${r.error}`); assert.ok(r.events.length > 1 || r.state.command > s.command, c.id); checkInvariants(r.state, s); }
});
test('every class ability works from its class', () => {
  for (const c of Object.values(CLASSES)) for (const id of [...c.abilities, ...c.nodes.flatMap(n => n.ability ?? [])]) { const hero = { vanguard: 'maera', frostwarden: 'sevrin', ranger: 'tamsin', arcanist: 'oriel', duelist: 'kesh', tactician: 'dain' }[c.id], d = ABILITIES[id], other = hero === 'maera' ? 'tamsin' : 'maera', dd = d.range[0] >= 2 ? 2 : 1; const s = turnOf(arena({ heroes: [hero, other], at: [[1, 1], [1, 2]], enemies: [['thrall', 1 + dd, 1]], skills: { [hero]: c.nodes.filter(n => n.ability).map(n => n.id) } }), hero); if (id === 'coordinated_assault') { U(s, other).x = 2; U(s, other).y = 2; }
    const t = d.target === 'enemy' ? P(1 + dd, 1) : d.target === 'ally' ? P(U(s, other).x, U(s, other).y) : d.target === 'self' ? P(1, 1) : d.target === 'free' ? P(1, 1 + 2) : P(1 + d.range[0], 1); const r = act(s, { type: 'ability', abilityId: id, target: t }); assert.ok(r.ok, `${id}: ${r.error}`); checkInvariants(r.state, s); }
});
test('statuses expire on schedule', () => { let s = turnOf(arena({ enemies: [['thrall', 8, 4]] }), 'maera'); U(s, 'maera').statuses.push({ id: 'inspired', dur: 2, n: 1 }, { id: 'guard', dur: 1, n: 1, src: U(s, 'maera').id }); s.turnIdx = s.order.indexOf(U(s, 'maera').id); const spin = (x: BattleState) => { x = must(x, { type: 'end' }).state; while (activeUnit(x)!.charId !== 'maera') x = must(x, { type: 'end' }).state; return x; }; s = spin(s); assert.ok(!has(U(s, 'maera'), 'guard')); assert.equal(getStatus(U(s, 'maera'), 'inspired')!.dur, 1); s = spin(s); assert.ok(!has(U(s, 'maera'), 'inspired')); });
test('illegal phase transitions throw', () => { const s = arena(); assert.throws(() => setPhase(s, 'ROUND_END')); assert.throws(() => setPhase(s, 'COMPLETE')); });
test('each unit acts exactly once per round', () => { let s = arena({ heroes: ['maera', 'tamsin'], enemies: [['thrall', 8, 4], ['hound', 8, 1]] }); const seen: string[] = []; while (s.round === 1) { seen.push(activeUnit(s)!.id); s = must(s, { type: 'end' }).state; } assert.equal(new Set(seen).size, seen.length); assert.equal(seen.length, 4); });
// ---- victory
test('victory precedence: a simultaneous win and protect-loss is a loss; a win with the limit reached is a win', () => {
  const mk = () => { const s = turnOf(hold(arena({ heroes: ['oriel'], at: [[1, 1]], enemies: [['reaver', 5, 1]], allies: [['granary', 5, 2, 'g']], protect: ['g'] }), 'ember_rain'), 'oriel'); U(s, 'reaver').hp = 1; return s; };
  const s = mk(); assert.equal(must(s, { type: 'card', cardUid: 'H', target: P(5, 1) }).state.outcome, 'victory'); const l = mk(); l.tiles = l.tiles.map((t, i) => i === 15 || i === 25 ? { ...t, t: 'marsh' } : t); U(l, 'granary').hp = 1; const r = must(l, { type: 'card', cardUid: 'H', target: P(5, 1) }); assert.equal(r.state.outcome, 'defeat'); assert.equal(r.events.filter(e => e.e === 'end').length, 1); assert.match(act(r.state, { type: 'end' }).error ?? '', /over/);
  const t = turnOf(arena({ heroes: ['oriel'], at: [[1, 1]], enemies: [['reaver', 3, 1]] }), 'oriel'); t.roundLimit = t.round; U(t, 'reaver').hp = 1; assert.equal(must(t, A('spark', 3, 1)).state.outcome, 'victory');
});
test('if the last hero and last enemy fall together it is a defeat', () => { const s = turnOf(hold(arena({ map: Array(4).fill('mmmmmmmmmm'), heroes: ['oriel'], at: [[3, 1]], enemies: [['reaver', 4, 1]] }), 'ember_rain'), 'oriel'); U(s, 'reaver').hp = 1; U(s, 'oriel').hp = 1; assert.equal(must(s, { type: 'card', cardUid: 'H', target: P(4, 1) }).state.outcome, 'defeat'); });
test('objectives: hold, survive, escape, slay, destroy', () => {
  const run = (s: BattleState, n = 80) => { for (let i = 0; i < n && s.phase !== 'COMPLETE'; i++) s = must(s, { type: 'end' }).state; return s; };
  assert.equal(run(arena({ objective: { type: 'hold', tiles: [P(1, 1)], rounds: 2 } })).outcomeReason, 'The ground is held.'); assert.equal(run(arena({ objective: { type: 'survive', rounds: 3 } })).round, 4); assert.equal(run(arena({ objective: { type: 'escape', tiles: [P(1, 1)], count: 1 } })).outcome, 'victory');
  const c = arena({ objective: { type: 'hold', tiles: [P(1, 1), P(8, 4)], rounds: 2 } }); assert.equal(run(c, 20).holdProgress, 0, 'contested'); const k = turnOf(arena({ enemies: [['reaver', 2, 1, 'x'], ['hound', 9, 5]], objective: { type: 'slay', tag: 'x' } }), 'maera'); U(k, 'reaver').hp = 1; assert.equal(must(k, A('strike', 2, 1)).state.outcome, 'victory');
});
test('reinforcements arrive on time, never overlap, and wait if blocked', () => {
  let s = arena({ rein: [{ round: 2, units: ['hound', 'hound', 'reaver'], at: [P(8, 4)] }] }); while (s.round < 2) s = must(s, { type: 'end' }).state; checkInvariants(s); assert.equal(s.units.filter(u => u.side === 'enemy').length, 4);
  const b = arena({ map: ['..........', '##########', '.#########'], at: [[1, 0]], enemies: [['thrall', 0, 2]], rein: [{ round: 2, units: ['hound'], at: [P(0, 2)] }] }); let q = b; while (q.round < 3) q = must(q, { type: 'end' }).state; assert.equal(q.reinforcements.length, 1);
});
test('regression: a summon triggered mid-walk cannot end up sharing the walker’s tile', () => {
  const s0 = arena({ map: Array(5).fill('..........'), at: [[0, 0]], enemies: [['cmd_regent', 5, 2]] }); const s = turnOf(s0, 'cmd_regent'); const r = U(s, 'cmd_regent'); r.hp = Math.floor(r.maxHp / 2) + 1; for (const t of [P(4, 2)]) s.tiles = s.tiles.map((x, i) => i === t.y * 10 + t.x ? { ...x, fire: 2 } : x);
  for (const to of [P(3, 2), P(2, 2), P(4, 2)]) { const q = act(s, { type: 'move', to }); if (q.ok) checkInvariants(q.state, s); }
});
// ---- AI
test('AI proposes only legal actions, within its budget, for every difficulty and biome', () => {
  const objs: ObjType[] = ['rout', 'hold', 'survive', 'escape', 'destroy', 'slay'], party = ['maera', 'sevrin', 'oriel', 'dain'];
  for (let i = 0; i < 6; i++) { const s = beginBattle(createBattle(generate({ seed: i + 50, biome: Object.keys(BIOMES)[i % 5], objective: objs[i], budget: 10, tier: 1 }), party.map(p => makeCharacter(p, 2)), { seed: i, difficulty: (['story', 'standard', 'hard'] as const)[i % 3], deck: deck() })).state; autoBattle(s, 'story', undefined, true); for (const a of legalActions(s, { cards: true })) assert.ok(resolve(s, a, { expected: true }).ok); assert.ok(plan(s).nodes <= MAX_NODES); }
});
test('AI takes a winning blow, explains itself, and difficulty never touches stats', () => {
  const s = turnOf(arena({ at: [[3, 1]], enemies: [['reaver', 5, 1]] }), 'reaver'); U(s, 'maera').hp = 2; const p = plan(s); assert.ok(p.line.some(a => a.type === 'ability')); assert.equal(Object.keys(p.parts).length, 8); assert.ok(p.alternatives.length);
  const hp = (['story', 'hard'] as const).map(d => { const x = arena({ raw: true }); x.difficulty = d; return x.units.map(u => [u.maxHp, u.power]); }); assert.deepEqual(hp[0], hp[1]); assert.ok(SKILL.story.depth < SKILL.hard.depth);
});
test('predicted intent does not change the state', () => { const s = arena({ enemies: [['reaver', 3, 1]] }), b = JSON.stringify(s); assert.ok(predictIntent(s, U(s, 'reaver').id)); assert.equal(JSON.stringify(s), b); });
// ---- reproducibility & properties
test('identical seed and actions reproduce the battle exactly', () => {
  const mk = () => beginBattle(createBattle(generate({ seed: 9, biome: 'crossing', objective: 'rout', budget: 10, tier: 1 }), ['maera', 'sevrin', 'tamsin', 'oriel'].map(p => makeCharacter(p, 2)), { seed: 9, difficulty: 'standard', deck: deck() })).state;
  let a = mk(); const log: any[] = []; while (a.phase !== 'COMPLETE') { const p = plan(a, activeUnit(a)!.ctrl === 'human' ? { cards: true } : {}); log.push(p.action); a = resolve(a, p.action).state; } let b = mk(); for (const x of log) b = resolve(JSON.parse(JSON.stringify(b)), x).state; assert.deepEqual(JSON.parse(JSON.stringify(b)), JSON.parse(JSON.stringify(a)));
});
test('property: random legal play preserves every invariant', () => {
  const objs: ObjType[] = ['rout', 'hold', 'survive', 'escape', 'destroy', 'slay'], heroes = ['maera', 'sevrin', 'tamsin', 'oriel', 'kesh', 'dain']; let steps = 0;
  for (let g = 0; g < 60; g++) {
    const h = { rng: g * 104729 }; const party = [0, 1, 2, 3].map(i => { const c = makeCharacter(heroes[(g + i) % 6], 8); c.skills = CLASSES[c.classId].nodes.map(n => n.id); c.equipment = [{ weapon: 'eq_ember_hammer', relic: 'eq_crownshard' }, { weapon: 'eq_hoarfrost', relic: 'eq_cloak' }, { weapon: 'eq_stormrod', relic: 'eq_featherstep' }, { weapon: 'eq_horn', relic: 'eq_locket' }][i]; return c; });
    const pool = Object.keys(CARDS); let s = beginBattle(createBattle(generate({ seed: g, biome: Object.keys(BIOMES)[g % 5], objective: objs[g % 6], budget: 14, tier: g % 5 }), party, { seed: g, difficulty: 'standard', deck: deck(Array.from({ length: 15 }, () => pool[nextInt(h, 36)])), items: { draught: 2, fire_flask: 3, frost_salt: 2, smoke_pot: 1 }, bondPairs: [[party[0].id, party[1].id]] })).state; s.condition = ['river', 'highwind', 'tinder', 'dusk', 'resonance', 'longnight'][g % 6]; checkInvariants(s);
    for (let i = 0; i < 250 && s.phase !== 'COMPLETE'; i++) { let acts = legalActions(s, { cards: true }); const spicy = acts.filter(a => a.type !== 'move' && a.type !== 'end'); if (spicy.length && nextInt(h, 3)) acts = spicy; const a = acts[nextInt(h, acts.length)], before = i % 25 === 0 ? JSON.stringify(s) : '', r = resolve(s, a); assert.ok(r.ok, r.error); if (before) assert.equal(JSON.stringify(s), before, 'input state mutated'); checkInvariants(r.state, s); s = r.state; steps++; }
  }
  assert.ok(steps > 3000, String(steps));
});
test('imbue and equipment change basic attack element; height extends perch range', () => { const s = turnOf(arena({ map: ['.h........', '..........'], heroes: ['tamsin'], at: [[1, 0]], enemies: [['thrall', 8, 0]], skills: { tamsin: ['ranger.0.0', 'ranger.0.1'] } }), 'tamsin'), u = U(s, 'tamsin'); assert.equal(rangeOf(s, u, ABILITIES.shot)[1], 7); u.statuses.push({ id: 'imbued', dur: 2, n: 1, el: 'fire' }); assert.equal(withImbue(u, ABILITIES.shot).element, 'fire'); });
