package com.forgeworld.siege.engine

import com.forgeworld.siege.engine.Allegiance.*
import com.forgeworld.siege.engine.CardKind.*
import com.forgeworld.siege.engine.Effect.*
import com.forgeworld.siege.engine.Keyword.*

/** Every card in the prototype. Adding a card means adding data here; no engine or UI change is needed. */
object CardLibrary {

    /** Stand-in for a card whose identity a player is not allowed to know. */
    const val VEILED = "veiled"

    private fun on(moment: Moment, vararg effects: Effect) = Trigger(moment, effects.toList())

    private val hearth = listOf(
        Card("lantern_watch", "Lantern Watch", HEARTH, UNIT, 1, 1, 2, setOf(VIGIL), flourish = Flourish.LIGHT,
            lore = "Forty lamps on the wall. Forty names in the ledger."),
        Card("hearthkeeper", "Undercroft Hearthkeeper", HEARTH, UNIT, 2, 1, 3, triggers = listOf(on(Moment.DAWN, HealKeep(1))),
            flourish = Flourish.LIGHT, lore = "She has not let it go out since her mother handed her the poker."),
        Card("causeway_pike", "Causeway Pike", HEARTH, UNIT, 2, 2, 4, lore = "Plant the butt in the ice. Let them do the running."),
        Card("ember_archer", "Ember Archer", HEARTH, UNIT, 3, 2, 2, setOf(VOLLEY), TargetSpec.ENEMY_UNIT,
            triggers = listOf(on(Moment.ARRIVE, Damage(1, Scope.CHOSEN))), flourish = Flourish.FIRE,
            lore = "Pitch, tow, one breath out."),
        Card("bell_ringer", "Ringer of the Drowned Bell", HEARTH, UNIT, 3, 1, 4, laneMight = 1, flourish = Flourish.LIGHT,
            lore = "They hauled it up from the harbour floor. It still rings wet."),
        Card("forgesworn", "Forgesworn Knight", HEARTH, UNIT, 4, 3, 4, setOf(IRONCLAD),
            lore = "The armour went on hot. It has not come off."),
        Card("cinder_griffin", "Cinder Griffin", HEARTH, UNIT, 5, 3, 3, setOf(SOAR, SWIFT), flourish = Flourish.FIRE,
            lore = "Nests in the chimney-stacks. Hunts by its own light."),
        Card("isolde", "Isolde Varr, Wall-Captain", HEARTH, UNIT, 6, 4, 5, setOf(VIGIL), legendary = true,
            triggers = listOf(on(Moment.ASSAULT, Strengthen(1, 0, Scope.ALL_ALLIES, untilEndOfTurn = true))),
            flourish = Flourish.LIGHT, lore = "\"The gate is behind us. So we go forward.\""),
        Card("flare_shot", "Flare Shot", HEARTH, REACTION, 1, target = TargetSpec.ANY_UNIT,
            effects = listOf(Damage(2, Scope.CHOSEN)), flourish = Flourish.FIRE, lore = "Now everyone can see it."),
        Card("hold_the_wall", "Hold the Wall", HEARTH, REACTION, 2, target = TargetSpec.ALLY_UNIT,
            effects = listOf(Strengthen(1, 3, Scope.CHOSEN, untilEndOfTurn = true, keyword = IRONCLAD)),
            lore = "Shoulder to stone."),
        Card("winter_stores", "Winter Stores", HEARTH, RITE, 3,
            effects = listOf(Draw(2), Remember(6, listOf(GainEmbers(2)))), flourish = Flourish.LIGHT,
            lore = "Counted twice, shared once."),
        Card("boiling_pitch", "Boiling Pitch", HEARTH, RITE, 4, target = TargetSpec.ENEMY_UNIT,
            effects = listOf(Damage(3, Scope.CHOSEN_LANE_ENEMIES)), flourish = Flourish.FIRE,
            lore = "The gatehouse has one argument and it is persuasive."),
        Card("hearthfall", "Hearthfall", HEARTH, RITE, 6, target = TargetSpec.ENEMY_UNIT_OR_KEEP,
            effects = listOf(Damage(6, Scope.CHOSEN)), flourish = Flourish.FIRE,
            lore = "They burned the great hall to do it."),
        Card("last_brazier", "The Last Brazier", HEARTH, RELIC, 3, triggers = listOf(on(Moment.DAWN, DamageKeep(1))),
            flourish = Flourish.FIRE, lore = "Winter leans away from it."),
    )

