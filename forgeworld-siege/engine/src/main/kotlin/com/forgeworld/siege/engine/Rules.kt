package com.forgeworld.siege.engine

import kotlin.math.abs
import kotlin.math.min
import kotlin.random.Random

/**
 * The rules of the siege as pure functions: (state, action) -> outcome.
 * Nothing here knows about Android, time, threads or rendering.
 */
object Rules {
    const val OPENING_HAND = 5
    /** Moving second is a disadvantage, so the second seat starts with one more card and banked Embers. */
    const val SECOND_SEAT_EXTRA = 1
    const val SECOND_SEAT_EMBERS = 2
    const val DRAW_PER_DAWN = 2
    const val HAND_LIMIT = 9
    const val HEARTH_LIMIT = 10
    /** Unspent Embers that survive into your next turn. */
    const val BANK_LIMIT = 2
    const val SHIFT_COST = 1
    const val RELIC_LIMIT = 3

    fun newMatch(encounter: Encounter, deckOne: Deck, deckTwo: Deck, seed: Long): MatchState {
        require(deckOne.isLegal) { "Seat one: ${deckOne.problems()}" }
        require(deckTwo.isLegal) { "Seat two: ${deckTwo.problems()}" }
        val rng = Random(seed)
        var id = 1
        fun seat(deck: Deck, handSize: Int): SeatState {
            val cards = deck.toList().shuffled(rng).map { CardRef(id++, it) }
            return SeatState(encounter.keepStrength, deck = cards.drop(handSize), hand = cards.take(handSize))
        }
        val one = seat(deckOne, OPENING_HAND)
        val two = seat(deckTwo, OPENING_HAND + SECOND_SEAT_EXTRA).copy(embers = SECOND_SEAT_EMBERS)
        return MatchState(encounter.id, one = one, two = two, nextId = id)
    }

    fun apply(state: MatchState, action: Action, record: Boolean = true): Outcome {
        whyNot(state, action)?.let { throw IllegalMove(it) }
        return Resolver(state, record).run(action)
    }

    // ---- Legality -------------------------------------------------------------------------------

    /** A player-readable reason [action] is not allowed now, or null when it is legal. */
    fun whyNot(s: MatchState, action: Action): String? {
        val seat = s.decider ?: return "The battle is over"
        val me = s[seat]
        val quietMuster = s.phase == Phase.MUSTER && s.pending.isEmpty()
        return when (action) {
            is Action.Concede -> null
            is Action.Mulligan -> when {
                s.phase != Phase.MULLIGAN -> "The opening hand is already set"
                !me.hand.map { it.id }.containsAll(action.cardIds) -> "Those cards are not in hand"
                else -> null
            }
            is Action.Stoke -> when {
                !quietMuster -> "Stoke during your own Muster"
                me.stoked -> "You have already stoked this turn"
                me.hearth >= HEARTH_LIMIT -> "The Hearth can burn no higher"
                me.hand.none { it.id == action.cardId } -> "That card is not in hand"
                else -> null
            }
            is Action.Play -> whyNotPlay(s, seat, action)
            is Action.Shift -> {
                val u = s.unit(action.unitId)
                when {
                    !quietMuster -> "Shift units during your own Muster"
                    u == null || u.owner != seat -> "That is not your unit"
                    u.frozen -> "Frozen units cannot move"
                    u.exhausted -> "Exhausted units cannot move"
                    u.justArrived && !u.has(Keyword.SWIFT) -> "It has only just arrived"
                    u.shifted -> "It has already shifted this turn"
                    !u.slot.isBeside(action.to) -> "Shift one space at a time"
                    s.at(seat, action.to) != null -> "That space is taken"
                    me.embers < SHIFT_COST -> "Shifting costs $SHIFT_COST Ember"
                    else -> null
                }
            }
            is Action.DeclareAssault -> when {
                !quietMuster -> "Assault during your own Muster"
                me.assaulted -> "You have already assaulted this turn"
                action.attackers.isEmpty() -> "Choose at least one attacker"
                action.attackers.toSet().size != action.attackers.size -> "Each unit attacks once"
                else -> action.attackers.firstNotNullOfOrNull { id ->
                    val u = s.unit(id)
                    if (u == null || u.owner != seat) "That is not your unit" else whyNotAttack(s, u)
                }
            }
            is Action.Intercept -> {
                val assault = s.assault
                when {
                    s.phase != Phase.INTERCEPT || assault == null || s.pending.isNotEmpty() -> "There is no assault to intercept"
                    action.guards.values.toSet().size != action.guards.size -> "Each guard stops one attacker"
                    else -> action.guards.entries.firstNotNullOfOrNull { (a, g) ->
                        val attacker = s.unit(a)
                        val guard = s.unit(g)
                        if (attacker == null || guard == null || a !in assault.attackers || !canIntercept(guard, attacker))
                            "That unit cannot reach the attacker" else null
                    }
                }
            }
            Action.Pass -> if (s.pending.isNotEmpty() || s.phase == Phase.PRESS) null else "There is nothing to pass on"
            Action.EndTurn -> if (quietMuster) null else "Finish what is happening first"
        }
    }

