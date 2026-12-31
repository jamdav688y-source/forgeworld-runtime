package com.forgeworld.siege.ui

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import com.forgeworld.siege.engine.Keyword

/** Small line icons drawn on a 24-unit grid. */
@Composable
fun Glyph(keyword: Keyword, color: Color, modifier: Modifier = Modifier) = Canvas(modifier) { glyph(keyword, color) }

private fun DrawScope.glyph(k: Keyword, c: Color) {
    val u = size.minDimension / 24f
    val pen = Stroke(2.3f * u, cap = StrokeCap.Round, join = StrokeJoin.Round)
    fun poly(vararg v: Float, close: Boolean = false, fill: Boolean = false) {
        val p = Path().apply {
            moveTo(v[0] * u, v[1] * u)
            for (i in 2 until v.size step 2) lineTo(v[i] * u, v[i + 1] * u)
            if (close) close()
        }
        if (fill) drawPath(p, c) else drawPath(p, c, style = pen)
    }
    when (k) {
        Keyword.VOLLEY -> { poly(4f, 20f, 19f, 5f); poly(12f, 5f, 19f, 5f, 19f, 12f); poly(4f, 14f, 4f, 20f, 10f, 20f) }
        Keyword.SOAR -> { poly(2f, 8f, 9f, 10f, 12f, 16f, 15f, 10f, 22f, 8f); poly(5f, 13f, 9f, 14f); poly(19f, 13f, 15f, 14f) }
        Keyword.SWIFT -> { poly(4f, 5f, 11f, 12f, 4f, 19f); poly(12f, 5f, 19f, 12f, 12f, 19f) }
        Keyword.VIGIL -> { poly(2f, 12f, 7f, 7f, 12f, 5f, 17f, 7f, 22f, 12f, 17f, 17f, 12f, 19f, 7f, 17f, close = true); drawCircle(c, 3f * u, Offset(12f * u, 12f * u)) }
        Keyword.BREACH -> { poly(3f, 12f, 20f, 12f); poly(14f, 6f, 20f, 12f, 14f, 18f); poly(9f, 4f, 9f, 8f); poly(9f, 16f, 9f, 20f) }
        Keyword.IRONCLAD -> poly(4f, 4f, 20f, 4f, 20f, 12f, 12f, 21f, 4f, 12f, close = true)
        Keyword.FROSTBITE -> { poly(12f, 2f, 12f, 22f); poly(3.5f, 7f, 20.5f, 17f); poly(20.5f, 7f, 3.5f, 17f) }
        Keyword.LIFEHEARTH -> poly(12f, 2f, 18f, 11f, 17f, 18f, 12f, 21f, 7f, 18f, 6f, 11f, close = true)
    }
}

fun flamePath(s: androidx.compose.ui.geometry.Size) = Path().apply {
    moveTo(s.width * 0.5f, 0f)
    cubicTo(s.width * 0.62f, s.height * 0.28f, s.width, s.height * 0.42f, s.width * 0.92f, s.height * 0.72f)
    cubicTo(s.width * 0.84f, s.height * 1.06f, s.width * 0.16f, s.height * 1.06f, s.width * 0.08f, s.height * 0.72f)
    cubicTo(0f, s.height * 0.46f, s.width * 0.34f, s.height * 0.36f, s.width * 0.5f, 0f)
}
