package com.forgeworld.siege.engine

/** Everything a player can do. A match is fully described by its setup plus an ordered list of these. */
sealed interface Action {
    /** Replace the chosen opening cards. Pass an empty set to keep the hand. */
    data class Mulligan(val cardIds: Set<Int>) : Action
    /** Burn a card from hand to raise the Hearth. Once per turn. */
    data class Stoke(val cardId: Int) : Action
    data class Play(val cardId: Int, val slot: Slot? = null, val target: Target? = null) : Action
    data class Shift(val unitId: Int, val to: Slot) : Action
    data class DeclareAssault(val attackers: List<Int>) : Action
    /** Attacker id to guard id. */
    data class Intercept(val guards: Map<Int, Int>) : Action
    /** Decline to answer a pending card, or let the assault strike. */
    data object Pass : Action
    data object EndTurn : Action
    data class Concede(val seat: Seat) : Action
}

/** What happened, in order. The UI animates these; the AI ignores them. */
sealed interface Event {
    data class DawnBroke(val seat: Seat, val round: Int) : Event
    data class ActBegan(val index: Int) : Event
    data class HandReforged(val seat: Seat, val count: Int) : Event
    data class CardDrawn(val seat: Seat, val ref: CardRef) : Event
    data class LongColdBit(val seat: Seat, val amount: Int) : Event
    data class HearthStoked(val seat: Seat, val ref: CardRef) : Event
    data class HearthRaised(val seat: Seat) : Event
    data class EmbersGained(val seat: Seat, val count: Int) : Event
    data class CardCast(val card: PendingCard) : Event
    data class CardResolved(val card: PendingCard) : Event
    data class CardUnmade(val card: PendingCard) : Event
    data class RelicPlaced(val seat: Seat, val ref: CardRef) : Event
    data class RelicStirred(val seat: Seat, val ref: CardRef) : Event
    data class UnitArrived(val unitId: Int) : Event
    data class UnitShifted(val unitId: Int, val from: Slot) : Event
    data class AssaultDeclared(val seat: Seat, val attackers: List<Int>) : Event
    data class GuardsMoved(val guards: Map<Int, Int>) : Event
    /** [defenderId] is null when the blow lands on the Keep. */
    data class Clash(val attackerId: Int, val defenderId: Int?) : Event
    data class AttackHalted(val attackerId: Int) : Event
    data class UnitDamaged(val unitId: Int, val amount: Int, val flourish: Flourish) : Event
    data class UnitMended(val unitId: Int, val amount: Int) : Event
    data class UnitFrosted(val unitId: Int) : Event
    data class UnitStrengthened(val unitId: Int, val might: Int, val vigor: Int) : Event
    data class UnitFell(val unit: UnitState) : Event
    data class UnitReturned(val unit: UnitState) : Event
    data class KeepDamaged(val seat: Seat, val amount: Int, val flourish: Flourish) : Event
    data class KeepHealed(val seat: Seat, val amount: Int) : Event
    data class MatchEnded(val winner: Seat, val ending: Ending) : Event
}

/** An event together with the state immediately after it, so a client can show every beat truthfully. */
data class Beat(val event: Event, val state: MatchState)

data class Outcome(val state: MatchState, val beats: List<Beat>)

class IllegalMove(message: String) : IllegalArgumentException(message)
