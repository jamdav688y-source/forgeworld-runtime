package com.forgeworld.siege.engine

import org.junit.Assert.*
import org.junit.Test
import kotlin.random.Random

/** Whole matches: termination, invariants, fairness, replay and pacing. */
class BattleTest {
    private data class Played(val end: MatchState, val record: MatchRecord, val slowestMs: Long)

    private fun play(one: Deck, two: Deck, seed: Long, brains: (Seat) -> Strategist): Played {
        val record = MatchRecord("frostwater_siege", Difficulty.SIEGE, one, two, seed)
        var s = record.begin()
        val b = Seat.entries.associateWith(brains)
        val log = ArrayList<Action>()
        var slowest = 0L
        while (s.phase != Phase.FINISHED) {
            assertTrue("Match did not end", log.size < 600)
            val t = System.nanoTime()
            val a = b.getValue(s.decider!!).choose(s.seenBy(s.decider!!))
            slowest = maxOf(slowest, (System.nanoTime() - t) / 1_000_000)
            assertNull("AI chose an illegal move: $a", Rules.whyNot(s, a))
            s = Rules.apply(s, a).state
            log += a
            check(s)
        }
        return Played(s, record.copy(actions = log), slowest)
    }

    private fun check(s: MatchState) {
        val ids = Seat.entries.flatMap { seat -> s[seat].run { deck + hand + ashes + relics }.map { it.id } } +
            s.units.filterNot { it.card.token }.map { it.id } + s.pending.map { it.ref.id }
        assertEquals("No card is in two places", ids.size, ids.toSet().size)
        // A Keep can fall while cards are still pending; those cards leave with the match.
        if (s.phase != Phase.FINISHED) assertEquals("No card goes missing", 60, ids.size)
        assertEquals("One unit per space", s.units.size, s.units.map { it.owner to it.slot }.toSet().size)
        if (s.phase != Phase.FINISHED) assertTrue("No dead units left standing", s.units.all { it.vigor > 0 })
        Seat.entries.forEach { assertTrue(s[it].embers >= 0 && s[it].keep in 0..20 && s[it].hand.size <= Rules.HAND_LIMIT) }
    }

    @Test fun `AI matches finish, obey every invariant and replay exactly`() {
        val lopsided = ArrayList<String>()
        for ((one, two) in listOf(
            StarterDecks.wallwardens to StarterDecks.rimeboundHost,
            StarterDecks.drownedMuster to StarterDecks.rimeboundHost,
            StarterDecks.rimeboundHost to StarterDecks.rimeboundHost,
        )) {
            val games = (1L..80L).toList().parallelStream().map { seed -> play(one, two, seed) { BeamStrategist(seed = seed) } }.toList()
            games.forEach { g ->
                val loaded = requireNotNull(MatchRecord.decode(g.record.encode()))
                assertEquals(g.record, loaded)
                assertEquals(g.end, loaded.replay())
            }
            val wins = games.count { it.end.winner == Seat.ONE }
            val rounds = games.map { it.end.round }.sorted()
            println("${one.name} vs ${two.name}: $wins/80 wins, rounds ${rounds.first()}..${rounds.last()} median ${rounds[40]}, " +
                "endings ${games.groupingBy { it.end.ending }.eachCount()}, slowest decision ${games.maxOf { it.slowestMs }} ms")
            if (wins !in 28..54) lopsided += "${one.name} vs ${two.name}: $wins/80"
            assertTrue("Matches should reach the second act", rounds[40] >= 4)
        }
        assertEquals("Matchups should be contestable", emptyList<String>(), lopsided)
    }

    @Test fun `the planning AI beats the instinctive one`() {
        val wins = (1L..40L).toList().parallelStream().filter { seed ->
            val smart = if (seed % 2 == 0L) Seat.ONE else Seat.TWO
            play(StarterDecks.rimeboundHost, StarterDecks.rimeboundHost, seed) {
                BeamStrategist(if (it == smart) Difficulty.SIEGE else Difficulty.SKIRMISH, seed)
            }.end.winner == smart
        }.count()
        println("Siege beats Skirmish $wins/40")
        assertTrue(wins >= 28)
    }

    @Test fun `random legal play never breaks the engine`() {
        repeat(300) { n ->
            val rng = Random(n)
            var s = Rules.newMatch(Encounters.frostwaterSiege, StarterDecks.all.random(rng), StarterDecks.all.random(rng), n.toLong())
            var steps = 0
            while (s.phase != Phase.FINISHED) {
                assertTrue(steps++ < 3000)
                s = Rules.apply(s, legal(s).random(rng)).state
                check(s)
            }
        }
    }

    private fun legal(s: MatchState): List<Action> {
        val me = s.decider!!
        val hand = s[me].hand
        val list = buildList {
            add(Action.Mulligan(hand.take(2).map { it.id }.toSet()))
            hand.forEach { add(Action.Stoke(it.id)); addAll(Rules.playsFor(s, me, it)) }
            s.unitsOf(me).forEach { u -> Slot.all.forEach { add(Action.Shift(u.id, it)) } }
            val ready = Rules.readyAttackers(s, me).map { it.id }
            add(Action.DeclareAssault(ready)); add(Action.DeclareAssault(ready.take(1)))
            add(Action.Intercept(emptyMap()))
            s.assault?.attackers?.mapNotNull(s::unit)?.forEach { a -> s.unitsOf(me).forEach { g -> add(Action.Intercept(mapOf(a.id to g.id))) } }
            add(Action.Pass); add(Action.EndTurn)
        }
        return list.filter { Rules.whyNot(s, it) == null }
    }

    @Test fun `the AI cannot be influenced by cards it should not know`() {
        var s = Rules.newMatch(Encounters.frostwaterSiege, StarterDecks.wallwardens, StarterDecks.rimeboundHost, 11)
        repeat(60) {
            val seat = s.decider ?: return
            if (seat == Seat.TWO) {
                val swapped = s.copy(
                    one = s.one.copy(hand = s.one.hand.map { it.copy(cardId = "flare_shot") }, deck = s.one.deck.reversed()),
                    two = s.two.copy(deck = s.two.deck.reversed()),
                )
                assertEquals(BeamStrategist().choose(s), BeamStrategist().choose(swapped))
            }
            s = Rules.apply(s, BeamStrategist().choose(s)).state
        }
    }

    @Test fun `damaged saves are refused rather than crashing`() {
        listOf("", "nonsense", "forgeworld-siege/1\nx", "forgeworld-siege/9\n").forEach { assertNull(MatchRecord.decode(it)) }
    }
}
