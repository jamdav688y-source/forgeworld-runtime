package com.forgeworld.siege.battle

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawOutline
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import androidx.compose.ui.zIndex
import com.forgeworld.siege.engine.*
import com.forgeworld.siege.engine.Target // explicit, or kotlin.annotation.Target wins
import com.forgeworld.siege.ui.*
import com.forgeworld.siege.ui.Action as Press
import kotlin.math.abs
import kotlin.math.roundToInt

private sealed interface Peek {
    data class OfCard(val card: Card) : Peek
    data class OfUnit(val id: Int) : Peek
}

@Composable
fun BattleScreen(c: BattleController, calm: Boolean, onLeave: () -> Unit, onAgain: () -> Unit) {
    var peek by remember { mutableStateOf<Peek?>(null) }
    var menu by remember { mutableStateOf(false) }
    val density = LocalDensity.current
    c.fx.calm = calm
    c.fx.dp = density.density

    LaunchedEffect(c) { while (true) withFrameNanos { c.fx.step(it) } }
    LaunchedEffect(c) { withFrameNanos { }; if (c.view.phase != Phase.MULLIGAN) c.begin() }
    BackHandler { if (peek != null) peek = null else if (c.finished) onLeave() else menu = !menu }

    val s = c.view
    val opening = s.phase == Phase.MULLIGAN && c.yourMove
    Box(
        Modifier.fillMaxSize().background(Hue.Ink)
            .onGloballyPositioned { c.place(Anchor.Stage, it.boundsInRoot()) }
            .clickable(remember { MutableInteractionSource() }, null) { if (c.busy) c.hurryUp() else c.cancel() },
    ) {
        Crossfade(s.actIndex, animationSpec = tween(1600), label = "act") { Picture("scene_act_${it + 1}", Modifier.fillMaxSize(), focusY = 1f) }
        val storm = floatArrayOf(0.12f, 1f, 0.3f)[s.actIndex]
        Canvas(Modifier.fillMaxSize()) { with(c.fx) { weather(storm) } }

        Column(
            Modifier.fillMaxSize()
                .graphicsLayer { val o = c.fx.shakeOffset(); translationX = o.x; translationY = o.y }
                .safeDrawingPadding(),
        ) {
            HostStrip(c, { peek = Peek.OfCard(it) }, { menu = true })
            Board(c, Modifier.weight(1f)) { peek = Peek.OfUnit(it) }
            Orders(c)
            YourStrip(c) { peek = Peek.OfCard(it) }
            if (!opening) Hand(c) { peek = Peek.OfCard(it) } else Spacer(Modifier.height(148.dp))
        }

        Lines(c)
        val measurer = rememberTextMeasurer()
        Canvas(Modifier.fillMaxSize()) { with(c.fx) { effects(measurer, Type.Number) } }
        SpotlightLayer(c) { peek = Peek.OfCard(it) }
        BannerLayer(c)
        if (opening) OpeningHand(c) { peek = Peek.OfCard(it) }
        Shade(menu, { menu = false }) { BattleMenu(c, onClose = { menu = false }, onLeave = onLeave) }
        Shade(peek != null, { peek = null }) { peek?.let { PeekView(it, s) } }
        AnimatedVisibility(c.finished, enter = fadeIn(tween(700)), exit = fadeOut()) { Ending(c, onLeave, onAgain) }
    }
}

// ---- Strips -------------------------------------------------------------------------------------

@Composable
private fun HostStrip(c: BattleController, onPeek: (Card) -> Unit, onMenu: () -> Unit) {
    val s = c.view
    val aimed = Target.EnemyKeep in c.targets()
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp).height(50.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        KeepPlate(c, HOST, aimed)
        Column(Modifier.weight(1f)) {
            Say(s.encounter.enemyName, Type.Name, lines = 1)
            Say("Hearth ${s.two.hearth}   Hand ${s.two.hand.size}   Deck ${s.two.deck.size}", Type.Small, color = Hue.Bone.copy(alpha = 0.85f), lines = 1)
        }
        s.two.relics.forEach { RelicChip(it.card, onPeek) }
        Box(
            Modifier.size(48.dp).clip(Plate).background(Hue.Ink.copy(alpha = 0.6f)).border(1.dp, Hue.Steel, Plate)
                .clickable(role = Role.Button, onClick = onMenu).semantics { contentDescription = "Battle menu" },
            Alignment.Center,
        ) { Canvas(Modifier.size(18.dp)) { for (i in 0..2) drawLine(Hue.Bone, Offset(0f, size.height * (0.1f + i * 0.4f)), Offset(size.width, size.height * (0.1f + i * 0.4f)), 2.dp.toPx(), StrokeCap.Round) } }
    }
}