    private fun whyNotPlay(s: MatchState, seat: Seat, action: Action.Play): String? {
        val ref = s[seat].hand.firstOrNull { it.id == action.cardId } ?: return "That card is not in hand"
        val card = ref.card
        whyNotCast(s, seat, card)?.let { return it }
        if (card.kind == CardKind.UNIT) {
            val slot = action.slot ?: return "Choose where it stands"
            if (slot !in Slot.all || s.at(seat, slot) != null) return "That space is taken"
        }
        val targets = legalTargets(s, seat, card)
        return when {
            card.target == TargetSpec.NONE || card.target == TargetSpec.PENDING_CARD ->
                if (action.target == null) null else "This card takes no target"
            // A unit may arrive with nothing for its ability to hit; a spell must have a target.
            action.target == null -> if (card.kind == CardKind.UNIT && targets.isEmpty()) null else "Choose a target"
            action.target !in targets -> "That is not a legal target"
            else -> null
        }
    }

    /** Timing, cost and target availability, before slot and target have been chosen. */
    fun whyNotCast(s: MatchState, seat: Seat, card: Card): String? = when {
        card.id == CardLibrary.VEILED -> "Unknown card"
        s.decider != seat || s.phase == Phase.MULLIGAN -> "Wait for your moment"
        card.kind != CardKind.REACTION && !(s.phase == Phase.MUSTER && s.pending.isEmpty()) -> "Only Reactions can be cast now"
        s[seat].embers < card.cost -> "Needs ${card.cost} Embers"
        card.kind == CardKind.UNIT && s.freeSlots(seat).isEmpty() -> "Your ranks are full"
        card.kind == CardKind.RELIC && s[seat].relics.size >= RELIC_LIMIT -> "The Keep holds only $RELIC_LIMIT relics"
        card.target == TargetSpec.PENDING_CARD && s.pending.lastOrNull()?.owner != seat.other -> "No enemy card to unmake"
        card.kind != CardKind.UNIT && card.target != TargetSpec.NONE && card.target != TargetSpec.PENDING_CARD &&
            legalTargets(s, seat, card).isEmpty() -> "Nothing to target"
        else -> null
    }

    fun legalTargets(s: MatchState, seat: Seat, card: Card): List<Target> {
        fun units(p: (UnitState) -> Boolean) = s.units.filter(p).map { Target.OfUnit(it.id) }
        return when (card.target) {
            TargetSpec.NONE, TargetSpec.PENDING_CARD -> emptyList()
            TargetSpec.ENEMY_UNIT -> units { it.owner != seat }
            TargetSpec.ALLY_UNIT -> units { it.owner == seat }
            TargetSpec.ANY_UNIT -> units { true }
            TargetSpec.FROZEN_ENEMY -> units { it.owner != seat && it.frozen }
            TargetSpec.ENEMY_UNIT_OR_KEEP -> units { it.owner != seat } + Target.EnemyKeep
        }
    }

