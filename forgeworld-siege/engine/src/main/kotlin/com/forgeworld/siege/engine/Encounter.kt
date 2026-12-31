package com.forgeworld.siege.engine

/** A stretch of a battle with its own weather. The bonuses apply to both sides. */
data class Act(
    val fromRound: Int,
    val title: String,
    val narration: String,
    val ruling: String,
    val mightBonus: Int = 0,
    /** Applies on top of [mightBonus] to units with Soar or Volley. */
    val rangedPenalty: Int = 0,
    /** Units in this lane take 1 damage at their owner's Dawn. */
    val hazardLane: Int? = null,
)

data class Encounter(
    val id: String,
    val title: String,
    val intro: String,
    val lanes: List<String>,
    val acts: List<Act>,
    val enemyName: String,
    val enemyDeck: Deck,
    val keepStrength: Int,
) {
    fun actIndex(round: Int): Int = acts.indexOfLast { it.fromRound <= round }.coerceAtLeast(0)
}

object Encounters {
    val frostwaterSiege = Encounter(
        id = "frostwater_siege",
        title = "Frostwater Siege",
        intro = "The fjord froze in a single night, and the Rimebound Host is walking across it. " +
            "Frostwater Keep has one fire left. Keep it fed.",
        lanes = listOf("Harbour", "Causeway", "Cliff Stair"),
        acts = listOf(
            Act(1, "First Snow", "Drums on the ice. The lamps go up along the wall.", "The field is clear."),
            Act(4, "The Whiteout", "The storm comes down off the glacier, and the far shore is gone.",
                "Soar and Volley units have −1 Might.", rangedPenalty = 1),
            Act(7, "The Ice Breaks", "The fjord splits from shore to shore. No one is going home the way they came.",
                "Every unit has +1 Might. Units on the Causeway take 1 damage at Dawn.", mightBonus = 1, hazardLane = 1),
        ),
        enemyName = "The Rimebound Host",
        enemyDeck = StarterDecks.rimeboundHost,
        keepStrength = 20,
    )

    val all = listOf(frostwaterSiege)
    operator fun get(id: String) = all.first { it.id == id }
}