    private val rime = listOf(
        Card("rime_thrall", "Rime Thrall", RIME, UNIT, 1, 2, 1, flourish = Flourish.FROST,
            lore = "It remembers how to walk. That is enough."),
        Card("ice_hound", "Floe Hound", RIME, UNIT, 2, 2, 2, setOf(SWIFT), flourish = Flourish.FROST,
            lore = "You hear the claws first."),
        Card("pale_chorister", "Pale Chorister", RIME, UNIT, 3, 2, 3, target = TargetSpec.ENEMY_UNIT,
            triggers = listOf(on(Moment.ARRIVE, Frost(1, Scope.CHOSEN))), flourish = Flourish.FROST,
            lore = "One held note, and the river stopped."),
        Card("frostweaver", "Hoarfrost Weaver", RIME, UNIT, 3, 2, 3, setOf(VOLLEY, FROSTBITE), flourish = Flourish.FROST,
            lore = "Her thread is breath. Yours, mostly."),
        Card("sleet_wraith", "Sleet Wraith", RIME, UNIT, 3, 2, 3, setOf(SOAR), flourish = Flourish.SHADOW,
            lore = "The part of the storm that looks back."),
        Card("glacier_ram", "Glacier Ram", RIME, UNIT, 4, 4, 4, setOf(BREACH), flourish = Flourish.FROST,
            lore = "Bred for one gate."),
        Card("icebound_giant", "Icebound Giant", RIME, UNIT, 6, 6, 6, setOf(BREACH), flourish = Flourish.FROST,
            lore = "The hill stood up."),
        Card("crystal_warden", "The Crystal Warden", RIME, UNIT, 7, 5, 7, setOf(IRONCLAD), legendary = true,
            triggers = listOf(on(Moment.ARRIVE, Frost(1, Scope.ALL_ENEMIES))), flourish = Flourish.FROST,
            lore = "Struck down once in the northern ruins. The ruins put it back together."),
        Card("black_ice", "Black Ice", RIME, REACTION, 2, target = TargetSpec.ANY_UNIT,
            effects = listOf(Frost(1, Scope.CHOSEN), Draw(1)), flourish = Flourish.FROST,
            lore = "The road was there a moment ago."),
        Card("smother", "Smother", RIME, REACTION, 3, target = TargetSpec.PENDING_CARD, effects = listOf(Unmake),
            flourish = Flourish.SHADOW, lore = "Snow does not argue. It covers."),
        Card("shatter", "Shatter", RIME, RITE, 2, target = TargetSpec.FROZEN_ENEMY,
            effects = listOf(Destroy(Scope.CHOSEN)), flourish = Flourish.FROST, lore = "Tap here."),
        Card("rimewind", "Rimewind", RIME, RITE, 3, target = TargetSpec.ENEMY_UNIT,
            effects = listOf(Damage(2, Scope.CHOSEN), Frost(1, Scope.CHOSEN)), flourish = Flourish.FROST,
            lore = "It comes in under the door."),
        Card("whiteout", "Whiteout", RIME, RITE, 5,
            effects = listOf(Damage(1, Scope.ALL_ENEMIES), Frost(1, Scope.ALL_ENEMIES)), flourish = Flourish.FROST,
            lore = "No sky, no ground, no wall."),
        Card("first_winter", "Shard of the First Winter", RIME, RELIC, 3,
            triggers = listOf(on(Moment.SPELL_CAST, DamageKeep(1))), flourish = Flourish.FROST,
            lore = "It is still falling, very slowly."),
    )

