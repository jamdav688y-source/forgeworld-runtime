package com.forgeworld.siege.engine

/** Tells a battle as prose, one line per beat worth remembering. [you] is the seat being addressed. */
class Chronicle(private val you: Seat) {
    fun tell(beat: Beat): String? {
        val s = beat.state
        fun name(id: Int?) = id?.let(s::unit)?.card?.name
        fun keep(seat: Seat) = if (seat == you) "Frostwater Keep" else "the Host's standard"
        fun side(seat: Seat) = if (seat == you) "You" else "The Host"
        return when (val e = beat.event) {
            is Event.ActBegan -> s.encounter.acts[e.index].let { "${it.title}. ${it.narration}" }
            is Event.DawnBroke -> if (e.seat == you) "Round ${e.round}. Your turn." else "The Host stirs."
            is Event.HearthStoked -> "${side(e.seat)} burned ${e.ref.card.name} to feed the Hearth."
            is Event.CardCast -> {
                val on = (e.card.target as? Target.OfUnit)?.let { name(it.unitId) }?.let { " at $it" }.orEmpty()
                "${side(e.card.owner)} played ${e.card.ref.card.name}$on."
            }
            is Event.CardUnmade -> "${e.card.ref.card.name} was unmade."
            is Event.AssaultDeclared -> "${side(e.seat)} attacked with ${e.attackers.mapNotNull(::name).joinToString(", ")}."
            is Event.GuardsMoved -> e.guards.entries.joinToString(" ") { "${name(it.value)} stepped in front of ${name(it.key)}." }
            is Event.UnitFell -> "${e.unit.card.name} fell."
            is Event.UnitReturned -> "${e.unit.card.name} was swept back."
            is Event.KeepDamaged -> "${keep(e.seat).replaceFirstChar(Char::uppercase)} took ${e.amount}."
            is Event.LongColdBit -> "${side(e.seat)} had nothing left to draw. The Long Cold bites for ${e.amount}."
            is Event.MatchEnded -> if (e.winner == you) "The Host broke. Frostwater stands." else "The fire went out in Frostwater Keep."
            else -> null
        }
    }
}
