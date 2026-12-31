package com.forgeworld.siege.engine

enum class Seat {
    ONE, TWO;
    val other get() = if (this == ONE) TWO else ONE
}

enum class Rank { FRONT, REAR }

data class Slot(val lane: Int, val rank: Rank) {
    fun isBeside(o: Slot) = (lane == o.lane && rank != o.rank) || (rank == o.rank && kotlin.math.abs(lane - o.lane) == 1)

    companion object {
        const val LANES = 3
        val all = (0 until LANES).flatMap { lane -> Rank.entries.map { Slot(lane, it) } }
    }
}

/** One physical card. [id] is unique within a match and stays with it across zones. */
data class CardRef(val id: Int, val cardId: String) {
    val card get() = CardLibrary[cardId]
}

data class UnitState(
    val id: Int,
    val cardId: String,
    val owner: Seat,
    val slot: Slot,
    val damage: Int = 0,
    val bonusMight: Int = 0,
    val bonusVigor: Int = 0,
    val turnMight: Int = 0,
    val turnVigor: Int = 0,
    val turnKeywords: Set<Keyword> = emptySet(),
    val frost: Int = 0,
    val exhausted: Boolean = false,
    val justArrived: Boolean = true,
    val shifted: Boolean = false,
) {
    val card get() = CardLibrary[cardId]
    val frozen get() = frost > 0
    val maxVigor get() = card.vigor + bonusVigor + turnVigor
    val vigor get() = maxVigor - damage
    fun has(k: Keyword) = k in card.keywords || k in turnKeywords
}

data class SeatState(
    val keep: Int,
    val hearth: Int = 1,
    val embers: Int = 0,
    val deck: List<CardRef>,
    val hand: List<CardRef> = emptyList(),
    val ashes: List<CardRef> = emptyList(),
    val relics: List<CardRef> = emptyList(),
    val stoked: Boolean = false,
    val assaulted: Boolean = false,
    /** Damage the next draw from an empty deck will deal. */
    val longCold: Int = 1,
    val mulliganed: Boolean = false,
)

sealed interface Target {
    data class OfUnit(val unitId: Int) : Target
    data object EnemyKeep : Target
}

/** A card that has been cast and is waiting to resolve. The last item resolves first. */
data class PendingCard(val ref: CardRef, val owner: Seat, val slot: Slot?, val target: Target?)

enum class Phase { MULLIGAN, MUSTER, INTERCEPT, PRESS, FINISHED }

data class Assault(val attackers: List<Int>, val guards: Map<Int, Int> = emptyMap())

enum class Ending { KEEP_FELL, LONG_COLD, CONCEDED }

/** The complete, immutable truth of a match at one instant. */
data class MatchState(
    val encounterId: String,
    val round: Int = 1,
    val active: Seat = Seat.ONE,
    val phase: Phase = Phase.MULLIGAN,
    val one: SeatState,
    val two: SeatState,
    val units: List<UnitState> = emptyList(),
    val pending: List<PendingCard> = emptyList(),
    /** Who may answer the top of [pending]. */
    val priority: Seat? = null,
    val assault: Assault? = null,
    val winner: Seat? = null,
    val ending: Ending? = null,
    val nextId: Int,
) {
    val encounter get() = Encounters[encounterId]
    val actIndex get() = encounter.actIndex(round)
    val act get() = encounter.acts[actIndex]

    operator fun get(seat: Seat) = if (seat == Seat.ONE) one else two
    fun with(seat: Seat, state: SeatState) = if (seat == Seat.ONE) copy(one = state) else copy(two = state)

    fun unit(id: Int) = units.firstOrNull { it.id == id }
    fun unitsOf(seat: Seat) = units.filter { it.owner == seat }
    fun at(seat: Seat, slot: Slot) = units.firstOrNull { it.owner == seat && it.slot == slot }
    fun freeSlots(seat: Seat) = Slot.all.filter { at(seat, it) == null }

    /** The one player whose decision the match is waiting on, or null once it is over. */
    val decider: Seat?
        get() = when {
            phase == Phase.FINISHED -> null
            pending.isNotEmpty() -> priority
            phase == Phase.MULLIGAN -> if (!one.mulliganed) Seat.ONE else Seat.TWO
            phase == Phase.INTERCEPT -> active.other
            else -> active
        }

    fun mightOf(u: UnitState): Int {
        val lane = units.sumOf { if (it.owner == u.owner && it.id != u.id && it.slot.lane == u.slot.lane) it.card.laneMight else 0 }
        val weather = act.mightBonus - if (u.has(Keyword.SOAR) || u.has(Keyword.VOLLEY)) act.rangedPenalty else 0
        return (u.card.might + u.bonusMight + u.turnMight + lane + weather).coerceAtLeast(0)
    }

    /** What [seat] is entitled to see: the opponent's hand and both decks lose their identities. */
    fun seenBy(seat: Seat): MatchState {
        fun veil(cards: List<CardRef>) = cards.map { CardRef(it.id, CardLibrary.VEILED) }
        val me = this[seat]
        val them = this[seat.other]
        return with(seat, me.copy(deck = veil(me.deck)))
            .with(seat.other, them.copy(deck = veil(them.deck), hand = veil(them.hand)))
    }
}
