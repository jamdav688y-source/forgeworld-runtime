package com.forgeworld.siege.battle

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.VectorConverter
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import com.forgeworld.siege.engine.*
import com.forgeworld.siege.engine.Target // explicit, or kotlin.annotation.Target wins
import com.forgeworld.siege.ui.Hue
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

val YOU = Seat.ONE
val HOST = Seat.TWO

/** Places on screen that effects can aim at. */
sealed interface Anchor {
    data class At(val seat: Seat, val slot: Slot) : Anchor
    data class Keep(val seat: Seat) : Anchor
    data class Hearth(val seat: Seat) : Anchor
    data object Stage : Anchor
}

/** Animation state for one unit token. Values are read only in the draw phase. */
class Motion {
    val offset = Animatable(Offset.Zero, Offset.VectorConverter)
    val scale = Animatable(1f)
    val fade = Animatable(1f)
    val flash = Animatable(0f)
}

data class Spotlight(val card: Card, val owner: Seat, val unmade: Boolean = false)

sealed interface Banner {
    data class Turn(val text: String, val yours: Boolean) : Banner
    data class ActTitle(val index: Int, val act: Act) : Banner
}

/** What the player is in the middle of choosing. */
sealed interface Choice {
    data object None : Choice
    data class Holding(val ref: CardRef, val slot: Slot? = null) : Choice
}

/**
 * Runs one battle for the UI. It owns the true state, asks the AI for its moves, and plays every
 * engine beat back as animation, publishing [view] one truthful step at a time.
 */
