package com.forgeworld.siege

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.unit.dp
import com.forgeworld.siege.engine.Difficulty
import com.forgeworld.siege.engine.Encounters
import com.forgeworld.siege.engine.Keyword
import com.forgeworld.siege.ui.*

@Composable
fun TitleScreen(model: SiegeModel) {
    val vault = model.vault
    var difficulty by remember { mutableStateOf(vault.difficulty) }
    var calm by remember { mutableStateOf(vault.calm) }
    var canResume by remember { mutableStateOf(vault.match != null) }
    val deck = vault.decks[vault.chosenDeck]
    Box(Modifier.fillMaxSize().background(Hue.Ink)) {
        Picture("scene_title", Modifier.fillMaxSize(), focusY = 0.35f)
        Box(Modifier.fillMaxSize().background(Brush.verticalGradient(0.35f to Color.Transparent, 0.72f to Hue.Ink.copy(alpha = 0.88f), 1f to Hue.Ink)))
        Column(Modifier.fillMaxSize().safeDrawingPadding().padding(horizontal = 22.dp, vertical = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Say("ForgeWorld", Type.Name, color = Hue.Gold)
            Say("Frostwater\nSiege", Type.Title.copy(fontSize = Type.Title.fontSize * 1.18f, lineHeight = Type.Title.lineHeight * 1.12f))
            Spacer(Modifier.weight(1f))
            if (canResume) Action("Return to the wall", { if (!model.resume()) canResume = false }, Modifier.fillMaxWidth(), Weight.PRIMARY)
            Action(if (canResume) "Start a new battle" else "Defend the Keep", model::newBattle, Modifier.fillMaxWidth(), if (canResume) Weight.QUIET else Weight.PRIMARY, enabled = deck.isLegal)
            Say(if (deck.isLegal) "Fighting with ${deck.name}" else "${deck.name} is not ready: ${deck.problems().first().replaceFirstChar(Char::lowercase)}", Type.Body, color = if (deck.isLegal) Hue.Bone else Hue.Blood)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Action("Decks", { model.place = Place.Decks }, Modifier.weight(1f))
                Action("How to play", { model.place = Place.Guide }, Modifier.weight(1f))
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Difficulty.entries.forEach { d -> Toggle(d.title, d == difficulty, Modifier.weight(1f)) { difficulty = d; vault.difficulty = d } }
                Toggle("Calm effects", calm, Modifier.weight(1.3f)) { calm = !calm; vault.calm = calm }
            }
            Say(difficulty.blurb + if (vault.held + vault.lost > 0) " Sieges held ${vault.held}, lost ${vault.lost}." else "", Type.Small)
        }
    }
}

@Composable
fun Toggle(text: String, on: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    Box(
        modifier.defaultMinSize(minHeight = 48.dp).clip(Plate).background(if (on) Hue.Steel else Hue.Ink.copy(alpha = 0.6f)).border(1.dp, if (on) Hue.Gold else Hue.Steel, Plate)
            .clickable(role = Role.Tab, onClick = onClick).semantics { selected = on }.padding(horizontal = 8.dp),
        Alignment.Center,
    ) { Say(text, Type.Button.copy(fontSize = Type.Small.fontSize), color = if (on) Hue.Bone else Hue.Fog, lines = 1) }
}

@Composable
fun GuideScreen(onBack: () -> Unit) {
    val e = Encounters.frostwaterSiege
    Column(Modifier.fillMaxSize().background(Hue.Ink).safeDrawingPadding().padding(horizontal = 20.dp)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Say("How to hold a wall", Type.Heading)
            Say("Bring the enemy Keep from ${e.keepStrength} to 0 before they do it to you.")
            Part("The Hearth", "Your Hearth fills with Embers every turn, and Embers pay for cards. Once a turn you may Stoke: burn a card from your hand to raise the Hearth for good. Embers you do not spend stay lit through the enemy's turn for Reactions, and up to two carry into your next.")
            Part("Three lanes, two ranks", "Units stand in the front or rear of a lane. An attack hits the first enemy in its lane, or the Keep if nobody is there. Only front units, Volley and Soar can attack past a friend. Units wait one turn before attacking.")
            Part("Attacking", "Tap your ready units, then Attack. Attackers are exhausted until your next turn, so they cannot guard. Dashed lines show where each blow will land.")
            Part("Intercepting", "When the enemy attacks, a ready unit can step in front of an attacker in its own lane or the next one over.")
            Part("Shifting", "Tap a ready unit, then a glowing space beside it, to move it for one Ember.")
            Part("Reactions", "Cast them in your turn, in answer to an enemy card, or in the middle of an assault. The last card cast resolves first.")
            Part("Ashes", "Stoked cards, spent spells and fallen units rest in your Ashes. Remember abilities wake once six cards lie there.")
            Part("The Long Cold", "You draw two cards a turn. When the deck is empty, each missed draw hurts your Keep, and more each time.")
            Say("The siege in three acts", Type.Name, Modifier.padding(top = 8.dp), color = Hue.Gold)
            e.acts.forEach { Say("From round ${it.fromRound}, ${it.title}. ${it.ruling}") }
            Say("Keywords", Type.Name, Modifier.padding(top = 8.dp), color = Hue.Gold)
            Keyword.entries.forEach { k ->
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) { Glyph(k, Hue.Gold, Modifier.padding(top = 2.dp).size(18.dp)); Say("${k.title}. ${k.reminder}") }
            }
            Say("Hold a finger on any card or unit to read it. Tap during an animation to hurry it along.", color = Hue.Fog)
        }
        Action("Back", onBack, Modifier.fillMaxWidth().padding(bottom = 12.dp), Weight.PRIMARY)
    }
}

@Composable
private fun Part(title: String, text: String) {
    Say(title, Type.Name, Modifier.padding(top = 8.dp), color = Hue.Gold)
    Say(text)
}
