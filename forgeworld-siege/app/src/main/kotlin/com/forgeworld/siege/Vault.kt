package com.forgeworld.siege

import android.content.Context
import android.content.SharedPreferences
import com.forgeworld.siege.engine.Deck
import com.forgeworld.siege.engine.Difficulty
import com.forgeworld.siege.engine.MatchRecord
import com.forgeworld.siege.engine.StarterDecks
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

/** Everything kept between sessions. Small enough that SharedPreferences is the right tool. */
class Vault(context: Context) {
    private val prefs: SharedPreferences = context.getSharedPreferences("siege", Context.MODE_PRIVATE)

    var decks: List<Deck>
        get() = prefs.getString("decks", null)?.lines()?.chunked(2)
            ?.mapNotNull { if (it.size == 2 && it[0].isNotBlank()) Deck.decode(it[0], it[1]) else null }
            ?.takeIf { it.isNotEmpty() } ?: StarterDecks.all
        set(value) = put("decks", value.joinToString("\n") { "${it.name.replace('\n', ' ')}\n${it.encode()}" })

    var chosenDeck: Int
        get() = prefs.getInt("chosen", 0).coerceIn(decks.indices)
        set(value) = prefs.edit().putInt("chosen", value).apply()

    var difficulty: Difficulty
        get() = Difficulty.entries.firstOrNull { it.name == prefs.getString("difficulty", null) } ?: Difficulty.SKIRMISH
        set(value) = put("difficulty", value.name)

    /** Fewer particles, no weather, no screen shake. */
    var calm: Boolean
        get() = prefs.getBoolean("calm", false)
        set(value) = prefs.edit().putBoolean("calm", value).apply()

    /** The battle in progress, if any. */
    var match: MatchRecord?
        get() = prefs.getString("match", null)?.let(MatchRecord::decode)
        set(value) = put("match", value?.encode())

    val held get() = prefs.getInt("held", 0)
    val lost get() = prefs.getInt("lost", 0)

    /**
     * Settle a finished battle: count it and write it to the chronicle in the same
     * "[time] EVENT: ..." form the ForgeWorld runtime uses in events/events.log.
     */
    fun settle(won: Boolean, event: String, now: LocalDateTime = LocalDateTime.now()) {
        val line = "[${now.format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"))}] EVENT: $event"
        prefs.edit()
            .putInt(if (won) "held" else "lost", (if (won) held else lost) + 1)
            .putString("chronicle", (chronicle + line).takeLast(CHRONICLE_LIMIT).joinToString("\n"))
            .remove("match")
            .apply()
    }

    val chronicle: List<String> get() = prefs.getString("chronicle", null)?.lines().orEmpty()

    private fun put(key: String, value: String?) = prefs.edit().putString(key, value).apply()

    private companion object { const val CHRONICLE_LIMIT = 50 }
}
