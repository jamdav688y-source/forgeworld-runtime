package com.forgeworld.siege.engine

/** The sworn powers a card can belong to. A deck may mix at most two, plus any [UNSWORN]. */
enum class Allegiance(val title: String) {
    HEARTH("Hearthsworn"),
    RIME("Rimebound"),
    DEEP("Deepfjord"),
    UNSWORN("Unsworn"),
}

enum class CardKind(val title: String) {
    UNIT("Unit"),
    /** Cast only during your own Muster. */
    RITE("Rite"),
    /** Cast whenever you are given the chance to answer. */
    REACTION("Reaction"),
    /** Stays beside the Keep for the rest of the battle. */
    RELIC("Relic"),
}

enum class Keyword(val title: String, val reminder: String) {
    VOLLEY("Volley", "Can attack from the rear rank without being struck back, and can intercept Soar."),
    SOAR("Soar", "Flies over the lane to strike the Keep. Only Soar or Volley units can intercept it."),
    SWIFT("Swift", "Can attack or shift the turn it arrives."),
    VIGIL("Vigil", "Attacking does not exhaust it."),
    BREACH("Breach", "Damage beyond what kills a unit carries through to the Keep."),
    IRONCLAD("Ironclad", "Takes 1 less damage from every source."),
    FROSTBITE("Frostbite", "Units it damages gain 1 Frost."),
    LIFEHEARTH("Lifehearth", "Damage it deals also heals your Keep."),
}

/** What a player must point at when playing a card. */
enum class TargetSpec {
    NONE,
    ENEMY_UNIT,
    ALLY_UNIT,
    ANY_UNIT,
    ENEMY_UNIT_OR_KEEP,
    FROZEN_ENEMY,
    /** The enemy card currently waiting to resolve. */
    PENDING_CARD,
}

/** Which units an effect touches once it resolves. */
enum class Scope { CHOSEN, SELF, ALL_ENEMIES, ALL_ALLIES, CHOSEN_LANE_ENEMIES }

sealed interface Effect {
    data class Damage(val amount: Int, val scope: Scope) : Effect
    data class DamageKeep(val amount: Int) : Effect
    data class HealKeep(val amount: Int) : Effect
    data class MendUnits(val amount: Int, val scope: Scope) : Effect
    data class Frost(val amount: Int, val scope: Scope) : Effect
    data class Strengthen(
        val might: Int,
        val vigor: Int,
        val scope: Scope,
        val untilEndOfTurn: Boolean,
        val keyword: Keyword? = null,
    ) : Effect
    data class Draw(val count: Int) : Effect
    data class GainEmbers(val count: Int) : Effect
    data class RaiseHearth(val count: Int) : Effect
    data class Summon(val cardId: String, val count: Int) : Effect
    data class Destroy(val scope: Scope) : Effect
    data class ReturnToHand(val scope: Scope) : Effect
    data object Unmake : Effect
    /** Extra effects that apply while at least [ashes] cards rest in your Ashes. */
    data class Remember(val ashes: Int, val effects: List<Effect>) : Effect
}

enum class Moment { ARRIVE, FALL, DAWN, ASSAULT, SPELL_CAST, STOKE }

data class Trigger(val moment: Moment, val effects: List<Effect>)

/** Visual family of a card's animation. The engine never reads it; it only travels with the card. */
enum class Flourish { FIRE, FROST, TIDE, STEEL, LIGHT, SHADOW }

data class Card(
    val id: String,
    val name: String,
    val allegiance: Allegiance,
    val kind: CardKind,
    val cost: Int,
    val might: Int = 0,
    val vigor: Int = 0,
    val keywords: Set<Keyword> = emptySet(),
    val target: TargetSpec = TargetSpec.NONE,
    /** Effects when a Rite or Reaction resolves. */
    val effects: List<Effect> = emptyList(),
    /** Abilities of Units and Relics. */
    val triggers: List<Trigger> = emptyList(),
    /** Might granted to other allies sharing this unit's lane. */
    val laneMight: Int = 0,
    val legendary: Boolean = false,
    val token: Boolean = false,
    val flourish: Flourish = Flourish.STEEL,
    val lore: String = "",
) {
    val isSpell get() = kind == CardKind.RITE || kind == CardKind.REACTION
    val maxCopies get() = if (legendary) 1 else 3

    /** Rules text is generated from the same data the engine executes, so the two cannot drift. */
    val rulesText: String by lazy { RulesText.describe(this) }
}

