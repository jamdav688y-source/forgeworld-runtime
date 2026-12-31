package com.forgeworld.siege.engine

import com.forgeworld.siege.engine.Seat.ONE
import com.forgeworld.siege.engine.Seat.TWO
import org.junit.Assert.*
import org.junit.Test

class RulesTest {
    // ---- Resources ----

    @Test fun `stoking burns a card, raises the hearth and gives an ember, once per turn`() {
        val f = Field()
        f.edit(ONE) { it.copy(hearth = 3, embers = 0) }
        val a = f.hand(ONE, "sellsword")
        val b = f.hand(ONE, "sellsword")
        f.act(Action.Stoke(a))
        assertEquals(4, f.state.one.hearth)
        assertEquals(1, f.state.one.embers)
        assertEquals(listOf(a), f.state.one.ashes.map { it.id })
        f.refuse(Action.Stoke(b))
    }

    @Test fun `at most two unspent embers are banked`() {
        val f = Field()
        f.edit(ONE) { it.copy(hearth = 4, embers = 4) }
        f.act(Action.EndTurn)
        f.act(Action.EndTurn)
        assertEquals(6, f.state.one.embers)
    }

    @Test fun `cards cost embers and cannot be cast without them`() {
        val f = Field()
        f.edit(ONE) { it.copy(embers = 4) }
        val a = f.hand(ONE, "sellsword")
        val b = f.hand(ONE, "sellsword")
        f.act(Action.Play(a, Slot(0, Rank.FRONT)))
        assertEquals(1, f.state.one.embers)
        f.refuse(Action.Play(b, Slot(1, Rank.FRONT)))
    }

    @Test fun `an empty deck brings the Long Cold, worse each time`() {
        val f = Field()
        f.edit(TWO) { it.copy(deck = emptyList()) }
        f.act(Action.EndTurn)
        assertEquals(20 - 1 - 2, f.state.two.keep)
    }

    // ---- Combat ----

    @Test fun `combat damage is simultaneous`() {
        val f = Field()
        val a = f.unit(ONE, "sellsword", 0)
        val d = f.unit(TWO, "sellsword", 0)
        f.act(Action.DeclareAssault(listOf(a)))
        if (f.state.phase == Phase.INTERCEPT) f.act(Action.Intercept(emptyMap()))
        assertNull(f.state.unit(a))
        assertNull(f.state.unit(d))
        assertEquals(20, f.state.two.keep)
    }

    @Test fun `an undefended lane exposes the keep`() {
        val f = Field()
        val a = f.unit(ONE, "sellsword", 0)
        f.act(Action.DeclareAssault(listOf(a)))
        assertEquals(17, f.state.two.keep)
        assertEquals(Phase.MUSTER, f.state.phase)
        f.refuse(Action.DeclareAssault(listOf(a)))
    }

    @Test fun `a ready unit in an adjacent lane can intercept but a distant or exhausted one cannot`() {
        val f = Field()
        val a = f.unit(ONE, "sellsword", 0)
        val near = f.unit(TWO, "ruin_golem", 1)
        val far = f.unit(TWO, "sellsword", 2)
        val tired = f.unit(TWO, "sellsword", 1, Rank.REAR) { it.copy(exhausted = true) }
        f.act(Action.DeclareAssault(listOf(a)))
        f.refuse(Action.Intercept(mapOf(a to far)))
        f.refuse(Action.Intercept(mapOf(a to tired)))
        f.act(Action.Intercept(mapOf(a to near)))
        assertEquals(20, f.state.two.keep)
        assertNull(f.state.unit(a))
        assertEquals(3, f.state.unit(near)!!.damage)
    }

    @Test fun `soar passes over the lane and only soar or volley can stop it`() {
        val f = Field()
        val a = f.unit(ONE, "cinder_griffin", 1)
        val wall = f.unit(TWO, "ruin_golem", 1)
        val archer = f.unit(TWO, "frostweaver", 0, Rank.REAR)
        f.act(Action.DeclareAssault(listOf(a)))
        f.refuse(Action.Intercept(mapOf(a to wall)))
        f.act(Action.Intercept(mapOf(a to archer)))
        assertEquals(20, f.state.two.keep)

        val g = Field()
        val b = g.unit(ONE, "cinder_griffin", 1)
        g.unit(TWO, "ruin_golem", 1)
        g.act(Action.DeclareAssault(listOf(b)))
        assertEquals(17, g.state.two.keep)
    }

