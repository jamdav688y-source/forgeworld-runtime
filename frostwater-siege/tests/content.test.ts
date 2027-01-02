import test from 'node:test'; import assert from 'node:assert/strict';
import { ENCOUNTERS } from '../src/content/encounters.ts'; import { validateEncounter, generate, BIOMES, type ObjType } from '../src/campaign/generate.ts';
import { ABILITIES } from '../src/content/abilities.ts'; import { CARDS, STARTER_DECKS, validateDeck, resolveCard } from '../src/content/cards.ts'; import { PASSIVES, EQUIPMENT } from '../src/content/passives.ts';
import { CLASSES, UNITS, HEROES } from '../src/content/units.ts'; import { EVENTS, REGIONS, NODE_NEXT, BUILDINGS, DIALOGUE } from '../src/content/world.ts';
for (const e of Object.values(ENCOUNTERS)) test(`encounter ${e.id} is legal and reachable`, () => { assert.deepEqual(validateEncounter(e).filter(x => x !== 'Only one route'), []); assert.ok(e.start.length >= 5); });
test('content references resolve', () => {
  for (const c of Object.values(CLASSES)) { c.abilities.forEach(a => assert.ok(ABILITIES[a], a)); assert.equal(c.nodes.length, 8); c.nodes.forEach(n => assert.ok(n.ability ? ABILITIES[n.ability] : PASSIVES[n.passive!], n.id)); }
  for (const u of Object.values(UNITS)) { u.abilities.forEach(a => assert.ok(ABILITIES[a], a)); u.passives.forEach(p => assert.ok(PASSIVES[p], p)); }
  for (const e of Object.values(EQUIPMENT)) assert.ok(PASSIVES[e.passive]);
  for (const r of Object.values(REGIONS)) for (const n of r.nodes) { assert.ok(ENCOUNTERS[n] || EVENTS[n], n); assert.ok(NODE_NEXT[n]); }
  for (const k of Object.keys(DIALOGUE)) assert.ok(ENCOUNTERS[k]);
});
test('content volume meets the production targets', () => {
  const classAbilities = new Set(Object.values(CLASSES).flatMap(c => [...c.abilities, ...c.nodes.flatMap(n => n.ability ?? [])]));
  assert.ok(Object.keys(CLASSES).length === 6 && Object.keys(HEROES).length === 6); assert.ok(classAbilities.size >= 24, String(classAbilities.size));
  assert.equal(Object.keys(CARDS).length, 36); assert.equal(Object.keys(EQUIPMENT).length, 12); assert.ok(Object.keys(ENCOUNTERS).length >= 18); assert.equal(Object.keys(EVENTS).length, 12); assert.ok(Object.keys(BUILDINGS).length >= 6);
  assert.equal(Object.keys(UNITS).filter(u => u.startsWith('cmd_')).length, 6);
});
test('starter decks are legal; illegal decks are refused', () => {
  for (const d of Object.values(STARTER_DECKS)) assert.deepEqual(validateDeck(d.cards), []);
  const d = STARTER_DECKS.river_guard.cards; assert.ok(validateDeck(d.slice(1)).length); assert.ok(validateDeck([...d.slice(0, 12), 'gale', 'gale', 'gale']).some(x => x.includes('Too many'))); assert.ok(validateDeck([...d.slice(1), 'nope']).length);
});
test('every card upgrade changes the card', () => { for (const c of Object.values(CARDS)) for (const u of c.upgrades) { const r = resolveCard(c.id, u); assert.ok(r.cost !== c.cost || JSON.stringify(r.effects) !== JSON.stringify(c.effects) || r.tags.length !== c.tags.length, `${c.id} ${u}`); } });
test('300 generated encounters are valid and reproducible', () => {
  const objs: ObjType[] = ['rout', 'hold', 'survive', 'escape', 'destroy', 'slay']; const shapes = new Set<string>();
  for (let i = 0; i < 300; i++) { const o = { seed: i * 7919, biome: Object.keys(BIOMES)[i % 5], objective: objs[i % 6], budget: 8 + (i % 7) * 2, tier: i % 5 }; const e = generate(o); assert.deepEqual(validateEncounter(e), []); assert.deepEqual(generate(o), e); shapes.add(e.map.join('')); }
  assert.ok(shapes.size > 295);
});
