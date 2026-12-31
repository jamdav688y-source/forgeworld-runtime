package com.forgeworld.siege.engine

/**
 * A match stored as its setup and the decisions made in it. Replaying them rebuilds the exact state,
 * so a save is tiny, can always explain how it came to be, and doubles as a replay or bug report.
 */
data class MatchRecord(
    val encounterId: String,
    val difficulty: Difficulty,
    val deckOne: Deck,
    val deckTwo: Deck,
    val seed: Long,
    val actions: List<Action> = emptyList(),
) {
    fun begin() = Rules.newMatch(Encounters[encounterId], deckOne, deckTwo, seed)

    /** Throws if the record was made under rules that no longer allow it. */
    fun replay(): MatchState = actions.fold(begin()) { s, a -> Rules.apply(s, a, record = false).state }

    fun encode(): String = buildString {
        appendLine(HEADER)
        appendLine(encounterId)
        appendLine(difficulty.name)
        appendLine(seed)
        listOf(deckOne, deckTwo).forEach { appendLine(it.name.replace('\n', ' ')); appendLine(it.encode()) }
        actions.forEach { appendLine(encode(it)) }
    }

    companion object {
        private const val HEADER = "forgeworld-siege/1"
        private const val SETUP_LINES = 8

        /** Null when the text is damaged or from an incompatible version. */
        fun decode(text: String): MatchRecord? = runCatching {
            val l = text.trimEnd().lines()
            require(l[0] == HEADER)
            MatchRecord(
                l[1], Difficulty.valueOf(l[2]), Deck.decode(l[4], l[5]), Deck.decode(l[6], l[7]), l[3].toLong(),
                l.drop(SETUP_LINES).map(::decodeAction),
            )
        }.getOrNull()

        internal fun encode(a: Action): String = when (a) {
            is Action.Mulligan -> "mulligan ${a.cardIds.sorted().joinToString(",")}".trim()
            is Action.Stoke -> "stoke ${a.cardId}"
            is Action.Play -> "play ${a.cardId} ${slot(a.slot)} ${target(a.target)}"
            is Action.Shift -> "shift ${a.unitId} ${slot(a.to)}"
            is Action.DeclareAssault -> "assault ${a.attackers.joinToString(",")}"
            is Action.Intercept -> "intercept ${a.guards.entries.joinToString(",") { "${it.key}>${it.value}" }}".trim()
            Action.Pass -> "pass"
            Action.EndTurn -> "end"
            is Action.Concede -> "concede ${a.seat}"
        }

        internal fun decodeAction(line: String): Action {
            val p = line.split(' ')
            fun ids(i: Int) = p.getOrNull(i).orEmpty().split(',').filter { it.isNotEmpty() }
            return when (p[0]) {
                "mulligan" -> Action.Mulligan(ids(1).map { it.toInt() }.toSet())
                "stoke" -> Action.Stoke(p[1].toInt())
                "play" -> Action.Play(p[1].toInt(), parseSlot(p[2]), parseTarget(p[3]))
                "shift" -> Action.Shift(p[1].toInt(), parseSlot(p[2])!!)
                "assault" -> Action.DeclareAssault(ids(1).map { it.toInt() })
                "intercept" -> Action.Intercept(ids(1).associate { val (a, g) = it.split('>'); a.toInt() to g.toInt() })
                "pass" -> Action.Pass
                "end" -> Action.EndTurn
                "concede" -> Action.Concede(Seat.valueOf(p[1]))
                else -> error("Unknown action: $line")
            }
        }

        private fun slot(s: Slot?) = s?.let { "${it.lane}${it.rank.name[0]}" } ?: "-"
        private fun parseSlot(t: String) = if (t == "-") null else Slot(t[0].digitToInt(), if (t[1] == 'F') Rank.FRONT else Rank.REAR)
        private fun target(t: Target?) = when (t) {
            null -> "-"
            Target.EnemyKeep -> "keep"
            is Target.OfUnit -> t.unitId.toString()
        }
        private fun parseTarget(t: String) = when (t) {
            "-" -> null
            "keep" -> Target.EnemyKeep
            else -> Target.OfUnit(t.toInt())
        }
    }
}
