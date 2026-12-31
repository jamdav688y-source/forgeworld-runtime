package com.forgeworld.siege.engine

/** Builds mid-battle positions directly, so a rule can be tested without playing up to it. */
class Field(round: Int = 1, active: Seat = Seat.ONE) {
    private var next = 1000
    var state = MatchState(
        Encounters.frostwaterSiege.id, round, active, Phase.MUSTER,
        one = seat(), two = seat(), nextId = 5000,
    )

    private fun seat() = SeatState(
        keep = 20, hearth = 10, embers = 10, mulliganed = true,
        deck = List(20) { CardRef(next++, "sellsword") },
    )

    fun unit(owner: Seat, id: String, lane: Int, rank: Rank = Rank.FRONT, edit: (UnitState) -> UnitState = { it }): Int {
        val u = edit(UnitState(next++, id, owner, Slot(lane, rank), justArrived = false))
        state = state.copy(units = state.units + u)
        return u.id
    }

    fun hand(owner: Seat, id: String): Int {
        val ref = CardRef(next++, id)
        state = state.with(owner, state[owner].let { it.copy(hand = it.hand + ref) })
        return ref.id
    }

    fun edit(owner: Seat, f: (SeatState) -> SeatState) { state = state.with(owner, f(state[owner])) }

    fun act(a: Action): List<Event> {
        val out = Rules.apply(state, a)
        state = out.state
        return out.beats.map { it.event }
    }

    fun refuse(a: Action): String = requireNotNull(Rules.whyNot(state, a)) { "$a was unexpectedly legal" }
    fun on(id: Int) = Target.OfUnit(id)
}