    @Test fun `volley strikes from the rear without reply`() {
        val f = Field()
        f.unit(ONE, "sellsword", 0)
        val archer = f.unit(ONE, "ember_archer", 0, Rank.REAR)
        val d = f.unit(TWO, "sellsword", 0)
        f.act(Action.DeclareAssault(listOf(archer)))
        f.act(Action.Intercept(emptyMap()))
        assertEquals(0, f.state.unit(archer)!!.damage)
        assertEquals(2, f.state.unit(d)!!.damage)
    }

    @Test fun `melee units cannot attack from behind the front rank`() {
        val f = Field()
        f.unit(ONE, "sellsword", 0)
        val rear = f.unit(ONE, "sellsword", 0, Rank.REAR)
        f.refuse(Action.DeclareAssault(listOf(rear)))
    }

    @Test fun `breach carries excess damage and ironclad absorbs one`() {
        val f = Field()
        val ram = f.unit(ONE, "icebound_giant", 0)
        val d = f.unit(TWO, "forgesworn", 0) // 3/4 Ironclad: 6 becomes 5, 1 spills over
        f.act(Action.DeclareAssault(listOf(ram)))
        f.act(Action.Intercept(emptyMap()))
        assertNull(f.state.unit(d))
        assertEquals(19, f.state.two.keep)
    }

    @Test fun `attackers in one lane strike in order, so the second can break through`() {
        val f = Field()
        val front = f.unit(ONE, "sellsword", 0)
        val archer = f.unit(ONE, "ember_archer", 0, Rank.REAR)
        f.unit(TWO, "sellsword", 0) { it.copy(exhausted = true) }
        f.act(Action.DeclareAssault(listOf(archer, front)))
        assertEquals(18, f.state.two.keep)
    }

    @Test fun `new units wait a turn unless swift, and vigil units stay ready`() {
        val f = Field()
        val slow = f.hand(ONE, "sellsword")
        val fast = f.hand(ONE, "ice_hound")
        f.act(Action.Play(slow, Slot(0, Rank.FRONT)))
        f.act(Action.Play(fast, Slot(1, Rank.FRONT)))
        f.refuse(Action.DeclareAssault(listOf(slow)))
        val lamp = f.unit(ONE, "lantern_watch", 2)
        f.act(Action.DeclareAssault(listOf(fast, lamp)))
        assertTrue(f.state.unit(fast)!!.exhausted)
        assertFalse(f.state.unit(lamp)!!.exhausted)
    }

    // ---- Frost ----

    @Test fun `frost stops attacks and replies, then thaws at the end of its owner's turn`() {
        val f = Field()
        val a = f.unit(ONE, "sellsword", 0)
        val d = f.unit(TWO, "sellsword", 0) { it.copy(frost = 1) }
        f.act(Action.DeclareAssault(listOf(a)))
        assertEquals(0, f.state.unit(a)!!.damage)
        assertNull(f.state.unit(d))

        val g = Field()
        val u = g.unit(ONE, "sellsword", 0) { it.copy(frost = 1) }
        g.refuse(Action.DeclareAssault(listOf(u)))
        g.act(Action.EndTurn)
        assertFalse(g.state.unit(u)!!.frozen)
    }

    @Test fun `freezing an attacker mid-assault halts it`() {
        val f = Field()
        val a = f.unit(ONE, "sellsword", 0)
        val ice = f.hand(TWO, "black_ice")
        f.act(Action.DeclareAssault(listOf(a)))
        assertEquals(TWO, f.state.decider)
        val events = f.act(Action.Play(ice, target = f.on(a)))
        assertTrue(events.any { it is Event.AttackHalted })
        assertEquals(20, f.state.two.keep)
    }

    // ---- Spells and responses ----

