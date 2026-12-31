package com.forgeworld.siege.engine

import org.junit.Assert.*
import org.junit.Test

class DeckTest {
    @Test fun `starter decks are legal`() = StarterDecks.all.forEach { assertEquals(it.name, emptyList<String>(), it.problems()) }

    @Test fun `limits on size, copies, legends and allegiances are enforced`() {
        val d = Deck("t", mapOf("lantern_watch" to 3, "isolde" to 1, "rime_thrall" to 1))
        assertNotNull(d.whyNotAdd(CardLibrary["lantern_watch"]))
        assertNotNull(d.whyNotAdd(CardLibrary["isolde"]))
        assertNotNull(d.whyNotAdd(CardLibrary["selkie_runner"]))
        assertNull(d.whyNotAdd(CardLibrary["sellsword"]))
        assertEquals(listOf("Add 25 more"), d.problems())
        assertFalse(d.copy(cards = d.cards + ("isolde" to 26)).isLegal)
        assertFalse(StarterDecks.wallwardens.plus("sellsword").isLegal)
    }

    @Test fun `decks survive saving, and damaged saves do not crash`() {
        StarterDecks.all.forEach { assertEquals(it, Deck.decode(it.name, it.encode())) }
        assertEquals(mapOf("sellsword" to 2), Deck.decode("x", "sellsword:2,gone:3,,a:b,isolde:-1,drowned_sailor:1").cards)
    }

    @Test fun `every card has unique, readable rules`() {
        val all = CardLibrary.collectible
        assertEquals(all.size, all.map { it.name }.toSet().size)
        all.filter { it.kind != CardKind.UNIT }.forEach { assertTrue(it.name, it.rulesText.isNotBlank()) }
        all.forEach { c ->
            println("%-28s %d %s  %s".format(c.name, c.cost, if (c.kind == CardKind.UNIT) "${c.might}/${c.vigor}" else c.kind.title, c.rulesText.replace("\n", " | ")))
        }
    }
}