@Composable
private fun KeepPlate(c: BattleController, seat: Seat, aimed: Boolean) {
    val keep = c.view[seat].keep
    val color = when { aimed -> Hue.Ember; keep <= 6 -> Hue.Blood; seat == YOU -> Hue.Gold; else -> Hue.Frost }
    Row(
        Modifier.height(48.dp).widthIn(min = 76.dp).clip(Plate).background(Hue.Ink.copy(alpha = 0.86f)).border(if (aimed) 3.dp else 1.5.dp, color, Plate)
            .onGloballyPositioned { c.place(Anchor.Keep(seat), it.boundsInRoot()) }
            .clickable(enabled = aimed) { c.tapKeep(seat) }
            .semantics { contentDescription = "${if (seat == YOU) "Your" else "Enemy"} Keep, $keep left" }
            .testTag("keep_$seat")
            .padding(horizontal = 9.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Canvas(Modifier.size(20.dp, 22.dp)) {
            val w = size.width; val h = size.height
            drawPath(Path().apply {
                moveTo(0f, 0f); lineTo(w * .22f, 0f); lineTo(w * .22f, h * .2f); lineTo(w * .39f, h * .2f); lineTo(w * .39f, 0f); lineTo(w * .61f, 0f)
                lineTo(w * .61f, h * .2f); lineTo(w * .78f, h * .2f); lineTo(w * .78f, 0f); lineTo(w, 0f); lineTo(w, h * .4f); lineTo(w * .88f, h * .5f)
                lineTo(w * .88f, h); lineTo(w * .62f, h); lineTo(w * .62f, h * .72f); lineTo(w * .38f, h * .72f); lineTo(w * .38f, h); lineTo(w * .12f, h); lineTo(w * .12f, h * .5f); lineTo(0f, h * .4f); close()
            }, color)
        }
        Say("$keep", Type.Number, color = if (keep <= 6) Hue.Blood else Hue.Bone)
    }
}

@Composable
private fun RelicChip(card: Card, onPeek: (Card) -> Unit) {
    Picture(
        "card_${card.id}",
        Modifier.size(38.dp, 46.dp).clip(SmallPlate).border(1.5.dp, card.allegiance.tint(), SmallPlate)
            .clickable(role = Role.Button) { onPeek(card) }.semantics { contentDescription = card.name },
        sample = 2, focusY = 0.4f,
    )
}

@Composable
private fun YourStrip(c: BattleController, onPeek: (Card) -> Unit) {
    val me = c.view.one
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 8.dp).height(50.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        KeepPlate(c, YOU, false)
        Column(
            Modifier.weight(1f).onGloballyPositioned { c.place(Anchor.Hearth(YOU), it.boundsInRoot()) }
                .semantics(mergeDescendants = true) { contentDescription = "${me.embers} Embers, Hearth ${me.hearth}" },
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                val shown = maxOf(me.hearth, me.embers)
                repeat(shown) { i ->
                    val lit by animateFloatAsState(if (i < me.embers) 1f else 0.16f, label = "ember")
                    Canvas(Modifier.size(if (shown > 9) 11.dp else 14.dp, 19.dp)) {
                        drawPath(flamePath(size), Brush.verticalGradient(if (i >= me.hearth) listOf(Hue.Bone, Hue.Gold) else listOf(Color(0xFFFFD489), Color(0xFFE0621F))), alpha = lit)
                    }
                }
            }
            Say("${me.embers} of ${me.hearth} Embers   Deck ${me.deck.size}   Ashes ${me.ashes.size}", Type.Small, color = Hue.Bone.copy(alpha = 0.85f), lines = 1)
        }
        me.relics.forEach { RelicChip(it.card, onPeek) }
    }
}

// ---- Board --------------------------------------------------------------------------------------