    fun whyNotAttack(s: MatchState, u: UnitState): String? = when {
        u.frozen -> "It is frozen"
        u.exhausted -> "It is exhausted"
        u.justArrived && !u.has(Keyword.SWIFT) -> "It has only just arrived"
        u.slot.rank == Rank.REAR && !u.has(Keyword.VOLLEY) && !u.has(Keyword.SOAR) &&
            s.at(u.owner, Slot(u.slot.lane, Rank.FRONT)) != null -> "It is behind the front rank"
        else -> null
    }

    fun readyAttackers(s: MatchState, seat: Seat) = s.unitsOf(seat).filter { whyNotAttack(s, it) == null }

    fun canIntercept(guard: UnitState, attacker: UnitState): Boolean =
        guard.owner != attacker.owner && !guard.exhausted && !guard.frozen &&
            abs(guard.slot.lane - attacker.slot.lane) <= 1 &&
            (!attacker.has(Keyword.SOAR) || guard.has(Keyword.SOAR) || guard.has(Keyword.VOLLEY))

    /** Who [attacker] will hit as things stand. Null means the Keep. */
    fun defenderOf(s: MatchState, attacker: UnitState, guards: Map<Int, Int>): UnitState? {
        guards[attacker.id]?.let { s.unit(it) }?.let { return it }
        if (attacker.has(Keyword.SOAR)) return null
        val foe = attacker.owner.other
        return s.at(foe, Slot(attacker.slot.lane, Rank.FRONT)) ?: s.at(foe, Slot(attacker.slot.lane, Rank.REAR))
    }

    fun castableReactions(s: MatchState, seat: Seat): List<CardRef> =
        s[seat].hand.filter { it.card.kind == CardKind.REACTION && whyNotCast(s, seat, it.card) == null }

    /**
     * Every sensible play of one card. Assaults and intercepts are combinatorial, so callers
     * build those from [readyAttackers] and [canIntercept].
     */
    fun playsFor(s: MatchState, seat: Seat, ref: CardRef): List<Action.Play> {
        val card = ref.card
        if (whyNotCast(s, seat, card) != null) return emptyList()
        val slots: List<Slot?> = if (card.kind == CardKind.UNIT) s.freeSlots(seat) else listOf(null)
        val targets: List<Target?> = legalTargets(s, seat, card).ifEmpty { listOf(null) }
        return slots.flatMap { slot -> targets.map { Action.Play(ref.id, slot, it) } }
    }

    // ---- Resolution -----------------------------------------------------------------------------

    private class Resolver(var s: MatchState, val record: Boolean) {
        private val beats = ArrayList<Beat>()

        private val over get() = s.phase == Phase.FINISHED
        private fun emit(e: Event) { if (record) beats += Beat(e, s) }
        private fun seat(seat: Seat, f: (SeatState) -> SeatState) { s = s.with(seat, f(s[seat])) }
        private fun change(id: Int, f: (UnitState) -> UnitState) {
            s = s.copy(units = s.units.map { if (it.id == id) f(it) else it })
        }

        fun run(action: Action): Outcome {
            val me = s.decider!!
            when (action) {
                is Action.Concede -> finish(action.seat.other, Ending.CONCEDED)
                is Action.Mulligan -> mulligan(me, action.cardIds)
                is Action.Stoke -> stoke(me, action.cardId)
                is Action.Play -> cast(me, action)
                is Action.Shift -> {
                    val from = s.unit(action.unitId)!!.slot
                    seat(me) { it.copy(embers = it.embers - SHIFT_COST) }
                    change(action.unitId) { it.copy(slot = action.to, shifted = true) }
                    emit(Event.UnitShifted(action.unitId, from))
                }
                is Action.DeclareAssault -> declare(me, action.attackers)
                is Action.Intercept -> {
                    s = s.copy(assault = s.assault!!.copy(guards = action.guards), phase = Phase.PRESS)
                    if (action.guards.isNotEmpty()) emit(Event.GuardsMoved(action.guards))
                }
                Action.Pass -> if (s.pending.isNotEmpty()) resolveTop() else strike()
                Action.EndTurn -> endTurn()
            }
            settle()
            return Outcome(s, beats)
        }

