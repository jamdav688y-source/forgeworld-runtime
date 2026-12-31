package com.forgeworld.siege

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.compose.ui.unit.dp
import androidx.compose.ui.test.assertHeightIsAtLeast
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import com.forgeworld.siege.battle.BattleController
import com.forgeworld.siege.battle.YOU
import com.forgeworld.siege.engine.*
import org.junit.Assert.*
import org.junit.After
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.time.Duration

/** Drives the real activity by touch and photographs it into app/build/shots. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w392dp-h850dp-xhdpi")
class SiegeUiTest {
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    @Before fun manualClock() { rule.mainClock.autoAdvance = false }
    @After fun forget() { rule.activity.getSharedPreferences("siege", 0).edit().clear().commit() }

    /** The game animates without pause, so time is moved by hand. */
    private fun pump(ms: Int) {
        repeat(ms / 16) {
            rule.mainClock.advanceTimeBy(16)
            shadowOf(rule.activity.mainLooper).idleFor(Duration.ofMillis(16))
        }
    }

    private fun pumpUntil(what: String, ms: Int = 60_000, done: () -> Boolean) {
        var t = 0
        while (!done()) {
            assertTrue("Timed out waiting for $what", t < ms)
            pump(64); t += 64
            Thread.sleep(1) // the AI and image decoding run on real threads
        }
    }

    private fun shot(name: String) {
        repeat(6) { Thread.sleep(25); pump(32) }
        photograph(name)
    }

    private fun photograph(name: String) {
        val view = rule.activity.window.decorView
        val bmp = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
        view.draw(Canvas(bmp))
        val dir = File(System.getProperty("shots")!!).apply { mkdirs() }
        File(dir, "$name.png").outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    private fun tap(text: String) { rule.onNode(hasText(text) and hasAnyAncestor(isRoot())).performClick(); pump(64) }
    private val battle: BattleController get() = (rule.activity.let { androidx.lifecycle.ViewModelProvider(it)[SiegeModel::class.java] }.place as Place.Battle).controller
    private val model get() = androidx.lifecycle.ViewModelProvider(rule.activity)[SiegeModel::class.java]

    @Test fun `title, decks and guide`() {
        pump(200); shot("01_title")
        tap("Decks"); pump(600); shot("02_decks")
        rule.onNodeWithTag("Remove Lantern Watch").performClick(); pump(64)
        rule.onNodeWithText("29 of 30 cards").assertExists()
        tap("Rimebound"); pump(200)
        rule.onNodeWithTag("Add Black Ice").performClick(); pump(64)
        rule.onNodeWithText("Ready for battle").assertExists()
        assertEquals(1, model.vault.decks[0].cards["black_ice"])
        rule.onNodeWithContentDescription("Pale Chorister, costs", substring = true, useUnmergedTree = true).performClick()
        pump(400); shot("03_card")
        rule.activity.runOnUiThread { rule.activity.onBackPressedDispatcher.onBackPressed() }; pump(500)
        tap("Done"); pump(600)
        tap("How to play"); pump(600); shot("04_guide")
    }

    @Test fun `one complete match played through the interface`() {
        pump(200)
        model.place = Place.Title
        val record = MatchRecord("frostwater_siege", Difficulty.SIEGE, StarterDecks.wallwardens, StarterDecks.rimeboundHost, 21)
        model.vault.match = record
        rule.activity.runOnUiThread { assertTrue(model.resume()) }
        pump(700); shot("10_opening")
        tap("Keep this hand"); pump(1200); shot("11_act_one")
        val c = battle
        pumpUntil("your first turn") { c.yourMove }
        shot("12_first_turn")
        val you = BeamStrategist()
        val seen = HashSet<String>()
        fun once(name: String, whenTrue: Boolean) { if (whenTrue && seen.add(name)) shot(name) }
        var steps = 0
        var lastAct = 0
        while (!c.finished) {
            assertTrue(steps++ < 300)
            val s = c.view
            once("15_intercept", s.phase == Phase.INTERCEPT && c.yourMove && s.units.size >= 5)
            once("16_answer", s.pending.isNotEmpty() && c.yourMove)
            val a = you.choose(s.seenBy(YOU))
            if (a is Action.Play && a.slot != null && s.round >= 3 && "13_choosing" !in seen) {
                val node = rule.onNodeWithTag("hand_${a.cardId}")
                node.performClick(); pump(300); once("13_choosing", true)
            }
            if (a is Action.DeclareAssault && s.units.size >= 5 && "14_attack" !in seen) {
                a.attackers.forEach { rule.onNodeWithTag("unit_$it").performClick(); pump(48) }
                pump(250); once("14_attack", true)
                assertEquals(a.attackers.toSet(), c.party.toSet())
                tap("Attack")
                pump(560); photograph("14b_clash")
            } else rule.activity.runOnUiThread { c.submit(a) }
            pumpUntil("the Host") {
                val act = (c.banner as? com.forgeworld.siege.battle.Banner.ActTitle)?.index ?: 0
                if (act > lastAct) { lastAct = act; pump(1200); shot("17_act_${act + 1}") }
                if (c.spotlight?.owner == Seat.TWO && c.view.round >= 4 && "18_enemy_card" !in seen) { pump(420); once("18_enemy_card", true) }
                c.finished || c.yourMove
            }
            once("19_late", c.view.round >= 7 && c.yourMove && c.view.units.size >= 6)
        }
        pump(1200); shot("20_ending")
        assertNull("A finished battle is not offered again", model.vault.match)
        assertEquals(1, model.vault.held + model.vault.lost)
        assertTrue(model.vault.chronicle.single().contains("EVENT: "))
        tap("Leave the field"); pump(700)
        rule.onNodeWithText("Defend the Keep").assertExists()
    }

    @Test @Config(qualifiers = "w360dp-h640dp-xhdpi")
    fun `the battle fits a small phone`() {
        pump(200); shot("29_small_title")
        rule.onNodeWithText("Defend the Keep").assertIsDisplayed()
        rule.onNodeWithText("The Host attacks on instinct.").assertIsDisplayed()
        model.vault.match = MatchRecord("frostwater_siege", Difficulty.SIEGE, StarterDecks.drownedMuster, StarterDecks.rimeboundHost, 8)
        rule.activity.runOnUiThread { model.resume() }
        pump(700); shot("30_small_opening")
        // Displayed is not enough: a crushed button still counts as displayed.
        rule.onNodeWithText("Keep this hand").assertIsDisplayed().assertHeightIsAtLeast(18.dp)
        tap("Keep this hand")
        val c = battle
        pumpUntil("your turn") { c.yourMove && c.view.phase == Phase.MUSTER }
        shot("31_small_battle")
        rule.onNodeWithText("End turn").assertIsDisplayed()
    }
}
