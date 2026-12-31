package com.forgeworld.siege.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import com.forgeworld.siege.engine.Card
import com.forgeworld.siege.engine.CardKind

fun Card.spoken(): String = buildString {
    append("$name, costs $cost. ${allegiance.title} ${kind.title}.")
    if (kind == CardKind.UNIT) append(" $might Might, $vigor Vigor.")
    if (rulesText.isNotEmpty()) append(" $rulesText")
}

/** A card at any width. Its lettering scales with the card, like print. [full] adds rules and lore. */
@Composable
fun CardFace(card: Card, width: Dp, modifier: Modifier = Modifier, full: Boolean = false, dim: Boolean = false, sample: Int = 1) {
    val density = LocalDensity.current
    fun size(fraction: Float): TextUnit = with(density) { (width * fraction).toSp() }
    fun TextStyle.at(fraction: Float) = copy(fontSize = size(fraction), lineHeight = size(fraction * 1.1f))
    val tint = card.allegiance.tint()
    val shape = CutShape(width * 0.06f)

    Box(
        modifier
            .size(width, width * if (full) 1.62f else 1.4f)
            .clip(shape)
            .background(Hue.Ink)
            .clearAndSetSemantics { contentDescription = card.spoken() },
    ) {
        Picture("card_${card.id}", Modifier.fillMaxWidth().fillMaxHeight(if (full) 0.72f else 1f), sample, focusY = 0.3f)
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(
                    if (full) 0.42f to Color.Transparent else 0.5f to Color.Transparent,
                    (if (full) 0.62f else 0.8f) to Hue.Ink.copy(alpha = if (full) 1f else 0.88f),
                    1f to Hue.Ink,
                ),
            ),
        )
        Column(Modifier.align(Alignment.BottomCenter).fillMaxWidth().padding(horizontal = width * 0.06f), horizontalAlignment = Alignment.CenterHorizontally) {
            Say(card.name, Type.Name.at(if (full) 0.088f else 0.115f), align = TextAlign.Center, lines = 2)
            if (full) {
                Say(
                    (if (card.legendary) "Legendary " else "") + "${card.allegiance.title} ${card.kind.title}",
                    Type.Small.at(0.052f), color = tint, modifier = Modifier.padding(top = width * 0.01f),
                )
                Box(Modifier.fillMaxWidth().height(width * 0.44f), Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(width * 0.018f)) {
                        if (card.rulesText.isNotEmpty()) Say(card.rulesText, Type.Body.at(0.06f), align = TextAlign.Center)
                        if (card.lore.isNotEmpty() && card.rulesText.length < 110) Say(card.lore, Type.Small.at(0.05f), align = TextAlign.Center, color = Hue.Fog)
                    }
                }
            }
            Spacer(Modifier.height(width * if (card.kind == CardKind.UNIT) (if (full) 0.17f else 0.255f) else if (full) 0.07f else 0.135f))
        }
        if (card.kind == CardKind.UNIT) {
            val s = if (full) 0.17f else 0.215f
            Stat(card.might, Hue.Ember, width * s, Modifier.align(Alignment.BottomStart).padding(width * 0.045f))
            Stat(card.vigor, Hue.Kelp, width * s, Modifier.align(Alignment.BottomEnd).padding(width * 0.045f))
        } else if (!full) {
            Say(card.kind.title, Type.Small.at(0.085f), Modifier.align(Alignment.BottomCenter).padding(bottom = width * 0.03f), color = tint)
        }
        Cost(card.cost, width * if (full) 0.18f else 0.25f, Modifier.padding(width * 0.045f))
        // Frame: allegiance metal outside, a hairline inside.
        Box(Modifier.fillMaxSize().border(width * 0.018f, Brush.verticalGradient(listOf(tint, tint.copy(alpha = 0.45f))), shape))
        if (card.legendary) Box(Modifier.fillMaxSize().padding(width * 0.032f).border(width * 0.008f, Hue.Gold, shape))
        if (dim) Box(Modifier.fillMaxSize().background(Hue.Ink.copy(alpha = 0.42f)))
    }
}

/** Cost, worn as a flame: this is how many Embers it burns. */
@Composable
fun Cost(cost: Int, size: Dp, modifier: Modifier = Modifier) {
    Box(modifier.size(size * 0.92f, size * 1.12f), Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            drawPath(flamePath(this.size), Brush.verticalGradient(listOf(Color(0xFFFFC46B), Color(0xFFB9481A))))
        }
        val font = with(LocalDensity.current) { (size * 0.62f).toSp() }
        Say("$cost", Type.Number.copy(fontSize = font, lineHeight = font), Modifier.padding(top = size * 0.26f), color = Color(0xFF1C0C05))
    }
}

@Composable
fun Stat(value: Int, color: Color, size: Dp, modifier: Modifier = Modifier) {
    Box(modifier.size(size).clip(CutShape(size * 0.28f)).background(Hue.Ink.copy(alpha = 0.9f)).border(size * 0.06f, color, CutShape(size * 0.28f)), Alignment.Center) {
        val font = with(LocalDensity.current) { (size * 0.72f).toSp() }
        Say("$value", Type.Number.copy(fontSize = font, lineHeight = font), color = color, lines = 1)
    }
}