        /** Advance past every point where the deciding player has no real choice. */
        private fun settle() {
            while (!over) {
                val waiting = s.priority
                when {
                    s.pending.isNotEmpty() && waiting != null ->
                        if (castableReactions(s, waiting).isNotEmpty()) return else resolveTop()
                    s.phase == Phase.INTERCEPT -> {
                        val foes = s.assault!!.attackers.mapNotNull(s::unit)
                        val defender = s.active.other
                        val canAct = s.unitsOf(defender).any { g -> foes.any { canIntercept(g, it) } } ||
                            castableReactions(s, defender).isNotEmpty()
                        if (canAct) return
                        s = s.copy(phase = Phase.PRESS)
                    }
                    s.phase == Phase.PRESS -> if (castableReactions(s, s.active).isNotEmpty()) return else strike()
                    else -> return
                }
            }
        }

        private fun mulligan(me: Seat, ids: Set<Int>) {
            val before = s[me]
            val back = before.hand.filter { it.id in ids }
            // Fresh cards come off the top; the returned ones go to the bottom, so none can come straight back.
            val fresh = before.deck.take(back.size)
            seat(me) {
                it.copy(hand = it.hand.filterNot { c -> c.id in ids } + fresh, deck = it.deck.drop(back.size) + back, mulliganed = true)
            }
            emit(Event.HandReforged(me, back.size))
            if (s.one.mulliganed && s.two.mulliganed) {
                s = s.copy(phase = Phase.MUSTER)
                emit(Event.ActBegan(0))
                dawn(Seat.ONE, first = true)
            }
        }

        private fun dawn(me: Seat, first: Boolean = false) {
            s = s.copy(active = me, units = s.units.map {
                if (it.owner == me) it.copy(exhausted = false, justArrived = false, shifted = false) else it
            })
            seat(me) { it.copy(embers = it.hearth + min(BANK_LIMIT, it.embers), stoked = false, assaulted = false) }
            emit(Event.DawnBroke(me, s.round))
            s.act.hazardLane?.let { lane ->
                s.unitsOf(me).filter { it.slot.lane == lane }.forEach { hurt(it.id, 1, Flourish.TIDE) }
                bury()
            }
            s[me].relics.forEach { fire(it.card, Moment.DAWN, me, null, it) }
            s.unitsOf(me).forEach { fire(it.card, Moment.DAWN, me, it.id) }
            draw(me, if (first) 1 else DRAW_PER_DAWN)
        }

        private fun endTurn() {
            val me = s.active
            s = s.copy(units = s.units.map {
                it.copy(turnMight = 0, turnVigor = 0, turnKeywords = emptySet(),
                    frost = if (it.owner == me && it.frost > 0) it.frost - 1 else it.frost)
            })
            bury()
            if (over) return
            if (me == Seat.TWO) {
                val before = s.actIndex
                s = s.copy(round = s.round + 1)
                if (s.actIndex != before) emit(Event.ActBegan(s.actIndex))
            }
            dawn(me.other)
        }