    @Test fun `a reaction resolves before the card it answers`() {
        val f = Field()
        val ally = f.unit(ONE, "ice_hound", 0)
        val salt = f.hand(ONE, "memory_of_salt")
        val flare = f.hand(TWO, "flare_shot")
        f.act(Action.Play(salt, target = f.on(ally)))
        assertEquals(TWO, f.state.decider)
        assertEquals(1, f.state.pending.size)
        f.act(Action.Play(flare, target = f.on(ally)))
        assertNull(f.state.unit(ally)) // died at 2 vigor before the +2 landed
        assertTrue(f.state.pending.isEmpty())
        assertEquals(ONE, f.state.decider)
    }

    @Test fun `smother unmakes a card, and can itself be answered`() {
        val f = Field()
        val golem = f.hand(ONE, "ruin_golem")
        val smother = f.hand(TWO, "smother")
        f.act(Action.Play(golem, Slot(0, Rank.FRONT)))
        f.act(Action.Play(smother))
        assertTrue(f.state.units.isEmpty())
        assertEquals(listOf(golem), f.state.one.ashes.map { it.id })

        val g = Field()
        val golem2 = g.hand(ONE, "ruin_golem")
        val counter = g.hand(ONE, "smother")
        val smother2 = g.hand(TWO, "smother")
        g.act(Action.Play(golem2, Slot(0, Rank.FRONT)))
        g.act(Action.Play(smother2))
        assertEquals(ONE, g.state.decider)
        g.act(Action.Play(counter))
        assertNotNull(g.state.unit(golem2))
    }

    @Test fun `passing lets the pending card resolve`() {
        val f = Field()
        f.hand(TWO, "field_dressing")
        val unit = f.hand(ONE, "sellsword")
        f.act(Action.Play(unit, Slot(0, Rank.FRONT)))
        assertNull(f.state.unit(unit))
        f.act(Action.Pass)
        assertNotNull(f.state.unit(unit))
    }

    @Test fun `rites wait for your own muster`() {
        val f = Field(active = TWO)
        val a = f.unit(TWO, "sellsword", 0)
        val rite = f.hand(ONE, "hearthfall")
        f.hand(ONE, "flare_shot")
        f.act(Action.DeclareAssault(listOf(a)))
        assertEquals(ONE, f.state.decider)
        assertEquals("Only Reactions can be cast now", f.refuse(Action.Play(rite, target = Target.EnemyKeep)))
    }

    @Test fun `undertow returns a unit to its owner's hand without its enchantments`() {
        val f = Field()
        val u = f.unit(TWO, "ruin_golem", 0) { it.copy(bonusMight = 3, damage = 2) }
        val tow = f.hand(ONE, "undertow")
        f.act(Action.Play(tow, target = f.on(u)))
        assertEquals(listOf("ruin_golem"), f.state.two.hand.map { it.cardId })
    }

    @Test fun `shatter needs a frozen target`() {
        val f = Field()
        val u = f.unit(TWO, "ruin_golem", 0)
        val shatter = f.hand(ONE, "shatter")
        f.refuse(Action.Play(shatter, target = f.on(u)))
        val wind = f.hand(ONE, "rimewind")
        f.act(Action.Play(wind, target = f.on(u)))
        f.act(Action.Play(shatter, target = f.on(u)))
        assertNull(f.state.unit(u))
    }

    @Test fun `hold the wall protects until the turn ends`() {
        val f = Field()
        val u = f.unit(ONE, "sellsword", 0)
        val wall = f.hand(ONE, "hold_the_wall")
        f.act(Action.Play(wall, target = f.on(u)))
        assertEquals(6, f.state.unit(u)!!.vigor)
        assertTrue(f.state.unit(u)!!.has(Keyword.IRONCLAD))
        f.act(Action.EndTurn)
        assertEquals(3, f.state.unit(u)!!.vigor)
        assertFalse(f.state.unit(u)!!.has(Keyword.IRONCLAD))
    }

    // ---- Triggers ----