@Composable
private fun Board(c: BattleController, modifier: Modifier, onPeek: (Int) -> Unit) {
    val s = c.view
    val open = c.openSlots()
    val targets = c.targets().filterIsInstance<Target.OfUnit>().map { it.unitId }.toSet()
    BoxWithConstraints(modifier.fillMaxWidth().padding(horizontal = 8.dp)) {
        val gap = 5.dp
        val middle = 22.dp
        val slotH = min((maxHeight - middle - gap * 5) / 4, 116.dp)
        val slotW = (maxWidth - gap * 2) / 3
        Column(Modifier.align(Alignment.Center), verticalArrangement = Arrangement.spacedBy(gap)) {
            for ((seat, rank) in listOf(HOST to Rank.REAR, HOST to Rank.FRONT, YOU to Rank.FRONT, YOU to Rank.REAR)) {
                if (seat == YOU && rank == Rank.FRONT) Row(Modifier.fillMaxWidth().height(middle), horizontalArrangement = Arrangement.spacedBy(gap), verticalAlignment = Alignment.CenterVertically) {
                    s.encounter.lanes.forEachIndexed { i, name ->
                        val hazard = s.act.hazardLane == i
                        Say(if (hazard) "$name, breaking" else name, Type.Small, Modifier.width(slotW), color = if (hazard) Hue.Blood else Hue.Bone.copy(alpha = 0.8f), align = TextAlign.Center, lines = 1)
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(gap)) {
                    for (lane in 0 until Slot.LANES) {
                        val slot = Slot(lane, rank)
                        val unit = s.at(seat, slot)
                        Box(Modifier.size(slotW, slotH).onGloballyPositioned { c.place(Anchor.At(seat, slot), it.boundsInRoot()) }) {
                            Place(seat == YOU && slot in open, "${s.encounter.lanes[lane]}, ${rank.name.lowercase()} rank", "slot_${seat}_$lane$rank") { c.tapSlot(slot) }
                            if (unit != null) key(unit.id) { Token(c, unit, slotW, slotH, unit.id in targets) { onPeek(unit.id) } }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Place(open: Boolean, name: String, tag: String, onTap: () -> Unit) {
    val glow by animateFloatAsState(if (open) 1f else 0f, label = "open")
    Canvas(
        Modifier.fillMaxSize().testTag(tag)
            .then(if (open) Modifier.clickable(role = Role.Button, onClick = onTap).semantics { contentDescription = "Place in $name" } else Modifier),
    ) {
        if (glow > 0f) drawOutline(Plate.createOutline(size, layoutDirection, this), Hue.Ember, alpha = 0.22f * glow)
        // Empty ground is only hinted at, so the fjord stays visible.
        val l = 12.dp.toPx(); val w = (1.5f + glow).dp.toPx(); val col = if (open) Hue.Ember else Hue.Bone.copy(alpha = 0.28f)
        for (x in listOf(0f, size.width)) for (y in listOf(0f, size.height)) {
            val sx = if (x == 0f) l else -l; val sy = if (y == 0f) l else -l
            drawLine(col, Offset(x, y), Offset(x + sx, y), w); drawLine(col, Offset(x, y), Offset(x, y + sy), w)
        }
    }
}

private val Weary = ColorFilter.colorMatrix(ColorMatrix().apply { setToSaturation(0.15f) })
private val Frozen = ColorFilter.colorMatrix(ColorMatrix(floatArrayOf(0.3f, 0.3f, 0.2f, 0f, 20f, 0.3f, 0.45f, 0.25f, 0f, 50f, 0.3f, 0.5f, 0.4f, 0f, 75f, 0f, 0f, 0f, 1f, 0f)))

@Composable
private fun Token(c: BattleController, u: UnitState, w: Dp, h: Dp, targeted: Boolean, onPeek: () -> Unit) {
    val s = c.view
    val m = c.motion(u.id)
    val attacking = u.id in c.party || s.assault?.attackers?.contains(u.id) == true
    val threatened = c.threat == u.id
    val guarding = u.id in c.guards.values || s.assault?.guards?.containsValue(u.id) == true
    val eligible = c.yourMove && c.threat?.let { t -> u.owner == YOU && c.guardsAgainst(t).any { it.id == u.id } } == true
    val ready = c.yourMove && s.phase == Phase.MUSTER && u.owner == YOU && !s.one.assaulted && c.choice == Choice.None && Rules.whyNotAttack(s, u) == null
    val edge = when {
        targeted || threatened -> Hue.Ember
        guarding -> Hue.Gold
        attacking -> Hue.Blood
        eligible || ready -> Hue.Bone
        else -> u.card.allegiance.tint().copy(alpha = 0.75f)
    }
    val lift by animateFloatAsState(if (attacking) (if (u.owner == YOU) -1f else 1f) else 0f, label = "lift")
    val might = s.mightOf(u)
    Box(
        Modifier.fillMaxSize()
            .graphicsLayer {
                translationX = m.offset.value.x; translationY = m.offset.value.y + lift * 7.dp.toPx()
                scaleX = m.scale.value; scaleY = m.scale.value; alpha = m.fade.value
            }
            .clip(Plate).background(Hue.Slate)
            .combinedClickable(onLongClickLabel = "Inspect", onLongClick = onPeek, role = Role.Button) { c.tapUnit(u.id) }
            .testTag("unit_${u.id}")
            .semantics {
                contentDescription = buildString {
                    append("${if (u.owner == YOU) "Your" else "Enemy"} ${u.card.name}, $might Might, ${u.vigor} Vigor, ${s.encounter.lanes[u.slot.lane]} ${u.slot.rank.name.lowercase()}")
                    if (u.frozen) append(", frozen"); if (u.exhausted) append(", exhausted"); if (attacking) append(", attacking")
                }
            },
    ) {
        Picture("card_${u.cardId}", Modifier.fillMaxSize(), focusY = 0.27f, filter = if (u.frozen) Frozen else if (u.exhausted && !attacking) Weary else null)
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0.45f to Color.Transparent, 1f to Hue.Ink.copy(alpha = 0.95f))))
        if (u.frozen) Canvas(Modifier.fillMaxSize()) {
            // Ice creeping in from the corners
            for (k in 0..6) {
                val x = size.width * k / 6f; val len = size.height * (0.16f + 0.12f * ((k * 5) % 3))
                drawPath(Path().apply { moveTo(x - 9.dp.toPx(), 0f); lineTo(x + 9.dp.toPx(), 0f); lineTo(x, len); close() }, Color(0xCCE4FBFF))
            }
        }
        val statSize = min(w * 0.23f, h * 0.31f)
        Stat(might, if (might > u.card.might) Hue.Gold else Hue.Ember, statSize, Modifier.align(Alignment.BottomStart).padding(3.dp))
        Stat(u.vigor, if (u.damage > 0) Hue.Blood else Hue.Kelp, statSize, Modifier.align(Alignment.BottomEnd).padding(3.dp))
        val shown = Keyword.entries.filter(u::has)
        Row(Modifier.align(Alignment.BottomCenter).padding(bottom = 6.dp), horizontalArrangement = Arrangement.spacedBy(3.dp)) {
            shown.take(3).forEach { Glyph(it, Hue.Bone, Modifier.size(13.dp)) }
        }
        Box(Modifier.fillMaxSize().graphicsLayer { alpha = m.flash.value * 0.8f }.background(Color.White))
        Box(Modifier.fillMaxSize().border(if (targeted || threatened || attacking || guarding) 3.dp else if (ready || eligible) 2.dp else 1.2.dp, edge, Plate))
    }
}

/** Who is about to hit whom. */
@Composable
private fun Lines(c: BattleController) {
    val s = c.view
    val attackers = if (c.party.isNotEmpty()) c.party else s.assault?.attackers.orEmpty()
    if (attackers.isEmpty()) return
    val guards = c.guards.ifEmpty { s.assault?.guards.orEmpty() }
    Canvas(Modifier.fillMaxSize()) {
        for (id in attackers) {
            val a = s.unit(id) ?: continue
            val d = Rules.defenderOf(s, a, guards)
            val from = c.rectOf(Anchor.At(a.owner, a.slot))?.center ?: continue
            val to = c.rectOf(if (d != null) Anchor.At(d.owner, d.slot) else Anchor.Keep(a.owner.other))?.center ?: continue
            val color = if (id in guards) Hue.Gold else if (d == null) Hue.Ember else Hue.Blood
            val bend = (to.y - from.y) * 0.12f + if (abs(to.x - from.x) < 4) 0f else 14.dp.toPx()
            val path = Path().apply { moveTo(from.x, from.y); quadraticTo((from.x + to.x) / 2 + bend, (from.y + to.y) / 2, to.x, to.y) }
            drawPath(path, Hue.Ink, alpha = 0.6f, style = Stroke(7.dp.toPx(), cap = StrokeCap.Round))
            drawPath(path, color, style = Stroke(3.dp.toPx(), cap = StrokeCap.Round, pathEffect = PathEffect.dashPathEffect(floatArrayOf(10.dp.toPx(), 7.dp.toPx()))))
            drawCircle(color, 6.dp.toPx(), to)
        }
    }
}

// ---- Orders and hand ----------------------------------------------------------------------------

private fun prompt(c: BattleController): String {
    c.notice?.let { return it }
    val s = c.view
    val held = c.choice as? Choice.Holding
    return when {
        !c.yourMove -> "The Host is deciding"
        held != null && c.targets().isNotEmpty() -> "Choose a target for ${held.ref.card.name}"
        held != null && c.openSlots().isNotEmpty() -> "${held.ref.card.name}: ${held.ref.card.rulesText.replace('\n', ' ').ifEmpty { "choose where it stands." }}"
        held != null -> held.ref.card.rulesText.replace('\n', ' ')
        s.pending.isNotEmpty() -> "Answer ${s.pending.last().ref.card.name} with a Reaction, or let it resolve."
        s.phase == Phase.INTERCEPT && c.threat != null -> "Tap a unit to step in front of ${s.unit(c.threat!!)?.card?.name}, or hold the line."
        s.phase == Phase.INTERCEPT -> "They are attacking. Cast a Reaction, or hold the line."
        s.phase == Phase.PRESS -> "Cast a Reaction, or strike."
        c.party.isNotEmpty() -> c.party.mapNotNull(s::unit).let { p ->
            val open = p.filter { Rules.defenderOf(s, it, emptyMap()) == null }.sumOf { s.mightOf(it) }
            if (open > 0) "$open damage headed for their Keep." else "Your attackers face their front line."
        }
        !s.one.stoked && s.one.hand.isNotEmpty() -> "Play cards, stoke the Hearth, or tap units to attack."
        else -> "Play cards or tap units to attack."
    }
}

@Composable
private fun Orders(c: BattleController) {
    val s = c.view
    val held = c.choice as? Choice.Holding
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 4.dp).height(56.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(Modifier.weight(1f).fillMaxHeight().clip(Plate).background(Hue.Ink.copy(alpha = 0.82f)).padding(horizontal = 10.dp), Alignment.CenterStart) {
            Say(prompt(c), Type.Small, color = if (c.notice != null) Hue.Gold else Hue.Bone, lines = 3)
        }
        if (!c.yourMove) {
            Press("Wait", {}, enabled = false)
        } else if (held != null) {
            if (Rules.whyNot(s, Action.Stoke(held.ref.id)) == null) Press("Stoke", { c.submit(Action.Stoke(held.ref.id)) })
            if (c.canCastPlainly()) Press("Cast", c::castPlainly, weight = Weight.PRIMARY)
        } else when {
            s.pending.isNotEmpty() -> {
                Press("Skip all", c::toggleStandDown)
                Press("Resolve", { c.submit(Action.Pass) }, weight = Weight.PRIMARY)
            }
            s.phase == Phase.INTERCEPT -> Press(if (c.guards.isEmpty()) "Hold" else "Intercept", { c.submit(Action.Intercept(c.guards)) }, weight = Weight.PRIMARY)
            s.phase == Phase.PRESS -> Press("Strike", { c.submit(Action.Pass) }, weight = Weight.PRIMARY)
            c.party.isNotEmpty() -> Press("Attack", { c.submit(Action.DeclareAssault(c.party)) }, weight = Weight.PRIMARY)
            else -> Press("End turn", { c.submit(Action.EndTurn) }, weight = Weight.PRIMARY)
        }
    }
}

@Composable
private fun Hand(c: BattleController, onPeek: (Card) -> Unit) {
    val s = c.view
    val hand = s.one.hand
    BoxWithConstraints(Modifier.fillMaxWidth().height(148.dp).padding(horizontal = 6.dp)) {
        val cardW = 94.dp
        val gap = if (hand.size > 1) min(cardW + 5.dp, (maxWidth - cardW) / (hand.size - 1)) else 0.dp
        val left = (maxWidth - cardW - gap * (hand.size - 1).coerceAtLeast(0)) / 2
        hand.forEachIndexed { i, ref ->
            key(ref.id) {
                val held = (c.choice as? Choice.Holding)?.ref == ref
                val x by animateDpAsState(left + gap * i, label = "x")
                val rise by animateDpAsState(if (held) (-20).dp else 6.dp, label = "rise")
                var drag by remember { mutableStateOf(Offset.Zero) }
                var home by remember { mutableStateOf(Offset.Zero) }
                val spread = i - (hand.size - 1) / 2f
                val playable = c.yourMove && Rules.whyNotCast(s, YOU, ref.card) == null
                Box(
                    Modifier.zIndex(if (held || drag != Offset.Zero) 10f else i.toFloat())
                        .offset { IntOffset(x.roundToPx(), rise.roundToPx() + (abs(spread) * 2).dp.roundToPx()) }
                        .onGloballyPositioned { home = it.positionInRoot() }
                        .graphicsLayer {
                            translationX = drag.x; translationY = drag.y
                            rotationZ = if (held || drag != Offset.Zero) 0f else spread * 1.3f
                            val k = if (held) 1.08f else 1f; scaleX = k; scaleY = k
                        }
                        .pointerInput(ref.id) {
                            detectDragGestures(
                                onDragCancel = { drag = Offset.Zero },
                                onDragEnd = {
                                    val centre = home + drag + Offset(size.width / 2f, size.height / 2f)
                                    val moved = drag.y < -48.dp.toPx()
                                    drag = Offset.Zero
                                    if (moved) c.drop(ref, centre)
                                },
                            ) { change, d -> change.consume(); drag += d }
                        }
                        .combinedClickable(remember { MutableInteractionSource() }, null, onLongClickLabel = "Inspect", onLongClick = { onPeek(ref.card) }, role = Role.Button) { c.tapCard(ref) }
                        .testTag("hand_${ref.id}"),
                ) {
                    CardFace(ref.card, cardW, dim = c.yourMove && !playable && !held)
                    if (held || playable) Box(Modifier.matchParentSize().border(if (held) 3.dp else 1.5.dp, if (held) Hue.Ember else Hue.Bone, CutShape(cardW * 0.06f)))
                }
            }
        }
    }
}

// ---- Cinematic layers ---------------------------------------------------------------------------

@Composable
private fun BoxScope.SpotlightLayer(c: BattleController, onPeek: (Card) -> Unit) {
    var last by remember { mutableStateOf<Spotlight?>(null) }
    c.spotlight?.let { last = it }
    // When you must answer a card, it moves aside so the field stays readable.
    val asking = c.yourMove && c.view.pending.isNotEmpty()
    val size by animateFloatAsState(if (asking) 0.5f else 1f, label = "aside")
    AnimatedVisibility(
        c.spotlight != null, Modifier.align(Alignment.Center).graphicsLayer {
            scaleX = size; scaleY = size
            translationY = (1 - size) * -this@graphicsLayer.size.height * 1.02f
            translationX = (1 - size) * this@graphicsLayer.size.width * 0.86f
        },
        enter = fadeIn(tween(160)) + scaleIn(tween(300), 0.4f), exit = fadeOut(tween(180)) + scaleOut(tween(220), 1.35f),
    ) {
        last?.let { l ->
            val turn = remember(l.card, l.owner) { androidx.compose.animation.core.Animatable(-70f) }
            LaunchedEffect(turn) { turn.animateTo(0f, tween(360)) }
            Box(Modifier.graphicsLayer { rotationY = turn.value; cameraDistance = 14f * density }.clickable(enabled = asking, onClickLabel = "Read") { onPeek(l.card) }) {
                CardFace(l.card, 212.dp, full = true)
                if (l.unmade) Box(Modifier.matchParentSize().background(Hue.Ink.copy(alpha = 0.6f)), Alignment.Center) { Say("Unmade", Type.Heading, color = Hue.Frost) }
            }
        }
    }
}

@Composable
private fun BoxScope.BannerLayer(c: BattleController) {
    var last by remember { mutableStateOf<Banner?>(null) }
    c.banner?.let { last = it }
    AnimatedVisibility(c.banner != null, enter = fadeIn(tween(220)), exit = fadeOut(tween(260))) {
        when (val b = last) {
            is Banner.Turn -> Box(Modifier.fillMaxSize(), Alignment.Center) {
                Box(
                    Modifier.fillMaxWidth().background(Brush.horizontalGradient(listOf(Color.Transparent, Hue.Ink.copy(alpha = 0.92f), Hue.Ink.copy(alpha = 0.92f), Color.Transparent))).padding(vertical = 12.dp),
                    Alignment.Center,
                ) { Say(b.text, Type.Heading, color = if (b.yours) Hue.Ember else Hue.Frost) }
            }
            is Banner.ActTitle -> Column(Modifier.fillMaxSize()) {
                // Letterbox, with the new weather visible between the bars.
                Box(Modifier.fillMaxWidth().weight(0.2f).background(Hue.Ink))
                Box(Modifier.fillMaxWidth().weight(0.45f).background(Hue.Ink.copy(alpha = 0.25f)))
                Column(
                    Modifier.fillMaxWidth().weight(0.35f).background(Hue.Ink).padding(horizontal = 28.dp, vertical = 18.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Say(b.act.title, Type.Title.copy(fontSize = Type.Title.fontSize * 0.86f))
                    Say(b.act.narration, Type.Body)
                    Say(b.act.ruling, Type.Body, color = Hue.Gold)
                }
            }
            null -> Unit
        }
    }
}

@Composable
private fun OpeningHand(c: BattleController, onPeek: (Card) -> Unit) {
    var swap by remember { mutableStateOf(emptySet<Int>()) }
    val e = c.view.encounter
    Column(
        Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Hue.Ink.copy(alpha = 0.55f), Hue.Ink.copy(alpha = 0.94f), Hue.Ink))).safeDrawingPadding().padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // The hand gives way before the button does: short screens get a one-line title, and very
        // large system fonts scroll.
        BoxWithConstraints(Modifier.weight(1f).fillMaxWidth(), Alignment.BottomStart) {
            val short = maxHeight < 640.dp
            Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(if (short) 10.dp else 14.dp)) {
                Say(e.title, if (short) Type.Heading else Type.Title)
                Say(e.intro, Type.Body)
                Spacer(Modifier.height(4.dp))
                Say("Your opening hand. Tap any card you want replaced.", Type.Body, color = Hue.Gold)
                BoxWithConstraints(Modifier.fillMaxWidth()) {
                    val w = (maxWidth - 12.dp) / 3
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        c.view.one.hand.chunked(3).forEach { row ->
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally)) {
                                row.forEach { ref ->
                                    val out = ref.id in swap
                                    Box(Modifier.combinedClickable(remember { MutableInteractionSource() }, null, onLongClickLabel = "Inspect", onLongClick = { onPeek(ref.card) }, role = Role.Checkbox) { swap = if (out) swap - ref.id else swap + ref.id }.testTag("open_${ref.id}")) {
                                        CardFace(ref.card, w, dim = out)
                                        if (out) Say("Replace", Type.Button, Modifier.align(Alignment.Center), color = Hue.Ember)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        Press(if (swap.isEmpty()) "Keep this hand" else "Replace ${swap.size} and begin", { c.submit(Action.Mulligan(swap)) }, Modifier.fillMaxWidth(), Weight.PRIMARY)
    }
}

@Composable
private fun Ending(c: BattleController, onLeave: () -> Unit, onAgain: () -> Unit) {
    val s = c.view
    val won = s.winner == YOU
    Column(
        Modifier.fillMaxSize().clickable(remember { MutableInteractionSource() }, null) {}
            .background(Brush.verticalGradient(listOf(Hue.Ink.copy(alpha = 0.35f), Hue.Ink.copy(alpha = 0.9f), Hue.Ink))).safeDrawingPadding().padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp, Alignment.Bottom),
    ) {
        Say(if (won) "Frostwater stands" else "The fire went out", Type.Title, color = if (won) Hue.Ember else Hue.Frost)
        Say(
            when {
                won && s.ending == Ending.LONG_COLD -> "The Host ran out of winter before you ran out of wood."
                won -> "The Host broke on the wall. By morning there was only wind on the ice, and somebody ringing the bell."
                s.ending == Ending.CONCEDED -> "You opened the gate. History will argue about whether you were right."
                s.ending == Ending.LONG_COLD -> "The stores were empty. The Long Cold did what the Host could not."
                else -> "They came over the wall in the dark. Someone carried a coal out under their coat."
            },
        )
        Say("Round ${s.round}, ${s.act.title}. Your Keep ${s.one.keep}, theirs ${s.two.keep}.", Type.Body, color = Hue.Gold)
        Spacer(Modifier.height(6.dp))
        Press("Fight again", onAgain, Modifier.fillMaxWidth(), Weight.PRIMARY)
        Press("Leave the field", onLeave, Modifier.fillMaxWidth())
    }
}

// ---- Overlays -----------------------------------------------------------------------------------

@Composable
private fun Shade(shown: Boolean, onDismiss: () -> Unit, content: @Composable () -> Unit) {
    AnimatedVisibility(shown, enter = fadeIn(tween(140)), exit = fadeOut(tween(140))) {
        Box(
            Modifier.fillMaxSize().background(Hue.Ink.copy(alpha = 0.86f)).clickable(remember { MutableInteractionSource() }, null, onClick = onDismiss).safeDrawingPadding().padding(20.dp),
            Alignment.Center,
        ) { content() }
    }
}

@Composable
private fun PeekView(peek: Peek, s: MatchState) {
    val unit = (peek as? Peek.OfUnit)?.let { s.unit(it.id) }
    val card = unit?.card ?: (peek as? Peek.OfCard)?.card ?: return
    CardDetail(card) {
        if (unit != null) {
            Say("Now ${s.mightOf(unit)} Might and ${unit.vigor} of ${unit.maxVigor} Vigor", Type.Body, color = Hue.Gold)
            if (unit.frozen) Say("Frozen: cannot attack, intercept or strike back. Thaws ${if (unit.frost == 1) "at the end of its owner's turn" else "in ${unit.frost} turns"}.")
            if (unit.exhausted) Say("Exhausted until its owner's next Dawn.")
        }
    }
}

/** A large card with every term on it explained. Shared with the deck builder. */
@Composable
fun CardDetail(card: Card, extra: @Composable ColumnScope.() -> Unit = {}) {
    Column(Modifier.widthIn(max = 420.dp).verticalScroll(rememberScrollState()), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        CardFace(card, 262.dp, full = true)
        extra()
        val terms = card.keywords + card.effects.mapNotNull { (it as? Effect.Strengthen)?.keyword }
        terms.forEach { k ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Glyph(k, Hue.Gold, Modifier.padding(top = 2.dp).size(18.dp))
                Say("${k.title}. ${k.reminder}", Type.Body)
            }
        }
        if ("Frost" in card.rulesText.replace("Frostbite", "")) Say("Frozen units cannot attack, intercept or strike back. One Frost melts at the end of their owner's turn.", Type.Body, Modifier.fillMaxWidth())
        if ("Remember" in card.rulesText) Say("Remember 6 works while at least six cards rest in your Ashes. Stoked cards count.", Type.Body, Modifier.fillMaxWidth())
    }
}

@Composable
private fun BattleMenu(c: BattleController, onClose: () -> Unit, onLeave: () -> Unit) {
    val scroll = rememberScrollState()
    LaunchedEffect(Unit) { scroll.scrollTo(scroll.maxValue) }
    Column(Modifier.widthIn(max = 460.dp).fillMaxSize(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Say("The battle so far", Type.Heading)
        Say("${c.view.act.title}: ${c.view.act.ruling}", Type.Body, color = Hue.Gold)
        Column(Modifier.weight(1f).fillMaxWidth().verticalScroll(scroll), verticalArrangement = Arrangement.spacedBy(7.dp)) {
            if (c.log.isEmpty()) Say("Nothing has happened since you returned.", Type.Body, color = Hue.Fog)
            c.log.forEach { Say(it, Type.Body, color = if (it.startsWith("Round")) Hue.Ember else Hue.Bone) }
        }
        Press("Back to the wall", onClose, Modifier.fillMaxWidth(), Weight.PRIMARY)
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Press("Save and leave", onLeave, Modifier.weight(1f))
            Press("Surrender", { onClose(); c.concede() }, Modifier.weight(1f), enabled = c.view.phase != Phase.MULLIGAN)
        }
    }
}