        private fun draw(me: Seat, count: Int) {
            repeat(count) {
                if (over) return
                val top = s[me].deck.firstOrNull()
                if (top == null) {
                    val bite = s[me].longCold
                    seat(me) { it.copy(longCold = bite + 1) }
                    emit(Event.LongColdBit(me, bite))
                    hurtKeep(me, bite, Flourish.FROST, Ending.LONG_COLD)
                } else {
                    val full = s[me].hand.size >= HAND_LIMIT
                    seat(me) {
                        if (full) it.copy(deck = it.deck.drop(1), ashes = it.ashes + top)
                        else it.copy(deck = it.deck.drop(1), hand = it.hand + top)
                    }
                    emit(Event.CardDrawn(me, top))
                }
            }
        }

        private fun stoke(me: Seat, cardId: Int) {
            val ref = s[me].hand.first { it.id == cardId }
            seat(me) {
                it.copy(hand = it.hand - ref, ashes = it.ashes + ref, hearth = it.hearth + 1, embers = it.embers + 1, stoked = true)
            }
            emit(Event.HearthStoked(me, ref))
            notice(me, Moment.STOKE)
        }

        private fun cast(me: Seat, a: Action.Play) {
            val ref = s[me].hand.first { it.id == a.cardId }
            seat(me) { it.copy(hand = it.hand - ref, embers = it.embers - ref.card.cost) }
            val item = PendingCard(ref, me, a.slot, a.target)
            s = s.copy(pending = s.pending + item, priority = me.other)
            emit(Event.CardCast(item))
            if (ref.card.isSpell) notice(me, Moment.SPELL_CAST)
        }

        private fun pop(): PendingCard {
            val top = s.pending.last()
            val rest = s.pending.dropLast(1)
            s = s.copy(pending = rest, priority = rest.lastOrNull()?.owner?.other)
            return top
        }

        private fun resolveTop() {
            val item = pop()
            val card = item.ref.card
            when (card.kind) {
                CardKind.UNIT -> {
                    val slot = item.slot?.takeIf { s.at(item.owner, it) == null } ?: s.freeSlots(item.owner).firstOrNull()
                    if (slot == null) {
                        seat(item.owner) { it.copy(ashes = it.ashes + item.ref) }
                        return
                    }
                    s = s.copy(units = s.units + UnitState(item.ref.id, card.id, item.owner, slot))
                    emit(Event.UnitArrived(item.ref.id))
                    fire(card, Moment.ARRIVE, item.owner, item.ref.id, target = item.target)
                }
                CardKind.RELIC -> {
                    seat(item.owner) { it.copy(relics = it.relics + item.ref) }
                    emit(Event.RelicPlaced(item.owner, item.ref))
                }
                else -> {
                    emit(Event.CardResolved(item))
                    card.effects.forEach { execute(it, card, item.owner, null, item.target) }
                    seat(item.owner) { it.copy(ashes = it.ashes + item.ref) }
                }
            }
            bury()
        }

        // Relics and units that watch for something their owner did.
        private fun notice(me: Seat, moment: Moment) {
            s[me].relics.forEach { fire(it.card, moment, me, null, it) }
            s.unitsOf(me).forEach { fire(it.card, moment, me, it.id) }
        }

        private fun fire(card: Card, moment: Moment, owner: Seat, self: Int?, relic: CardRef? = null, target: Target? = null) {
            card.triggers.forEach { t ->
                if (t.moment != moment || over) return@forEach
                if (relic != null) emit(Event.RelicStirred(owner, relic))
                t.effects.forEach { execute(it, card, owner, self, target) }
                if (moment != Moment.FALL) bury()
            }
        }

