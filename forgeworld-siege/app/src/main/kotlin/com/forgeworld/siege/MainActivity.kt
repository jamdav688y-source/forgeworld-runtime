package com.forgeworld.siege

import android.app.Application
import android.os.Bundle
import android.view.Choreographer
import android.view.HapticFeedbackConstants
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.MonotonicFrameClock
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.forgeworld.siege.battle.BattleController
import com.forgeworld.siege.battle.BattleScreen
import com.forgeworld.siege.battle.YOU
import com.forgeworld.siege.engine.Encounters
import com.forgeworld.siege.engine.MatchRecord
import com.forgeworld.siege.engine.MatchState
import com.forgeworld.siege.engine.Phase
import com.forgeworld.siege.ui.ArtStore
import com.forgeworld.siege.ui.LocalArt
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.random.Random

/** Ticks with the display, so battle animations can run outside any one composition. */
private object ScreenClock : MonotonicFrameClock {
    override suspend fun <R> withFrameNanos(onFrame: (Long) -> R): R {
        val time = suspendCancellableCoroutine { waiting ->
            val callback = Choreographer.FrameCallback { waiting.resume(it) }
            Choreographer.getInstance().postFrameCallback(callback)
            waiting.invokeOnCancellation { Choreographer.getInstance().removeFrameCallback(callback) }
        }
        return onFrame(time)
    }
}

sealed interface Place {
    data object Title : Place
    data object Decks : Place
    data object Guide : Place
    data class Battle(val controller: BattleController) : Place
}

class SiegeModel(app: Application) : AndroidViewModel(app) {
    val vault = Vault(app)
    val art = ArtStore(app)
    var onImpact: () -> Unit = {}
    var place by mutableStateOf<Place>(Place.Title)

    fun newBattle() {
        val e = Encounters.frostwaterSiege
        enter(MatchRecord(e.id, vault.difficulty, vault.decks[vault.chosenDeck], e.enemyDeck, Random.nextLong()))
    }

    /** False when there is nothing to resume, or the save no longer replays under the current rules. */
    fun resume(): Boolean {
        val saved = vault.match ?: return false
        return runCatching { enter(saved) }.onFailure { vault.match = null }.isSuccess
    }

    private fun enter(record: MatchRecord) {
        val controller = BattleController(
            // Animations need a frame clock, which viewModelScope alone does not carry.
            CoroutineScope(viewModelScope.coroutineContext + ScreenClock), record,
            onRecord = { vault.match = it },
            onEnd = ::settle,
            onImpact = { onImpact() },
        )
        if (controller.view.phase == Phase.FINISHED) { vault.match = null; error("Battle already over") }
        vault.match = record
        place = Place.Battle(controller)
    }

    private fun settle(end: MatchState) {
        val won = end.winner == YOU
        vault.settle(won, if (won) "Wardens held Frostwater Keep against ${end.encounter.enemyName} in round ${end.round}" else "Frostwater Keep fell to ${end.encounter.enemyName} in round ${end.round}")
    }
}

class MainActivity : ComponentActivity() {
    private val model: SiegeModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(SystemBarStyle.dark(0), SystemBarStyle.dark(0))
        model.onImpact = { window.decorView.performHapticFeedback(HapticFeedbackConstants.CONTEXT_CLICK) }
        setContent { SiegeApp(model) }
    }

    override fun onDestroy() {
        model.onImpact = {}
        super.onDestroy()
    }
}

@androidx.compose.runtime.Composable
fun SiegeApp(model: SiegeModel) {
    CompositionLocalProvider(LocalArt provides model.art) {
        Crossfade(model.place, animationSpec = tween(450), label = "place") { place ->
            val home = { model.place = Place.Title }
            when (place) {
                Place.Title -> TitleScreen(model)
                Place.Decks -> { BackHandler(onBack = home); DeckScreen(model.vault, home) }
                Place.Guide -> { BackHandler(onBack = home); GuideScreen(home) }
                is Place.Battle -> BattleScreen(place.controller, model.vault.calm, onLeave = home, onAgain = model::newBattle)
            }
        }
    }
}