    private val deep = listOf(
        Card("selkie_runner", "Selkie Runner", DEEP, UNIT, 1, 1, 1, setOf(SWIFT), triggers = listOf(on(Moment.FALL, Draw(1))),
            flourish = Flourish.TIDE, lore = "Leaves the coat, keeps the message."),
        Card("tidepool_oracle", "Tidepool Oracle", DEEP, UNIT, 2, 1, 2, triggers = listOf(on(Moment.ARRIVE, Draw(1))),
            flourish = Flourish.TIDE, lore = "Reads what the sea leaves behind."),
        Card("kelpmantle", "Kelpmantle Reaver", DEEP, UNIT, 2, 3, 3, flourish = Flourish.TIDE,
            lore = "Smells of low tide and bad intentions."),
        Card("storm_petrel", "Storm Petrel", DEEP, UNIT, 2, 2, 2, setOf(SOAR), flourish = Flourish.TIDE,
            lore = "Sailors count them. Odd is bad."),
        Card("drowned_helmsman", "Drowned Helmsman", DEEP, UNIT, 4, 3, 4,
            triggers = listOf(on(Moment.ARRIVE, Remember(6, listOf(Strengthen(2, 2, Scope.SELF, false))))),
            flourish = Flourish.TIDE, lore = "Still steering. The ship went down in spring."),
        Card("tidemother", "Antlered Tidemother", DEEP, UNIT, 5, 4, 5, setOf(LIFEHEARTH),
            triggers = listOf(on(Moment.DAWN, MendUnits(1, Scope.ALL_ALLIES))), flourish = Flourish.TIDE,
            lore = "Where she stands, the ice goes thin."),
        Card("fjord_serpent", "Fjord Serpent", DEEP, UNIT, 5, 5, 5, setOf(BREACH), flourish = Flourish.TIDE,
            lore = "Three humps in the water. Then none."),
        Card("leviathan", "Old Sound, the Leviathan", DEEP, UNIT, 8, 8, 8, setOf(BREACH), TargetSpec.ENEMY_UNIT,
            triggers = listOf(on(Moment.ARRIVE, ReturnToHand(Scope.CHOSEN))), legendary = true, flourish = Flourish.TIDE,
            lore = "The fjord is not deep. That was its back."),
        Card("undertow", "Undertow", DEEP, REACTION, 2, target = TargetSpec.ANY_UNIT,
            effects = listOf(ReturnToHand(Scope.CHOSEN)), flourish = Flourish.TIDE, lore = "Do not swim against it."),
        Card("memory_of_salt", "Memory of Salt", DEEP, RITE, 2, target = TargetSpec.ALLY_UNIT,
            effects = listOf(Strengthen(2, 2, Scope.CHOSEN, false), Remember(6, listOf(Draw(1)))),
            flourish = Flourish.TIDE, lore = "The drowned lend what they no longer need."),
        Card("call_the_drowned", "Call the Drowned", DEEP, RITE, 3, effects = listOf(Summon("drowned_sailor", 2)),
            flourish = Flourish.TIDE, lore = "Roll call, below the ice."),
        Card("spring_tide", "Spring Tide", DEEP, RITE, 4, effects = listOf(RaiseHearth(1), HealKeep(4), Draw(1)),
            flourish = Flourish.TIDE, lore = "It always comes back. Hold until then."),
        Card("whalebone_idol", "Whalebone Idol", DEEP, RELIC, 2, triggers = listOf(on(Moment.STOKE, HealKeep(2))),
            flourish = Flourish.TIDE, lore = "Feed the fire, thank the whale."),
        Card("drowned_sailor", "Drowned Sailor", DEEP, UNIT, 0, 2, 2, token = true, flourish = Flourish.TIDE,
            lore = "Present."),
    )

    private val unsworn = listOf(
        Card("raven_courier", "Raven Courier", UNSWORN, UNIT, 3, 1, 1, setOf(SOAR), triggers = listOf(on(Moment.ARRIVE, Draw(1))),
            flourish = Flourish.SHADOW, lore = "Paid by the letter."),
        Card("sellsword", "Roadworn Sellsword", UNSWORN, UNIT, 3, 3, 3, lore = "Has stood on both sides of this wall."),
        Card("ruin_golem", "Ruin Golem", UNSWORN, UNIT, 5, 4, 6, lore = "Half a chapel, walking."),
        Card("field_dressing", "Field Dressing", UNSWORN, REACTION, 2, effects = listOf(HealKeep(3), Draw(1)),
            flourish = Flourish.LIGHT, lore = "Tear the banner. We have another."),
    )

    private val veiled = Card(VEILED, "Unknown", UNSWORN, RELIC, 99, token = true)

    private val byId: Map<String, Card> = (hearth + rime + deep + unsworn + veiled).associateBy { it.id }

    /** Cards a player may put in a deck, in browsing order. */
    val collectible: List<Card> =
        (hearth + rime + deep + unsworn).filterNot { it.token }.sortedWith(compareBy({ it.allegiance }, { it.cost }, { it.name }))

    operator fun get(id: String): Card = byId[id] ?: error("Unknown card id: $id")
    fun find(id: String): Card? = byId[id]
}
