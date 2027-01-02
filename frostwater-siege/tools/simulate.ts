// Balance harness: node tools/simulate.ts [campaigns=24] [difficulty=standard] [player=standard] [firstSeed=1]
import { fork } from 'node:child_process'; import { availableParallelism } from 'node:os'; import { fileURLToPath } from 'node:url'; import { writeFileSync } from 'node:fs';
import { autoCampaign, type Perf } from './autoplay.ts'; import { ENCOUNTERS } from '../src/content/encounters.ts'; import type { Difficulty } from '../src/core/types.ts';
const [n = '24', diff = 'standard', player = 'standard', first = '1'] = process.argv.slice(2);
type Row = { node: string; first: number; firstWon: number; tries: number; wins: number; rounds: number; actions: number };
type Out = { rows: Record<string, Row>; cls: Record<string, { dmg: number; heal: number; taken: number; kills: number; battles: number; won: number; downs: number }>; cards: Record<string, number>; uses: Record<string, number>; combos: Record<string, number>; ms: number[]; nodes: number[]; finished: number; stuck: string[]; endings: Record<string, number>; levels: number[]; foeDmg: number };
if (process.send) {
  process.on('message', (seeds: number[]) => {
    const o: Out = { rows: {}, cls: {}, cards: {}, uses: {}, combos: {}, ms: [], nodes: [], finished: 0, stuck: [], endings: {}, levels: [], foeDmg: 0 }, perf: Perf = { ms: [], nodes: [] };
    for (const seed of seeds) try {
      const c = autoCampaign(seed, diff as Difficulty, player as Difficulty, b => {
        const r = (o.rows[b.node] ??= { node: b.node, first: 0, firstWon: 0, tries: 0, wins: 0, rounds: 0, actions: 0 }); r.tries++; r.wins += +b.won; r.rounds += b.rounds; r.actions += b.actions; if (b.attempt === 1) { r.first++; r.firstWon += +b.won; }
        for (const u of b.state.units) { const st = b.state.stats[u.id]; if (u.charId) { const k = (o.cls[u.def] ??= { dmg: 0, heal: 0, taken: 0, kills: 0, battles: 0, won: 0, downs: 0 }); k.battles++; k.won += +b.won; k.downs += +b.state.downed.includes(u.charId); if (st) { k.dmg += st.dmg; k.heal += st.heal; k.taken += st.taken; k.kills += st.kills; for (const [a, m] of Object.entries(st.uses)) o.uses[a] = (o.uses[a] ?? 0) + m; } } else if (u.side === 'enemy' && st) o.foeDmg += st.dmg; }
        for (const [k, v] of Object.entries(b.state.cardUses)) o.cards[k] = (o.cards[k] ?? 0) + v; for (const [k, v] of Object.entries(b.state.combos)) o.combos[k] = (o.combos[k] ?? 0) + v;
      }, { check: true, perf });
      o.finished++; o.endings[c.ending!] = (o.endings[c.ending!] ?? 0) + 1; o.levels.push(Math.max(...c.characters.map(x => x.level)));
    } catch (e) { o.stuck.push(`seed ${seed}: ${(e as Error).message}`); }
    o.ms = perf.ms; o.nodes = perf.nodes; process.send!(o, () => process.exit(0));
  });
} else {
  const W = Math.min(availableParallelism(), +n), seeds = Array.from({ length: +n }, (_, i) => +first + i), t0 = Date.now();
  const outs = await Promise.all(Array.from({ length: W }, (_, w) => new Promise<Out>((res, rej) => { const p = fork(fileURLToPath(import.meta.url), process.argv.slice(2), { stdio: 'inherit', serialization: 'advanced' }); p.on('message', m => res(m as Out)); p.on('error', rej); p.send(seeds.filter((_, i) => i % W === w)); })));
  const add = (a: Record<string, number>, b: Record<string, number>) => { for (const k in b) a[k] = (a[k] ?? 0) + b[k]; };
  const T = outs[0]; for (const o of outs.slice(1)) {
    for (const k in o.rows) { if (!T.rows[k]) T.rows[k] = o.rows[k]; else for (const f of ['first', 'firstWon', 'tries', 'wins', 'rounds', 'actions'] as const) T.rows[k][f] += o.rows[k][f]; }
    for (const k in o.cls) { if (!T.cls[k]) T.cls[k] = o.cls[k]; else add(T.cls[k] as never, o.cls[k] as never); }
    add(T.cards, o.cards); add(T.uses, o.uses); add(T.combos, o.combos); add(T.endings, o.endings); T.ms.push(...o.ms); T.nodes.push(...o.nodes); T.finished += o.finished; T.stuck.push(...o.stuck); T.levels.push(...o.levels); T.foeDmg += o.foeDmg;
  }
  const L: string[] = [], out = (s = '') => L.push(s); T.ms.sort((a, b) => a - b); const q = (p: number) => T.ms[Math.floor(T.ms.length * p)]?.toFixed(1);
  out(`# Balance report: ${n} campaigns, enemy=${diff}, player policy=${player}, seeds ${first}-${+first + +n - 1}`); out(); out(`Finished ${T.finished}/${n}. Endings: ${JSON.stringify(T.endings)}. Top hero level: ${Math.min(...T.levels)}-${Math.max(...T.levels)}. ${((Date.now() - t0) / 1000).toFixed(0)}s wall.`); T.stuck.forEach(s => out('- ' + s));
  out(); out('| Encounter | Kind | n | First-try win % | All tries % | Rounds | Actions |'); out('|---|---|---|---|---|---|---|');
  for (const id of Object.keys(ENCOUNTERS)) { const r = T.rows[id]; if (r) out(`| ${ENCOUNTERS[id].name} | ${ENCOUNTERS[id].kind ?? ''} | ${r.first} | ${Math.round(100 * r.firstWon / r.first)} | ${Math.round(100 * r.wins / r.tries)} | ${(r.rounds / r.tries).toFixed(1)} | ${(r.actions / r.tries).toFixed(0)} |`); }
  out(); out('| Class | Battles | Win % | Dmg/battle | Heal | Taken | Kills | Falls % |'); out('|---|---|---|---|---|---|---|---|');
  for (const [k, v] of Object.entries(T.cls)) out(`| ${k} | ${v.battles} | ${Math.round(100 * v.won / v.battles)} | ${(v.dmg / v.battles).toFixed(1)} | ${(v.heal / v.battles).toFixed(1)} | ${(v.taken / v.battles).toFixed(1)} | ${(v.kills / v.battles).toFixed(2)} | ${Math.round(100 * v.downs / v.battles)} |`);
  const top = (r: Record<string, number>) => Object.entries(r).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ');
  out(); out('Abilities and cards used by heroes: ' + top(T.uses)); out(); out('Combinations: ' + top(T.combos)); out(); out(`AI decision time (ms): p50 ${q(.5)}, p95 ${q(.95)}, p99 ${q(.99)}, max ${q(.99999)} over ${T.ms.length} decisions; mean nodes ${(T.nodes.reduce((a, b) => a + b, 0) / T.nodes.length).toFixed(0)}.`);
  console.log(L.join('\n')); if (process.env.OUT) writeFileSync(process.env.OUT, L.join('\n') + '\n');
}