    @Test fun `remember counts your ashes`() {
        for ((ashes, might) in listOf(5 to 3, 6 to 5)) {
            val f = Field()
            f.edit(ONE) { it.copy(ashes = List(ashes) { i -> CardRef(9000 + i, "sellsword") }) }
            val helm = f.hand(ONE, "drowned_helmsman")
            f.act(Action.Play(helm, Slot(0, Rank.FRONT)))
            assertEquals(might, f.state.mightOf(f.state.unit(helm)!!))
        }
    }

    @Test fun `relics answer spells, stokes and dawns`() {
        val f = Field()
        f.edit(ONE) {
            it.copy(keep = 10, hearth = 5, relics = listOf(CardRef(1, "first_winter"), CardRef(2, "whalebone_idol"), CardRef(3, "last_brazier")))
        }
        val spell = f.hand(ONE, "field_dressing")
        val fuel = f.hand(ONE, "sellsword")
        f.act(Action.Play(spell))
        assertEquals(19, f.state.two.keep)
        f.act(Action.Stoke(fuel))
        assertEquals(15, f.state.one.keep)
        f.act(Action.EndTurn); f.act(Action.EndTurn)
        assertEquals(18, f.state.two.keep)
        f.refuse(Action.Play(f.hand(ONE, "last_brazier")))
    }

    @Test fun `fallen units rest in ashes, tokens vanish, and fall abilities fire`() {
        val f = Field()
        val runner = f.unit(ONE, "selkie_runner", 0)
        val token = f.unit(ONE, "drowned_sailor", 1)
        val whiteout = f.hand(ONE, "flare_shot")
        val flare2 = f.hand(ONE, "flare_shot")
        val before = f.state.one.hand.size
        f.act(Action.Play(whiteout, target = f.on(runner)))
        assertEquals(before, f.state.one.hand.size) // spent one, drew one
        f.act(Action.Play(flare2, target = f.on(token)))
        assertFalse(f.state.one.ashes.any { it.cardId == "drowned_sailor" })
    }

    // ---- The encounter ----

    @Test fun `acts change the weather for both sides`() {
        val f = Field(round = 4)
        val archer = f.unit(ONE, "ember_archer", 0)
        assertEquals(1, f.state.mightOf(f.state.unit(archer)!!))
        val g = Field(round = 6, active = TWO)
        val u = g.unit(ONE, "sellsword", 1)
        val events = g.act(Action.EndTurn)
        assertTrue(Event.ActBegan(2) in events)
        assertEquals(1, g.state.unit(u)!!.damage)
        assertEquals(4, g.state.mightOf(g.state.unit(u)!!))
    }

    @Test fun `shifting costs an ember and moves one space`() {
        val f = Field()
        val u = f.unit(ONE, "sellsword", 0)
        f.refuse(Action.Shift(u, Slot(2, Rank.FRONT)))
        f.refuse(Action.Shift(u, Slot(1, Rank.REAR)))
        f.act(Action.Shift(u, Slot(1, Rank.FRONT)))
        assertEquals(9, f.state.one.embers)
        f.refuse(Action.Shift(u, Slot(2, Rank.FRONT)))
    }

    @Test fun `the match ends the moment a keep falls`() {
        val f = Field()
        f.edit(TWO) { it.copy(keep = 3) }
        val a = f.unit(ONE, "sellsword", 0)
        f.act(Action.DeclareAssault(listOf(a)))
        assertEquals(ONE, f.state.winner)
        assertEquals(Ending.KEEP_FELL, f.state.ending)
        assertNull(f.state.decider)
        f.refuse(Action.EndTurn)
    }

    @Test fun `mulligan replaces only the chosen cards with different ones`() {
        var s = Rules.newMatch(Encounters.frostwaterSiege, StarterDecks.wallwardens, StarterDecks.rimeboundHost, 5)
        val swap = s.one.hand.take(2).map { it.id }.toSet()
        val keep = s.one.hand.drop(2)
        s = Rules.apply(s, Action.Mulligan(swap)).state
        assertEquals(5, s.one.hand.size)
        assertTrue(s.one.hand.containsAll(keep))
        assertTrue(s.one.hand.none { it.id in swap })
        assertEquals(TWO, s.decider)
    }
}
