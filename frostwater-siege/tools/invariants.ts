import type { BattleState } from '../src/core/types.ts';
import { TERRAIN } from '../src/content/terrain.ts';
import { HAND_MAX, MAX_SUMMONS, summonCount, AP_MAX } from '../src/combat/engine.ts';
/** Throws if any global rule of the simulation is broken. Called after every transition in tests and simulations. */
export function checkInvariants(s: BattleState, prev?: BattleState) {
  const bad = (m: string) => { throw new Error(`Invariant: ${m} (battle ${s.id}, seed ${s.seed}, v${s.stateVersion})`); };
  const seen = new Set<string>();
  for (const u of s.units) {
    if (!Number.isFinite(u.hp) || u.hp < 0 || u.hp > u.maxHp) bad(`${u.name} hp ${u.hp}/${u.maxHp}`);
    if (u.alive !== u.hp > 0 && !(u.life !== undefined && u.life <= 0)) bad(`${u.name} alive=${u.alive} hp=${u.hp}`);
    if (u.ap < 0 || u.ap > AP_MAX + 2) bad(`${u.name} ap ${u.ap}`);
    if (u.focus < 0 || u.focus > Math.max(u.focusMax, 0)) bad(`${u.name} focus ${u.focus}/${u.focusMax}`);
    for (const st of u.statuses) if (st.dur < 1 || st.n < 0) bad(`${u.name} status ${st.id} dur ${st.dur} n ${st.n}`);
    if (!u.alive || u.escaped) continue;
    const k = u.x + ',' + u.y; if (seen.has(k)) bad('two units on ' + k); seen.add(k);
    const t = s.tiles[u.y * s.w + u.x]; if (!t || !TERRAIN[t.t].traversable) bad(`${u.name} on illegal tile ${k}`);
  }
  if (s.command < 0 || s.command > s.commandMax) bad('command ' + s.command);
  if (s.deck.hand.length > HAND_MAX) bad('hand size');
  const uids = [...s.deck.draw, ...s.deck.hand, ...s.deck.discard, ...s.deck.gone].map(c => c.uid); if (new Set(uids).size !== uids.length) bad('duplicated card');
  for (const side of ['player', 'enemy'] as const) if (summonCount(s, side) > MAX_SUMMONS) bad('too many summons');
  for (const n of Object.values(s.items)) if (n < 0) bad('negative item');
  if (new Set(s.order).size !== s.order.length) bad('duplicate turn');
  if (s.phase === 'AWAIT_ACTION') { const a = s.units.find(u => u.id === s.order[s.turnIdx]); if (!a || !a.alive || a.escaped) bad('inactive unit has the turn'); }
  else if (s.phase !== 'COMPLETE') bad('rested in phase ' + s.phase);
  if ((s.phase === 'COMPLETE') !== !!s.outcome) bad('outcome without completion');
  if (prev) { if (s.stateVersion !== prev.stateVersion + 1) bad('version skipped'); const n = (x: BattleState) => x.deck.draw.length + x.deck.hand.length + x.deck.discard.length + x.deck.gone.length; if (n(s) !== n(prev)) bad('card count changed'); }
}
