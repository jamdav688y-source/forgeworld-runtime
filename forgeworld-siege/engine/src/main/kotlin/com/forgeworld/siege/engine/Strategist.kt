package com.forgeworld.siege.engine

import kotlin.random.Random

/** Chooses actions for a seat. It is only ever shown what that seat may legally know. */
interface Strategist {
    fun choose(view: MatchState): Action
}

enum class Difficulty(val title: String, val blurb: String, val depth: Int, val width: Int, val doubt: Double) {
    SKIRMISH("Skirmish", "The Host attacks on instinct.", 1, 1, 4.0),
    SIEGE("Siege", "The Host plans its whole turn.", 4, 4, 0.0),
}

/**
 * Plans a turn with a small beam search over the real rules engine, so every rule and card the
 * engine gains is understood by the opponent without extra work here.
 */
class BeamStrategist(private val difficulty: Difficulty = Difficulty.SIEGE, seed: Long = 7) : Strategist {
    private val rng = Random(seed)

    override fun choose(view: MatchState): Action {
        val me = requireNotNull(view.decider) { "No decision is pending" }
        val s = view.seenBy(me)
        return when {
            s.pending.isNotEmpty() -> bestAnswer(s, me, Action.Pass)
            s.phase == Phase.MULLIGAN -> Action.Mulligan(s[me].hand.filter { it.card.cost >= 5 }.map { it.id }.toSet())
            s.phase == Phase.INTERCEPT -> bestAnswer(s, me, Action.Intercept(guardsFor(s, me)))
            s.phase == Phase.PRESS -> bestAnswer(s, me, Action.Pass)
            else -> planTurn(s, me)
        }
    }

    private fun bestAnswer(s: MatchState, me: Seat, fallback: Action): Action {
        var best = fallback
        var bestScore = score(settle(step(s, fallback), me), me)
        for (ref in s[me].hand.distinctBy { it.cardId }) for (play in Rules.playsFor(s, me, ref)) {
            val score = score(settle(step(s, play), me), me) - 0.5 + doubt()
            if (score > bestScore) { best = play; bestScore = score }
        }
        return best
    }

    private class Node(val state: MatchState, val first: Action?, val score: Double)

    private fun planTurn(s: MatchState, me: Seat): Action {
        var best = Node(s, null, score(s, me))
        var frontier = listOf(best)
        repeat(difficulty.depth) {
            val next = frontier.flatMap { node ->
                expand(node.state, me).map { (action, after) -> Node(after, node.first ?: action, score(after, me) + doubt()) }
            }.sortedByDescending { it.score }
            // Different orders of the same moves reach the same place; keep one of each.
            frontier = next.distinctBy { it.score }.take(difficulty.width)
            val top = frontier.firstOrNull() ?: return best.first ?: Action.EndTurn
            if (top.score > best.score + 0.01) best = top
            if (best.state.phase == Phase.FINISHED) return best.first!!
        }
        return best.first ?: Action.EndTurn
    }

    private fun expand(s: MatchState, me: Seat): List<Pair<Action, MatchState>> {
        if (s.decider != me || s.phase != Phase.MUSTER) return emptyList()
        val out = ArrayList<Pair<Action, MatchState>>()
        fun consider(a: Action) { out += a to settle(step(s, a), me) }

        val hand = s[me].hand.filter { it.cardId != CardLibrary.VEILED }.distinctBy { it.cardId }
        if (Rules.whyNot(s, Action.Stoke(hand.firstOrNull()?.id ?: -1)) == null) hand.forEach { consider(Action.Stoke(it.id)) }
        for (ref in hand) {
            val plays = Rules.playsFor(s, me, ref)
            if (plays.isEmpty()) continue
            // Settle the target first, then the position: the two choices rarely depend on each other.
            val slot = plays.first().slot
            val target = plays.filter { it.slot == slot }.maxBy { score(settle(step(s, it), me), me) }.target
            plays.filter { it.target == target }.forEach(::consider)
        }
        for (u in s.unitsOf(me)) for (slot in Slot.all) {
            val shift = Action.Shift(u.id, slot)
            if (Rules.whyNot(s, shift) == null) consider(shift)
        }
        bestAssault(s, me)?.let { consider(it) }
        return out
    }

    /** Grow an attacking party one unit at a time for as long as the best defence still loses ground. */
    private fun bestAssault(s: MatchState, me: Seat): Action.DeclareAssault? {
        if (s[me].assaulted) return null
        val ready = Rules.readyAttackers(s, me).map { it.id }.toMutableList()
        fun worth(ids: List<Int>) = score(settle(step(s, Action.DeclareAssault(ids)), me), me)
        var party = emptyList<Int>()
        var best = score(s, me)
        val everyone = ready.toList()
        if (everyone.isEmpty()) return null
        while (ready.isNotEmpty()) {
            val (id, value) = ready.map { it to worth(party + it) }.maxBy { it.second }
            if (value <= best) break
            best = value
            party = party + id
            ready -= id
        }
        if (everyone.size > 1 && worth(everyone) > best) party = everyone
        return party.takeIf { it.isNotEmpty() }?.let(Action::DeclareAssault)
    }