class BattleController(
    private val scope: CoroutineScope,
    record: MatchRecord,
    private val onRecord: (MatchRecord) -> Unit = {},
    private val onEnd: (MatchState) -> Unit = {},
    private val onImpact: () -> Unit = {},
    /** Multiplies every pause. Zero plays instantly, which is how tests run. */
    private val pace: Float = 1f,
    private val thinking: CoroutineDispatcher = Dispatchers.Default,
) {
    var record = record
        private set
    private var truth = record.replay()
    private val ai: Strategist = BeamStrategist(record.difficulty, record.seed)
    private val chronicle = Chronicle(YOU)

    var view by mutableStateOf(truth); private set
    var busy by mutableStateOf(false); private set
    var spotlight by mutableStateOf<Spotlight?>(null); private set
    var banner by mutableStateOf<Banner?>(null); private set
    var choice by mutableStateOf<Choice>(Choice.None); private set
    /** Units chosen to attack. */
    var party by mutableStateOf(emptyList<Int>()); private set
    /** The last unit tapped, which can shift. */
    var focus by mutableStateOf<Int?>(null); private set
    /** Attacker to guard, while deciding intercepts. */
    var guards by mutableStateOf(emptyMap<Int, Int>()); private set
    var threat by mutableStateOf<Int?>(null); private set
    /** Decline every chance to answer until your next turn. */
    var standDown by mutableStateOf(false); private set
    var notice by mutableStateOf<String?>(null); private set
    var finished by mutableStateOf(false); private set
    val log = mutableStateListOf<String>()

    val fx = Fx()
    private val anchors = HashMap<Anchor, Rect>()
    private val motions = HashMap<Int, Motion>()
    private var hurry = false
    private var conceding = false

    val yourMove get() = !busy && !finished && view.decider == YOU

    fun motion(id: Int) = motions.getOrPut(id) { Motion() }
    fun place(anchor: Anchor, rect: Rect) { anchors[anchor] = rect }
    fun rectOf(anchor: Anchor) = anchors[anchor]
    private fun point(a: Anchor) = anchors[a]?.center ?: Offset.Zero
    private fun point(s: MatchState, unitId: Int) = s.unit(unitId)?.let { point(Anchor.At(it.owner, it.slot)) } ?: Offset.Zero

    /** Resume whatever the match is waiting for. Call once the screen is ready. */
    fun begin() {
        if (truth.phase == Phase.FINISHED) { finished = true; return }
        if (truth.decider == HOST) run(null)
        else prepareIntercept()
    }

    fun hurryUp() { if (busy) hurry = true }

    fun submit(action: Action) {
        if (busy) return
        Rules.whyNot(truth, action)?.let { say(it); return }
        run(action)
    }

    /** If the Host is mid-move, the surrender takes effect as soon as that move lands. */
    fun concede() {
        if (finished) return
        if (busy) { conceding = true; hurry = true } else run(Action.Concede(YOU))
    }

    private fun run(first: Action?) {
        busy = true
        clearChoices()
        scope.launch {
            first?.let { perform(it) }
            while (truth.phase != Phase.FINISHED) {
                if (conceding) perform(Action.Concede(YOU))
                else if (truth.decider == HOST) {
                    val seen = truth.seenBy(HOST)
                    perform(withContext(thinking) { ai.choose(seen) })
                } else if (standDown && truth.pending.isNotEmpty()) perform(Action.Pass)
                else break
            }
            hurry = false
            busy = false
            prepareIntercept()
        }
    }

    private suspend fun perform(action: Action) {
        val out = Rules.apply(truth, action)
        truth = out.state
        record = record.copy(actions = record.actions + action)
        if (truth.phase != Phase.FINISHED) onRecord(record)
        for (beat in out.beats) {
            chronicle.tell(beat)?.let { log += it; if (log.size > 80) log.removeAt(0) }
            play(beat)
        }
        view = truth
        if (truth.pending.isEmpty()) spotlight = null
        if (truth.phase == Phase.FINISHED && !finished) {
            onEnd(truth)
            pause(900)
            finished = true
        }
    }

    // ---- Player input --------------------------------------------------------------------------

    private fun say(text: String) { notice = text }

    private fun clearChoices() {
        choice = Choice.None; party = emptyList(); focus = null; guards = emptyMap(); threat = null; notice = null
    }

    fun cancel() = clearChoices().also { prepareIntercept() }

    private fun prepareIntercept() {
        if (view.phase == Phase.INTERCEPT && view.decider == YOU && view.pending.isEmpty()) {
            threat = view.assault!!.attackers.firstOrNull { a -> guardsAgainst(a).isNotEmpty() }
        }
    }

    fun guardsAgainst(attacker: Int): List<UnitState> {
        val a = view.unit(attacker) ?: return emptyList()
        return view.unitsOf(YOU).filter { Rules.canIntercept(it, a) }
    }

    fun toggleStandDown() {
        standDown = !standDown
        if (standDown && yourMove && view.pending.isNotEmpty()) submit(Action.Pass)
    }

    fun tapCard(ref: CardRef) {
        if (busy) { hurryUp(); return }
        notice = null
        party = emptyList(); focus = null
        val held = choice as? Choice.Holding
        choice = if (held?.ref == ref) Choice.None else Choice.Holding(ref)
        if (choice is Choice.Holding && yourMove) Rules.whyNotCast(view, YOU, ref.card)?.let(::say)
    }

    /** Everything the current choice could legally be aimed at. */
    fun targets(): List<Target> {
        val c = choice as? Choice.Holding ?: return emptyList()
        if (!yourMove || Rules.whyNotCast(view, YOU, c.ref.card) != null) return emptyList()
        if (c.ref.card.kind == CardKind.UNIT && c.slot == null) return emptyList()
        return Rules.legalTargets(view, YOU, c.ref.card)
    }

    fun openSlots(): List<Slot> {
        if (!yourMove) return emptyList()
        val c = choice as? Choice.Holding
        if (c != null) {
            val ok = c.ref.card.kind == CardKind.UNIT && Rules.whyNotCast(view, YOU, c.ref.card) == null
            return if (ok) view.freeSlots(YOU) else emptyList()
        }
        val u = focus ?: return emptyList()
        return Slot.all.filter { Rules.whyNot(view, Action.Shift(u, it)) == null }
    }

    /** True when the held card needs neither a place nor a target. */
    fun canCastPlainly(): Boolean {
        val c = choice as? Choice.Holding ?: return false
        return yourMove && c.ref.card.kind != CardKind.UNIT &&
            Rules.whyNot(view, Action.Play(c.ref.id)) == null
    }

    fun castPlainly() { (choice as? Choice.Holding)?.let { submit(Action.Play(it.ref.id)) } }

    fun tapSlot(slot: Slot) {
        if (busy) { hurryUp(); return }
        val c = choice as? Choice.Holding
        when {
            c != null && slot in openSlots() -> {
                val needsTarget = Rules.legalTargets(view, YOU, c.ref.card).isNotEmpty()
                if (needsTarget) choice = c.copy(slot = slot) else submit(Action.Play(c.ref.id, slot))
            }
            c == null && slot in openSlots() -> submit(Action.Shift(focus!!, slot))
            else -> cancel()
        }
    }

    fun tapKeep(seat: Seat) {
        if (busy) { hurryUp(); return }
        if (seat == HOST && Target.EnemyKeep in targets()) aim(Target.EnemyKeep)
    }

    private fun aim(target: Target) {
        val c = choice as? Choice.Holding ?: return
        submit(Action.Play(c.ref.id, c.slot, target))
    }

    fun tapUnit(id: Int) {
        if (busy) { hurryUp(); return }
        val u = view.unit(id) ?: return
        val target = Target.OfUnit(id)
        notice = null
        when {
            target in targets() -> aim(target)
            choice is Choice.Holding -> cancel()
            !yourMove -> Unit
            view.phase == Phase.INTERCEPT -> intercept(u)
            view.phase == Phase.MUSTER && u.owner == YOU -> {
                val why = if (view.one.assaulted) "You have already assaulted this turn" else Rules.whyNotAttack(view, u)
                if (id in party) { party = party - id; focus = null }
                else {
                    focus = id
                    if (why == null) party = party + id else say("${u.card.name}: ${why.replaceFirstChar(Char::lowercase)}")
                }
            }
        }
    }

    private fun intercept(u: UnitState) {
        val attackers = view.assault!!.attackers
        if (u.owner == HOST) { if (u.id in attackers) threat = u.id; return }
        val a = threat ?: return
        guards = when {
            guards[a] == u.id -> guards - a
            u in guardsAgainst(a) -> guards.filterValues { it != u.id } + (a to u.id)
            else -> { say("${u.card.name} cannot reach that attacker"); return }
        }
    }

    /** Drop a dragged card on a point of the screen. */
    fun drop(ref: CardRef, at: Offset) {
        if (busy) return
        choice = Choice.Holding(ref)
        notice = null
        Rules.whyNotCast(view, YOU, ref.card)?.let { say(it); return }
        val hit = anchors.entries.firstOrNull { it.key != Anchor.Stage && it.value.contains(at) }?.key
        when {
            hit is Anchor.Keep -> tapKeep(hit.seat)
            hit is Anchor.At -> {
                val unit = view.at(hit.seat, hit.slot)
                if (unit != null) { if (Target.OfUnit(unit.id) in targets()) aim(Target.OfUnit(unit.id)) }
                else if (hit.seat == YOU && ref.card.kind == CardKind.UNIT) tapSlot(hit.slot)
                else if (canCastPlainly()) castPlainly()
            }
            canCastPlainly() -> castPlainly()
        }
    }

    // ---- Playback -------------------------------------------------------------------------------

    private suspend fun pause(ms: Int) {
        val wait = (ms * pace * if (hurry) 0.2f else 1f).toLong()
        if (wait > 0) delay(wait)
    }

    private fun ms(v: Int) = (v * if (hurry) 0.35f else 1f).toInt().coerceAtLeast(1)
    private val still get() = pace == 0f

    private suspend fun play(beat: Beat) {
        val before = view
        val s = beat.state
        when (val e = beat.event) {
            is Event.ActBegan -> {
                view = s
                banner = Banner.ActTitle(e.index, s.encounter.acts[e.index])
                if (e.index > 0) { fx.shake(0.7f); onImpact() }
                pause(3000)
                banner = null
                pause(200)
            }
            is Event.DawnBroke -> {
                if (e.seat == YOU) standDown = false
                view = s
                banner = Banner.Turn(if (e.seat == YOU) "Your turn" else "The Host stirs", e.seat == YOU)
                pause(850)
                banner = null
            }
            is Event.CardDrawn -> {
                view = s
                if (e.seat == YOU && e.ref !in s.one.hand) say("Your hand is full. ${e.ref.card.name} went to your Ashes.")
                pause(if (e.seat == YOU) 170 else 60)
            }
            is Event.HandReforged -> { view = s; pause(200) }
            is Event.LongColdBit -> { view = s; fx.sweep(point(Anchor.Stage).x * 2, 0f, point(Anchor.Stage).y * 2, Flourish.FROST); pause(500) }
            is Event.HearthStoked -> {
                view = s
                val at = point(Anchor.Hearth(e.seat))
                fx.bolt(point(Anchor.Stage), at, Flourish.FIRE, ms(320))
                pause(340)
                fx.pop(at, "+1", Hue.Ember)
                pause(200)
            }
            is Event.HearthRaised, is Event.EmbersGained -> {
                view = s
                val seat = if (e is Event.HearthRaised) e.seat else (e as Event.EmbersGained).seat
                fx.burst(point(Anchor.Hearth(seat)), Flourish.LIGHT)
                pause(260)
            }
            is Event.CardCast -> {
                view = s
                spotlight = Spotlight(e.card.ref.card, e.card.owner)
                pause(if (e.card.owner == YOU) 620 else 1250)
            }
            is Event.CardUnmade -> {
                spotlight = Spotlight(e.card.ref.card, e.card.owner, unmade = true)
                fx.burst(point(Anchor.Stage), Flourish.SHADOW, 2f)
                fx.shake(0.4f)
                view = s
                pause(750)
                spotlight = null
            }
            is Event.CardResolved -> {
                spotlight = null
                val card = e.card.ref.card
                val from = point(Anchor.Stage)
                when (val t = e.card.target) {
                    is Target.OfUnit -> { fx.bolt(from, point(before, t.unitId), card.flourish, ms(340)); pause(350) }
                    Target.EnemyKeep -> { fx.bolt(from, point(Anchor.Keep(e.card.owner.other)), card.flourish, ms(420)); pause(430) }
                    null -> if (card.effects.any { it.hitsEveryone() }) {
                        val stage = anchors[Anchor.Stage] ?: Rect.Zero
                        fx.sweep(stage.width, stage.top, stage.bottom, card.flourish)
                        fx.shake(0.45f)
                        pause(420)
                    } else { fx.burst(from, card.flourish, 1.6f); pause(260) }
                }
                view = s
            }
            is Event.RelicPlaced -> { spotlight = null; view = s; fx.burst(point(Anchor.Keep(e.seat)), e.ref.card.flourish, 1.5f); pause(380) }
            is Event.RelicStirred -> { fx.burst(point(Anchor.Keep(e.seat)), e.ref.card.flourish, 0.7f); pause(200) }
            is Event.UnitArrived -> {
                spotlight = null
                val m = motion(e.unitId)
                val u = s.unit(e.unitId)!!
                val heavy = u.card.cost >= 5
                if (!still) { m.scale.snapTo(if (heavy) 2f else 1.5f); m.fade.snapTo(0f) }
                view = s
                if (!still) {
                    scope.launch { m.fade.animateTo(1f, tween(ms(120))) }
                    m.scale.animateTo(1f, tween(ms(if (heavy) 300 else 200), easing = FastOutLinearInEasing))
                }
                fx.burst(point(s, e.unitId), u.card.flourish, if (heavy) 1.7f else 0.8f)
                if (heavy) { fx.shake(0.75f); onImpact() }
                pause(if (heavy) 420 else 200)
            }
            is Event.UnitShifted -> { view = s; slide(e.unitId, point(Anchor.At(s.unit(e.unitId)!!.owner, e.from)) - point(s, e.unitId)); pause(100) }
            is Event.AssaultDeclared -> {
                view = s
                for (id in e.attackers) { fx.ring(point(s, id), Hue.Blood); pause(90) }
                pause(if (e.seat == HOST) 600 else 200)
            }
            is Event.GuardsMoved -> {
                view = s
                e.guards.values.forEach { fx.ring(point(s, it), Hue.Gold); pause(110) }
                pause(240)
            }
            is Event.Clash -> {
                view = s
                val a = s.unit(e.attackerId)!!
                val from = point(s, a.id)
                val to = e.defenderId?.let { point(s, it) } ?: point(Anchor.Keep(a.owner.other))
                if (a.has(Keyword.VOLLEY) && a.slot.rank == Rank.REAR) {
                    fx.bolt(from, to, a.card.flourish, ms(280)); pause(290)
                } else if (!still) {
                    val m = motion(a.id)
                    val reach = (to - from) * if (e.defenderId != null) 0.72f else 0.8f
                    m.offset.animateTo(-reach * 0.08f, tween(ms(110)))
                    m.offset.animateTo(reach, tween(ms(150), easing = FastOutLinearInEasing))
                    scope.launch { m.offset.animateTo(Offset.Zero, tween(320, easing = FastOutSlowInEasing)) }
                }
                fx.burst(to, a.card.flourish, 0.7f + s.mightOf(a) * 0.1f)
                fx.shake(0.25f + s.mightOf(a) * 0.07f)
                onImpact()
            }
            is Event.AttackHalted -> { fx.pop(point(s, e.attackerId), "Halted", Hue.Frost); view = s; pause(420) }
            is Event.UnitDamaged -> {
                view = s
                val at = point(s, e.unitId)
                fx.pop(at, "−${e.amount}", if (e.amount >= 4) Hue.Ember else Hue.Bone)
                if (before.pending.isNotEmpty() || s.assault == null) fx.burst(at, e.flourish, 0.8f)
                if (!still) scope.launch { motion(e.unitId).flash.run { snapTo(1f); animateTo(0f, tween(300)) } }
                pause(150)
            }
            is Event.UnitMended -> { view = s; fx.pop(point(s, e.unitId), "+${e.amount}", Hue.Kelp); pause(90) }
            is Event.UnitFrosted -> { view = s; fx.burst(point(s, e.unitId), Flourish.FROST, 0.7f); pause(150) }
            is Event.UnitStrengthened -> {
                view = s
                fx.pop(point(s, e.unitId), "+${e.might}/+${e.vigor}", Hue.Gold)
                fx.burst(point(s, e.unitId), Flourish.LIGHT, 0.6f)
                pause(120)
            }
            is Event.UnitFell -> {
                val at = point(Anchor.At(e.unit.owner, e.unit.slot))
                fx.burst(at, Flourish.SHADOW, 1f)
                fx.burst(at, e.unit.card.flourish, 0.9f)
                leave(e.unit.id)
                view = s
                motions.remove(e.unit.id)
                pause(120)
            }
            is Event.UnitReturned -> {
                fx.burst(point(Anchor.At(e.unit.owner, e.unit.slot)), Flourish.TIDE, 1.2f)
                leave(e.unit.id)
                view = s
                motions.remove(e.unit.id)
                pause(120)
            }
            is Event.KeepDamaged -> {
                view = s
                val at = point(Anchor.Keep(e.seat))
                fx.pop(at, "−${e.amount}", if (e.seat == YOU) Hue.Blood else Hue.Bone, big = true)
                fx.burst(at, e.flourish, 0.8f + e.amount * 0.12f)
                fx.shake(0.35f + e.amount * 0.09f)
                if (e.seat == YOU) fx.flash(Hue.Blood, 0.35f + e.amount * 0.08f)
                onImpact()
                pause(420)
            }
            is Event.KeepHealed -> { view = s; fx.pop(point(Anchor.Keep(e.seat)), "+${e.amount}", Hue.Kelp, big = true); fx.burst(point(Anchor.Keep(e.seat)), Flourish.LIGHT); pause(220) }
            is Event.MatchEnded -> {
                view = s
                val at = point(Anchor.Keep(e.winner.other))
                val stage = anchors[Anchor.Stage] ?: Rect.Zero
                fx.burst(at, if (e.winner == YOU) Flourish.FIRE else Flourish.FROST, 3f)
                fx.sweep(stage.width, stage.top, stage.bottom, if (e.winner == YOU) Flourish.FIRE else Flourish.FROST)
                fx.shake(1f)
                onImpact()
                pause(700)
            }
        }
    }

    private suspend fun slide(id: Int, from: Offset) {
        if (still) return
        motion(id).offset.run { snapTo(from); animateTo(Offset.Zero, spring(0.8f, 500f)) }
    }

    private suspend fun leave(id: Int) {
        if (still) return
        val m = motion(id)
        scope.launch { m.scale.animateTo(1.18f, tween(ms(240))) }
        m.fade.animateTo(0f, tween(ms(260)))
    }

    private fun Effect.hitsEveryone(): Boolean = when (this) {
        is Effect.Damage -> scope == Scope.ALL_ENEMIES
        is Effect.Frost -> scope == Scope.ALL_ENEMIES
        else -> false
    }
}