        private fun execute(e: Effect, card: Card, owner: Seat, self: Int?, target: Target?) {
            if (over) return
            val chosen = (target as? Target.OfUnit)?.unitId
            fun reach(scope: Scope): List<Int> = when (scope) {
                Scope.CHOSEN -> listOfNotNull(chosen?.let(s::unit)?.id)
                Scope.SELF -> listOfNotNull(self?.let(s::unit)?.id)
                Scope.ALL_ENEMIES -> s.unitsOf(owner.other).map { it.id }
                Scope.ALL_ALLIES -> s.unitsOf(owner).map { it.id }
                Scope.CHOSEN_LANE_ENEMIES -> chosen?.let(s::unit)?.let { c ->
                    s.unitsOf(owner.other).filter { it.slot.lane == c.slot.lane }.map { it.id }
                }.orEmpty()
            }
            when (e) {
                is Effect.Damage ->
                    if (e.scope == Scope.CHOSEN && target == Target.EnemyKeep) hurtKeep(owner.other, e.amount, card.flourish)
                    else reach(e.scope).forEach { hurt(it, e.amount, card.flourish) }
                is Effect.DamageKeep -> hurtKeep(owner.other, e.amount, card.flourish)
                is Effect.HealKeep -> healKeep(owner, e.amount)
                is Effect.MendUnits -> reach(e.scope).forEach { id ->
                    val healed = min(e.amount, s.unit(id)!!.damage)
                    if (healed > 0) {
                        change(id) { it.copy(damage = it.damage - healed) }
                        emit(Event.UnitMended(id, healed))
                    }
                }
                is Effect.Frost -> reach(e.scope).forEach { chill(it, e.amount) }
                is Effect.Strengthen -> reach(e.scope).forEach { id ->
                    change(id) {
                        val k = setOfNotNull(e.keyword)
                        if (e.untilEndOfTurn) it.copy(turnMight = it.turnMight + e.might, turnVigor = it.turnVigor + e.vigor, turnKeywords = it.turnKeywords + k)
                        else it.copy(bonusMight = it.bonusMight + e.might, bonusVigor = it.bonusVigor + e.vigor)
                    }
                    emit(Event.UnitStrengthened(id, e.might, e.vigor))
                }
                is Effect.Draw -> draw(owner, e.count)
                is Effect.GainEmbers -> {
                    seat(owner) { it.copy(embers = it.embers + e.count) }
                    emit(Event.EmbersGained(owner, e.count))
                }
                is Effect.RaiseHearth -> {
                    seat(owner) { it.copy(hearth = min(HEARTH_LIMIT, it.hearth + e.count)) }
                    emit(Event.HearthRaised(owner))
                }
                is Effect.Summon -> repeat(e.count) {
                    val slot = s.freeSlots(owner).minByOrNull { it.rank } ?: return@repeat
                    val id = s.nextId
                    s = s.copy(units = s.units + UnitState(id, e.cardId, owner, slot), nextId = id + 1)
                    emit(Event.UnitArrived(id))
                }
                is Effect.Destroy -> reach(e.scope).forEach { id -> fall(s.unit(id)!!) }
                is Effect.ReturnToHand -> reach(e.scope).forEach { id ->
                    val u = s.unit(id)!!
                    s = s.copy(units = s.units - u)
                    if (!u.card.token) seat(u.owner) {
                        val ref = CardRef(u.id, u.cardId)
                        if (it.hand.size < HAND_LIMIT) it.copy(hand = it.hand + ref) else it.copy(ashes = it.ashes + ref)
                    }
                    emit(Event.UnitReturned(u))
                }
                Effect.Unmake -> if (s.pending.lastOrNull()?.owner == owner.other) {
                    val lost = pop()
                    seat(lost.owner) { it.copy(ashes = it.ashes + lost.ref) }
                    emit(Event.CardUnmade(lost))
                }
                is Effect.Remember -> if (s[owner].ashes.size >= e.ashes) e.effects.forEach { execute(it, card, owner, self, target) }
            }
        }

        /** Returns damage left over after the unit's remaining vigor. */
        private fun hurt(id: Int, raw: Int, flourish: Flourish): Int {
            val u = s.unit(id) ?: return 0
            val amount = raw - if (u.has(Keyword.IRONCLAD)) 1 else 0
            if (amount <= 0) return 0
            change(id) { it.copy(damage = it.damage + amount) }
            emit(Event.UnitDamaged(id, amount, flourish))
            return (amount - u.vigor).coerceAtLeast(0)
        }