    private fun guardsFor(s: MatchState, seat: Seat): Map<Int, Int> {
        fun worth(g: Map<Int, Int>): Double {
            var after = step(s, Action.Intercept(g))
            while (after.phase == Phase.PRESS) after = step(after, Action.Pass)
            return score(after, seat)
        }
        var guards = emptyMap<Int, Int>()
        var best = worth(guards)
        val attackers = s.assault!!.attackers.mapNotNull(s::unit).sortedByDescending { s.mightOf(it) }
        for (a in attackers) {
            val options = s.unitsOf(seat).filter { it.id !in guards.values && Rules.canIntercept(it, a) }
            val pick = options.map { guards + (a.id to it.id) }.map { it to worth(it) }.maxByOrNull { it.second } ?: continue
            if (pick.second > best) { guards = pick.first; best = pick.second }
        }
        return guards
    }

    private fun step(s: MatchState, a: Action) = Rules.apply(s, a, record = false).state

    /** Play out anything in flight, assuming sensible intercepts and no surprises. */
    private fun settle(start: MatchState, me: Seat): MatchState {
        var s = start
        while (s.phase != Phase.FINISHED) {
            s = when {
                s.pending.isNotEmpty() || s.phase == Phase.PRESS -> step(s, Action.Pass)
                s.phase == Phase.INTERCEPT -> step(s, Action.Intercept(guardsFor(s, s.decider!!)))
                else -> return s
            }
        }
        return s
    }

    private fun doubt() = if (difficulty.doubt == 0.0) 0.0 else rng.nextDouble(-difficulty.doubt, difficulty.doubt)

    private fun score(s: MatchState, me: Seat): Double {
        s.winner?.let { return if (it == me) 1e6 else -1e6 }
        return standing(s, me) - standing(s, me.other) - danger(s, me) + 0.4 * danger(s, me.other)
    }

    private fun standing(s: MatchState, seat: Seat): Double {
        val side = s[seat]
        var v = side.keep * 1.1 - (8 - side.keep).coerceAtLeast(0) * 1.6
        v += minOf(side.hearth, 7) * 2.6 + (side.hearth - 7).coerceAtLeast(0) * 0.8
        v += side.hand.sumOf { holdValue(it.card, side.hearth) } + side.relics.size * 4.5
        v += minOf(side.embers, Rules.BANK_LIMIT) * 0.25
        for (u in s.unitsOf(seat)) v += unitValue(s, u)
        return v
    }

    private fun holdValue(card: Card, hearth: Int): Double = when {
        card.id == CardLibrary.VEILED -> 2.2
        card.cost > hearth + 3 -> 1.4
        else -> 1.9 + 0.12 * card.cost
    }

    private fun unitValue(s: MatchState, u: UnitState): Double {
        var v = 1.0 + s.mightOf(u) * 1.5 + u.vigor * 1.0 + u.card.laneMight * 1.3
        for (k in u.card.keywords) v += KEYWORD_WORTH.getValue(k)
        if (u.card.triggers.any { it.moment == Moment.DAWN || it.moment == Moment.ASSAULT }) v += 1.4
        if (u.frozen) v *= 0.7
        // A melee unit stuck behind a friend contributes less.
        if (u.slot.rank == Rank.REAR && !u.has(Keyword.VOLLEY) && !u.has(Keyword.SOAR) && s.at(u.owner, Slot(u.slot.lane, Rank.FRONT)) != null) v -= 0.8
        if (u.slot.rank == Rank.FRONT && u.has(Keyword.VOLLEY)) v -= 0.6
        return v
    }

    /** How exposed [seat]'s Keep is to an all-out assault next turn. */
    private fun danger(s: MatchState, seat: Seat): Double {
        val foes = s.unitsOf(seat.other).filter { !it.frozen || s.active == seat.other }
        val guards = s.unitsOf(seat).count { !it.exhausted && !it.frozen }
        val open = foes.filter { Rules.defenderOf(s, it, emptyMap()) == null }.map { s.mightOf(it) }.sortedDescending()
        val through = open.drop(guards / 2).sum()
        return when {
            through >= s[seat].keep -> 30.0
            else -> through * 0.45
        }
    }

    private companion object {
        val KEYWORD_WORTH = mapOf(
            Keyword.VOLLEY to 1.2, Keyword.SOAR to 1.8, Keyword.SWIFT to 0.2, Keyword.VIGIL to 0.8,
            Keyword.BREACH to 1.0, Keyword.IRONCLAD to 1.8, Keyword.FROSTBITE to 1.4, Keyword.LIFEHEARTH to 1.4,
        )
    }
}
