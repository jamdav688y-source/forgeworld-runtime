package com.forgeworld.siege

import com.forgeworld.siege.battle.BattleController
import com.forgeworld.siege.battle.Choice
import com.forgeworld.siege.battle.HOST
import com.forgeworld.siege.battle.YOU
import com.forgeworld.siege.engine.*
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import org.junit.Assert.*
import org.junit.Test

/** The layer between taps and rules, run without a device and without pauses. */
class BattleControllerTest {
    private var saved: MatchRecord? = null
    private var ended = 0

    private fun controller(seed: Long = 3, actions: List<Action> = emptyList()): BattleController {
        val record = MatchRecord("frostwater_siege", Difficulty.SIEGE, StarterDecks.wallwardens, StarterDecks.rimeboundHost, seed, actions)
        return BattleController(CoroutineScope(Dispatchers.Unconfined), record, { saved = it }, { ended++ }, pace = 0f, thinking = Dispatchers.Unconfined)
    }

    @Test fun `complete matches play from opening hand to ending`() {
        for (seed in 1L..12L) {
            ended = 0
            val c = controller(seed)
            val you = BeamStrategist(seed = seed)
            var steps = 0
            while (!c.finished) {
                assertTrue("Stalled at ${c.view.phase}", steps++ < 400)
                assertTrue("It should be your move at ${c.view.phase}", c.yourMove)
                c.submit(you.choose(c.view.seenBy(YOU)))
            }
            assertEquals(1, ended)
            assertNotNull(c.view.winner)
            assertEquals("The log of decisions rebuilds the battle", c.view, c.record.replay())
        }
    }

    @Test fun `a battle resumes exactly where it was left`() {
        val c = controller()
        val you = BeamStrategist()
        repeat(12) { c.submit(you.choose(c.view.seenBy(YOU))) }
        val again = controller(actions = MatchRecord.decode(saved!!.encode())!!.actions)
        assertEquals(c.view, again.view)
        again.begin()
        assertTrue(again.yourMove)
    }

    @Test fun `tapping a card then a space deploys it`() {
        val c = controller()
        c.submit(Action.Mulligan(emptySet()))
        val fuel = c.view.one.hand.maxBy { it.card.cost }
        c.submit(Action.Stoke(fuel.id))
        val unit = c.view.one.hand.first { it.card.kind == CardKind.UNIT && it.card.cost <= c.view.one.embers && it.card.target == TargetSpec.NONE }
        c.tapCard(unit)
        assertEquals(6, c.openSlots().size)
        c.tapSlot(Slot(1, Rank.FRONT))
        assertEquals(unit.cardId, c.view.at(YOU, Slot(1, Rank.FRONT))?.cardId)
        assertEquals(Choice.None, c.choice)
    }

    @Test fun `an unaffordable card explains itself and cannot be placed`() {
        val c = controller()
        c.submit(Action.Mulligan(emptySet()))
        val dear = c.view.one.hand.first { it.card.cost > 1 }
        c.tapCard(dear)
        assertEquals("Needs ${dear.card.cost} Embers", c.notice)
        assertTrue(c.openSlots().isEmpty())
    }

    @Test fun `surrender ends the battle once`() {
        val c = controller()
        c.submit(Action.Mulligan(emptySet()))
        c.concede(); c.concede()
        assertTrue(c.finished)
        assertEquals(HOST, c.view.winner)
        assertEquals(1, ended)
    }
}