object RulesText {
    fun describe(card: Card): String = buildList {
        if (card.keywords.isNotEmpty()) add(card.keywords.joinToString(", ") { it.title } + ".")
        if (card.laneMight > 0) add("Other allies in this lane have +${card.laneMight} Might.")
        if (card.effects.isNotEmpty()) add(sentence(card.effects, card))
        card.triggers.forEach { add("${moment(it.moment)}: ${sentence(it.effects, card)}") }
    }.joinToString("\n")

    private fun moment(m: Moment) = when (m) {
        Moment.ARRIVE -> "Arrive"
        Moment.FALL -> "Fall"
        Moment.DAWN -> "Dawn"
        Moment.ASSAULT -> "Assault"
        Moment.SPELL_CAST -> "When you cast a Rite or Reaction"
        Moment.STOKE -> "When you Stoke"
    }

    private fun sentence(effects: List<Effect>, card: Card): String =
        effects.withIndex().joinToString(" ") { (i, e) ->
            val text = phrase(e, card).replaceFirstChar(Char::uppercase)
            // "Deal 2 damage to target enemy unit. Put 1 Frost on it." rather than naming the target twice.
            val again = who(Scope.CHOSEN, card.target)
            (if (i > 0) text.replace(again, "it") else text) + if (e is Effect.Remember) "" else "."
        }

    private fun who(scope: Scope, target: TargetSpec) = when (scope) {
        Scope.SELF -> "this unit"
        Scope.ALL_ENEMIES -> "every enemy unit"
        Scope.ALL_ALLIES -> "all your units"
        Scope.CHOSEN_LANE_ENEMIES -> "every enemy in the target's lane"
        Scope.CHOSEN -> when (target) {
            TargetSpec.ENEMY_UNIT -> "target enemy unit"
            TargetSpec.ALLY_UNIT -> "target ally"
            TargetSpec.ENEMY_UNIT_OR_KEEP -> "target enemy unit or the enemy Keep"
            TargetSpec.FROZEN_ENEMY -> "target frozen enemy"
            else -> "target unit"
        }
    }

    private fun phrase(e: Effect, card: Card): String {
        val t = card.target
        return when (e) {
            is Effect.Damage -> "deal ${e.amount} damage to ${who(e.scope, t)}"
            is Effect.DamageKeep -> "deal ${e.amount} damage to the enemy Keep"
            is Effect.HealKeep -> "heal your Keep ${e.amount}"
            is Effect.MendUnits -> "mend ${e.amount} damage from ${who(e.scope, t)}"
            is Effect.Frost -> "put ${e.amount} Frost on ${who(e.scope, t)}"
            is Effect.Strengthen -> {
                val plural = e.scope == Scope.ALL_ALLIES
                val verb = if (plural) "gain" else "gains"
                val stats = if (e.might != 0 || e.vigor != 0) "+${e.might}/+${e.vigor}" else null
                val what = listOfNotNull(stats, e.keyword?.title).joinToString(" and ")
                "${who(e.scope, t)} $verb $what" + if (e.untilEndOfTurn) " this turn" else ""
            }
            is Effect.Draw -> "draw ${if (e.count == 1) "a card" else "${e.count} cards"}"
            is Effect.GainEmbers -> "gain ${e.count} Ember${if (e.count == 1) "" else "s"}"
            is Effect.RaiseHearth -> "raise your Hearth by ${e.count}"
            is Effect.Summon -> CardLibrary[e.cardId].let { "call ${e.count} ${it.might}/${it.vigor} ${it.name}${if (e.count == 1) "" else "s"}" }
            is Effect.Destroy -> "destroy ${who(e.scope, t)}"
            is Effect.ReturnToHand -> "return ${who(e.scope, t)} to its owner's hand"
            Effect.Unmake -> "unmake the enemy card being played"
            is Effect.Remember -> "Remember ${e.ashes}: ${sentence(e.effects, card)}"
        }
    }
}