        private fun chill(id: Int, amount: Int) {
            change(id) { it.copy(frost = it.frost + amount) }
            emit(Event.UnitFrosted(id))
        }

        private fun hurtKeep(seat: Seat, amount: Int, flourish: Flourish, ending: Ending = Ending.KEEP_FELL) {
            if (amount <= 0 || over) return
            seat(seat) { it.copy(keep = (it.keep - amount).coerceAtLeast(0)) }
            emit(Event.KeepDamaged(seat, amount, flourish))
            if (s[seat].keep == 0) finish(seat.other, ending)
        }

        private fun healKeep(seat: Seat, amount: Int) {
            val healed = min(amount, s.encounter.keepStrength - s[seat].keep)
            if (healed <= 0) return
            seat(seat) { it.copy(keep = it.keep + healed) }
            emit(Event.KeepHealed(seat, healed))
        }

        private fun fall(u: UnitState) {
            s = s.copy(units = s.units - u)
            if (!u.card.token) seat(u.owner) { it.copy(ashes = it.ashes + CardRef(u.id, u.cardId)) }
            emit(Event.UnitFell(u))
            fire(u.card, Moment.FALL, u.owner, null)
        }

        /** Remove the dead until everyone standing is alive. */
        private fun bury() {
            while (!over) fall(s.units.firstOrNull { it.vigor <= 0 } ?: return)
        }

        private fun declare(me: Seat, attackers: List<Int>) {
            // The front rank strikes first, lane by lane.
            val order = attackers.sortedWith(compareBy({ s.unit(it)!!.slot.lane }, { s.unit(it)!!.slot.rank }))
            seat(me) { it.copy(assaulted = true) }
            s = s.copy(phase = Phase.INTERCEPT, assault = Assault(order), units = s.units.map {
                if (it.id in attackers && !it.has(Keyword.VIGIL)) it.copy(exhausted = true) else it
            })
            emit(Event.AssaultDeclared(me, order))
            order.forEach { id -> s.unit(id)?.let { fire(it.card, Moment.ASSAULT, me, id) } }
        }

        private fun strike() {
            val assault = s.assault!!
            for (id in assault.attackers) {
                if (over) return
                val a = s.unit(id) ?: continue
                if (a.frozen) {
                    emit(Event.AttackHalted(id))
                    continue
                }
                val d = defenderOf(s, a, assault.guards)
                emit(Event.Clash(id, d?.id))
                clash(a, d)
                bury()
            }
            if (!over) s = s.copy(phase = Phase.MUSTER, assault = null)
        }

        private fun clash(a: UnitState, d: UnitState?) {
            val foe = a.owner.other
            val might = s.mightOf(a)
            if (d == null) {
                hurtKeep(foe, might, a.card.flourish)
                if (a.has(Keyword.LIFEHEARTH)) healKeep(a.owner, might)
                return
            }
            val answered = !d.frozen && !(a.has(Keyword.VOLLEY) && a.slot.rank == Rank.REAR && !d.has(Keyword.VOLLEY))
            val reply = if (answered) s.mightOf(d) else 0
            val excess = hurt(d.id, might, a.card.flourish)
            hurt(a.id, reply, d.card.flourish)
            if (a.has(Keyword.FROSTBITE) && might > 0) chill(d.id, 1)
            if (d.has(Keyword.FROSTBITE) && reply > 0) chill(a.id, 1)
            if (a.has(Keyword.LIFEHEARTH)) healKeep(a.owner, might)
            if (d.has(Keyword.LIFEHEARTH)) healKeep(foe, reply)
            if (a.has(Keyword.BREACH)) hurtKeep(foe, excess, a.card.flourish)
        }

        private fun finish(winner: Seat, ending: Ending) {
            s = s.copy(phase = Phase.FINISHED, winner = winner, ending = ending, pending = emptyList(), priority = null, assault = null)
            emit(Event.MatchEnded(winner, ending))
        }
    }
}
