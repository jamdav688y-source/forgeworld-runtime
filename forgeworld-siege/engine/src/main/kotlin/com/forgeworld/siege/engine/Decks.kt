package com.forgeworld.siege.engine

data class Deck(val name: String, val cards: Map<String, Int>) {
    val size get() = cards.values.sum()
    val allegiances: Set<Allegiance>
        get() = cards.keys.mapNotNull { CardLibrary.find(it)?.allegiance }.filter { it != Allegiance.UNSWORN }.toSet()

    fun toList(): List<String> = cards.toSortedMap().flatMap { (id, n) -> List(n) { id } }

    /** Every reason this deck cannot be taken into battle. Empty means it is legal. */
    fun problems(): List<String> = buildList {
        val size = this@Deck.size // the list being built has a size of its own
        if (size < SIZE) add("Add ${SIZE - size} more")
        if (size > SIZE) add("Remove ${size - SIZE}")
        if (allegiances.size > MAX_ALLEGIANCES) add("Choose at most two allegiances")
        cards.forEach { (id, n) ->
            val card = CardLibrary.find(id)
            when {
                card == null || card.token -> add("Unknown card $id")
                n > card.maxCopies -> add("${card.name}: at most ${card.maxCopies}")
            }
        }
    }

    val isLegal get() = problems().isEmpty()

    /** Why one more copy of [card] cannot be added, or null when it can. */
    fun whyNotAdd(card: Card): String? = when {
        size >= SIZE -> "The deck is full"
        (cards[card.id] ?: 0) >= card.maxCopies -> if (card.legendary) "Only one of each legend" else "Three copies at most"
        card.allegiance != Allegiance.UNSWORN && (allegiances + card.allegiance).size > MAX_ALLEGIANCES ->
            "A deck can follow only two allegiances"
        else -> null
    }

    fun plus(id: String) = copy(cards = cards + (id to (cards[id] ?: 0) + 1))
    fun minus(id: String): Deck {
        val n = (cards[id] ?: 0) - 1
        return copy(cards = if (n > 0) cards + (id to n) else cards - id)
    }

    fun encode(): String = cards.toSortedMap().entries.joinToString(",") { "${it.key}:${it.value}" }

    companion object {
        const val SIZE = 30
        const val MAX_ALLEGIANCES = 2

        /** Tolerant of cards that no longer exist, so a saved deck survives library changes. */
        fun decode(name: String, text: String): Deck = Deck(
            name,
            text.split(',').mapNotNull { part ->
                val (id, n) = part.split(':').takeIf { it.size == 2 } ?: return@mapNotNull null
                val count = n.toIntOrNull()?.takeIf { it > 0 } ?: return@mapNotNull null
                if (CardLibrary.find(id)?.token == false) id to count else null
            }.toMap(),
        )
    }
}

object StarterDecks {
    val wallwardens = Deck(
        "Wardens of the Wall",
        mapOf(
            "lantern_watch" to 3, "hearthkeeper" to 2, "causeway_pike" to 3, "ember_archer" to 3, "bell_ringer" to 2,
            "forgesworn" to 3, "cinder_griffin" to 2, "isolde" to 1, "flare_shot" to 3, "hold_the_wall" to 2,
            "winter_stores" to 2, "boiling_pitch" to 1, "hearthfall" to 1, "last_brazier" to 1, "ruin_golem" to 1,
        ),
    )
    val drownedMuster = Deck(
        "The Drowned Muster",
        mapOf(
            "selkie_runner" to 3, "tidepool_oracle" to 3, "kelpmantle" to 3, "storm_petrel" to 2, "drowned_helmsman" to 3,
            "tidemother" to 2, "fjord_serpent" to 2, "leviathan" to 1, "undertow" to 2, "memory_of_salt" to 2,
            "call_the_drowned" to 2, "spring_tide" to 1, "whalebone_idol" to 1, "sellsword" to 2, "raven_courier" to 1,
        ),
    )
    val rimeboundHost = Deck(
        "The Rimebound Host",
        mapOf(
            "rime_thrall" to 3, "ice_hound" to 3, "pale_chorister" to 3, "frostweaver" to 2, "sleet_wraith" to 3,
            "glacier_ram" to 3, "icebound_giant" to 2, "crystal_warden" to 1, "black_ice" to 2, "smother" to 1,
            "shatter" to 2, "rimewind" to 2, "whiteout" to 1, "first_winter" to 1, "sellsword" to 1,
        ),
    )
    val all = listOf(wallwardens, drownedMuster, rimeboundHost)
}
