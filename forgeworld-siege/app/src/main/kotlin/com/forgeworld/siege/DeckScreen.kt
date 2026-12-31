package com.forgeworld.siege

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.forgeworld.siege.battle.CardDetail
import com.forgeworld.siege.engine.*
import com.forgeworld.siege.ui.*
import com.forgeworld.siege.ui.Action as Press

@Composable
fun DeckScreen(vault: Vault, onBack: () -> Unit) {
    var decks by remember { mutableStateOf(vault.decks) }
    var chosen by remember { mutableIntStateOf(vault.chosenDeck) }
    var only by remember { mutableStateOf<Allegiance?>(null) }
    var inDeck by remember { mutableStateOf(false) }
    var peek by remember { mutableStateOf<Card?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    val deck = decks[chosen]

    fun save(list: List<Deck>, pick: Int = chosen) { decks = list; chosen = pick; vault.decks = list; vault.chosenDeck = pick; notice = null }
    fun edit(d: Deck) = save(decks.toMutableList().also { it[chosen] = d })

    Box(Modifier.fillMaxSize().background(Hue.Ink)) {
        Column(Modifier.fillMaxSize().safeDrawingPadding().padding(horizontal = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.horizontalScroll(rememberScrollState()).padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                decks.forEachIndexed { i, d -> Toggle(d.name, i == chosen) { save(decks, i) } }
                Toggle("New deck", false) { save(decks + Deck("Muster ${decks.size + 1}", emptyMap()), decks.size) }
            }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Column(Modifier.weight(1f)) {
                    Say("${deck.size} of ${Deck.SIZE} cards", Type.Name, color = if (deck.isLegal) Hue.Kelp else Hue.Ember)
                    Say(notice ?: deck.problems().firstOrNull() ?: "Ready for battle", Type.Small, color = if (notice != null) Hue.Gold else Hue.Fog, lines = 2)
                }
                Curve(deck)
            }
            Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Toggle("In deck", inDeck) { inDeck = !inDeck }
                Toggle("All", only == null) { only = null }
                Allegiance.entries.forEach { a -> Toggle(a.title, only == a) { only = a } }
            }
            val shown = remember(only, inDeck, if (inDeck) deck.cards.keys else null) {
                CardLibrary.collectible.filter { (only == null || it.allegiance == only) && (!inDeck || it.id in deck.cards) }
            }
            BoxWithConstraints(Modifier.weight(1f)) {
                val columns = (maxWidth / 118.dp).toInt().coerceIn(2, 6)
                val w = (maxWidth - 8.dp * (columns - 1)) / columns
                if (shown.isEmpty()) Say("Nothing here yet. Turn off In deck to browse every card.", Type.Body, Modifier.padding(top = 24.dp))
                LazyVerticalGrid(GridCells.Fixed(columns), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    items(shown, key = { it.id }) { card ->
                        val n = deck.cards[card.id] ?: 0
                        val add = { deck.whyNotAdd(card).let { why -> if (why == null) edit(deck.plus(card.id)) else notice = why } }
                        Column {
                            CardFace(
                                card, w, Modifier.combinedClickable(remember { MutableInteractionSource() }, null, onLongClickLabel = "Read", onLongClick = { peek = card }, onClick = { peek = card }),
                                dim = n == 0 && deck.whyNotAdd(card) != null, sample = 2,
                            )
                            Row(Modifier.fillMaxWidth().height(48.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                                Step("−", "Remove ${card.name}", n > 0) { edit(deck.minus(card.id)) }
                                Say("$n", Type.Number.copy(fontSize = Type.Name.fontSize), color = if (n > 0) Hue.Ember else Hue.Fog)
                                Step("+", "Add ${card.name}", deck.whyNotAdd(card) == null, add)
                            }
                        }
                    }
                }
            }
            Row(Modifier.padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val starter = StarterDecks.all.firstOrNull { it.name == deck.name }
                if (starter != null) { if (starter != deck) Press("Reset", { edit(starter) }) }
                else Press("Delete", { save(decks - deck, 0) })
                Press("Done", onBack, Modifier.weight(1f), Weight.PRIMARY)
            }
        }
        AnimatedVisibility(peek != null, enter = fadeIn(), exit = fadeOut()) {
            var last by remember { mutableStateOf(peek) }
            peek?.let { last = it }
            Box(
                Modifier.fillMaxSize().background(Hue.Ink.copy(alpha = 0.92f)).clickable(remember { MutableInteractionSource() }, null) { peek = null }.safeDrawingPadding().padding(20.dp),
                Alignment.Center,
            ) { last?.let { CardDetail(it) } }
            androidx.activity.compose.BackHandler { peek = null }
        }
    }
}

@Composable
private fun Step(sign: String, label: String, enabled: Boolean, onClick: () -> Unit) {
    Box(
        Modifier.size(46.dp, 40.dp).clip(SmallPlate).background(if (enabled) Hue.Steel else Hue.Slate).border(1.dp, if (enabled) Hue.Fog.copy(alpha = 0.5f) else Hue.Slate, SmallPlate)
            .clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = label }.testTag(label),
        Alignment.Center,
    ) { Say(sign, Type.Number.copy(fontSize = Type.Name.fontSize), color = if (enabled) Hue.Bone else Hue.Steel) }
}

/** How many cards sit at each cost: the one chart a deck builder needs. */
@Composable
private fun Curve(deck: Deck) {
    val counts = IntArray(7)
    deck.cards.forEach { (id, n) -> CardLibrary.find(id)?.let { counts[(it.cost - 1).coerceIn(0, 6)] += n } }
    Column(Modifier.semantics { contentDescription = "Cards by cost: " + counts.withIndex().joinToString { "${it.index + 1}: ${it.value}" } }) {
        Canvas(Modifier.size(126.dp, 34.dp)) {
            val step = size.width / 7
            counts.forEachIndexed { i, n ->
                val h = (n / 10f).coerceAtMost(1f) * size.height
                drawRect(Hue.Steel, Offset(i * step + 2, size.height - 2), Size(step - 4, 2f))
                drawRect(Hue.Ember, Offset(i * step + 2, size.height - h), Size(step - 4, h))
            }
        }
        Row(Modifier.width(126.dp)) { for (i in 1..7) Say(if (i == 7) "7+" else "$i", Type.Small, Modifier.weight(1f), align = androidx.compose.ui.text.style.TextAlign.Center) }
    }
}
