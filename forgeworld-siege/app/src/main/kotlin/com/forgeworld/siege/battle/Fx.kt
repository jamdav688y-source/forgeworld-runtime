package com.forgeworld.siege.battle

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import com.forgeworld.siege.engine.Flourish
import com.forgeworld.siege.ui.Hue
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.random.Random

fun Flourish.color(): Color = when (this) {
    Flourish.FIRE -> Hue.Ember
    Flourish.FROST -> Hue.Frost
    Flourish.TIDE -> Hue.Kelp
    Flourish.STEEL -> Color(0xFFE9DFC8)
    Flourish.LIGHT -> Color(0xFFFFE0A0)
    Flourish.SHADOW -> Color(0xFF9D8FC0)
}

/**
 * One fixed pool of particles drawn on one canvas. Nothing is allocated per frame, and the only
 * state read is [clock] inside the draw phase, so effects never trigger recomposition.
 */
class Fx(private val rng: Random = Random(4)) {
    private class Mote {
        var life = 0f; var span = 1f
        var x = 0f; var y = 0f; var vx = 0f; var vy = 0f
        var pull = 0f; var drag = 0f; var size = 0f; var streak = false
        var color = Color.White
    }

    private class Ring(val at: Offset, val color: Color, val radius: Float, val span: Float) { var age = 0f }
    private class Bolt(val from: Offset, val to: Offset, val flourish: Flourish, val span: Float) { var age = 0f }
    private class Pop(val at: Offset, val text: String, val color: Color, val big: Boolean) { var age = 0f; var layout: TextLayoutResult? = null }

    /** Changes once per frame while anything needs drawing. Read it only while drawing. */
    var clock by mutableLongStateOf(0L)
        private set
    var calm = false
    /** Screen density, so effects are the same physical size everywhere. */
    var dp = 1f

    private val motes = Array(MOTES) { Mote() }
    private var next = 0
    private val rings = ArrayList<Ring>()
    private val bolts = ArrayList<Bolt>()
    private val pops = ArrayList<Pop>()
    private var shake = 0f
    private var flash = 0f
    private var flashColor = Color.White
    private var last = 0L
    private var seconds = 0f

    private val busy get() = shake > 0f || flash > 0f || rings.isNotEmpty() || bolts.isNotEmpty() || pops.isNotEmpty() || motes.any { it.life > 0f }

    fun step(now: Long) {
        val dt = if (last == 0L) 0f else ((now - last) / 1e9f).coerceIn(0f, 0.05f)
        last = now
        seconds += dt
        if (calm && !busy) return
        for (m in motes) if (m.life > 0f) {
            m.life -= dt
            m.vy += m.pull * dt
            val keep = 1f - m.drag * dt
            m.vx *= keep; m.vy *= keep
            m.x += m.vx * dt; m.y += m.vy * dt
        }
        rings.removeAll { it.age += dt; it.age > it.span }
        pops.removeAll { it.age += dt; it.age > 1.1f }
        for (b in bolts) { b.age += dt; val p = b.point(b.age / b.span); trail(p, b.flourish) }
        bolts.removeAll { (it.age >= it.span).also { done -> if (done) burst(it.to, it.flourish, 0.8f) } }
        shake = (shake - dt * 3.2f).coerceAtLeast(0f)
        flash = (flash - dt * 2.4f).coerceAtLeast(0f)
        clock = now
    }

    private fun mote(x: Float, y: Float, vx: Float, vy: Float, size: Float, span: Float, color: Color, pull: Float = 0f, drag: Float = 1.5f, streak: Boolean = false) {
        val m = motes[next]
        next = (next + 1) % MOTES
        m.x = x; m.y = y; m.vx = vx * dp; m.vy = vy * dp; m.size = size * dp; m.span = span; m.life = span
        m.color = color; m.pull = pull * dp; m.drag = drag; m.streak = streak
    }

    private fun between(a: Float, b: Float) = a + rng.nextFloat() * (b - a)

    fun burst(centre: Offset, flourish: Flourish, strength: Float = 1f) {
        val n = ((if (calm) 8 else 26) * strength).toInt()
        val c = flourish.color()
        repeat(n) {
            val a = rng.nextFloat() * 2 * PI.toFloat()
            val v = between(40f, 230f) * strength
            // Spread the origins, or the additive glows pile up into a white disc.
            val reach = between(4f, 34f) * dp
            val at = Offset(centre.x + cos(a) * reach, centre.y + sin(a) * reach)
            when (flourish) {
                Flourish.FIRE -> mote(at.x, at.y, cos(a) * v * 0.7f, sin(a) * v * 0.6f - 60f, between(5f, 15f), between(0.4f, 1f), if (it % 3 == 0) Color(0xFFFFE7A6) else c, pull = -150f)
                Flourish.FROST -> mote(at.x, at.y, cos(a) * v * 1.2f, sin(a) * v * 1.2f, between(3f, 7f), between(0.3f, 0.7f), if (it % 2 == 0) Color.White else c, pull = 200f, drag = 2.5f, streak = true)
                Flourish.TIDE -> mote(at.x, at.y, cos(a) * v * 0.8f, -between(60f, 260f) * strength, between(4f, 10f), between(0.5f, 0.9f), c, pull = 620f, drag = 0.4f)
                Flourish.STEEL -> mote(at.x, at.y, cos(a) * v * 1.5f, sin(a) * v * 1.5f, between(2f, 5f), between(0.15f, 0.4f), c, pull = 300f, streak = true)
                Flourish.LIGHT -> mote(at.x + between(-30f, 30f) * dp, at.y + between(-10f, 30f) * dp, between(-14f, 14f), -between(30f, 120f), between(4f, 10f), between(0.6f, 1.2f), c)
                Flourish.SHADOW -> mote(at.x, at.y, cos(a) * v * 0.5f, sin(a) * v * 0.4f, between(9f, 20f), between(0.5f, 1.1f), c, pull = -40f, drag = 2.6f)
            }
        }
        rings += Ring(centre, c, 62f * dp * strength, 0.42f)
    }

    private fun trail(p: Offset, f: Flourish) {
        repeat(if (calm) 1 else 4) {
            mote(p.x, p.y, between(-26f, 26f), between(-26f, 26f), between(5f, 14f), between(0.2f, 0.5f), if (it == 0) Color.White else f.color(), streak = f == Flourish.FROST && it > 1)
        }
    }

    private fun Bolt.point(raw: Float): Offset {
        val t = raw.coerceIn(0f, 1f).let { it * it * (3 - 2 * it) }
        val lift = sin(t * PI.toFloat()) * hypot(to.x - from.x, to.y - from.y) * 0.22f
        return Offset(from.x + (to.x - from.x) * t + lift * 0.4f, from.y + (to.y - from.y) * t - lift)
    }

    fun bolt(from: Offset, to: Offset, flourish: Flourish, millis: Int) { bolts += Bolt(from, to, flourish, millis / 1000f) }

    /** A spell that rolls across the whole field. */
    fun sweep(width: Float, top: Float, bottom: Float, flourish: Flourish) {
        flash(flourish.color(), 0.5f)
        repeat(if (calm) 24 else 130) {
            val y = between(top, bottom)
            mote(between(-0.5f, 0.6f) * width, y, between(420f, 900f), between(-40f, 90f), between(4f, 12f), between(0.4f, 1f), if (it % 3 == 0) Color.White else flourish.color(), drag = 0.3f, streak = flourish == Flourish.FROST)
        }
    }

    fun ring(at: Offset, color: Color, radius: Float = 70f) { rings += Ring(at, color, radius * dp, 0.5f) }
    fun pop(at: Offset, text: String, color: Color, big: Boolean = false) { pops += Pop(at, text, color, big) }
    fun shake(amount: Float) { if (!calm) shake = maxOf(shake, amount) }
    fun flash(color: Color, amount: Float) { flashColor = color; flash = maxOf(flash, if (calm) amount * 0.4f else amount) }

    /** Read inside a graphicsLayer block. */
    fun shakeOffset(): Offset {
        if (clock == 0L || shake <= 0f) return Offset.Zero
        val r = shake * shake * 13f * dp
        return Offset(sin(seconds * 71f) * r, cos(seconds * 57f) * r)
    }

    /** Falling snow, computed from time alone so it costs no memory. [force] runs 0 to 1. */
    fun DrawScope.weather(force: Float) {
        if (clock == 0L || calm) return
        val n = (30 + 60 * force).toInt()
        val wind = 0.02f + 0.55f * force
        for (i in 0 until n) {
            val a = (i * 0.6180339f) % 1f
            val depth = 0.35f + ((i * 0.7548776f) % 1f) * 0.65f
            val x = ((a + seconds * wind * depth + sin(seconds * 0.6f + i) * 0.012f) % 1f) * (size.width * 1.1f) - size.width * 0.05f
            val y = (((i * 0.5698402f) % 1f + seconds * (0.05f + 0.13f * force) * depth) % 1f) * size.height
            val r = depth * 2.1f * dp
            if (force > 0.6f) drawLine(Color.White, Offset(x, y), Offset(x - 16 * dp * depth, y - 5 * dp * depth), r * 0.8f, StrokeCap.Round, alpha = 0.5f * depth)
            else drawCircle(Color.White, r, Offset(x, y), alpha = 0.6f * depth)
        }
    }

    fun DrawScope.effects(measurer: TextMeasurer, style: TextStyle) {
        if (clock == 0L) return
        for (m in motes) {
            if (m.life <= 0f) continue
            val t = m.life / m.span
            if (m.streak) {
                val k = 0.045f
                drawLine(m.color, Offset(m.x, m.y), Offset(m.x - m.vx * k, m.y - m.vy * k), m.size * 0.5f * t + 1f, StrokeCap.Round, alpha = t)
            } else {
                val s = (m.size * (0.5f + t) * 2f).toInt().coerceAtLeast(1)
                drawImage(sprite(m.color), dstOffset = IntOffset((m.x - s / 2).toInt(), (m.y - s / 2).toInt()), dstSize = IntSize(s, s), alpha = t.coerceIn(0f, 1f), blendMode = BlendMode.Plus)
            }
        }
        for (r in rings) {
            val t = r.age / r.span
            drawCircle(r.color, r.radius * (0.25f + 0.75f * t), r.at, alpha = (1 - t) * 0.8f, style = Stroke((1 - t) * 6f * dp + 0.5f))
        }
        for (b in bolts) {
            val p = b.point(b.age / b.span)
            val s = (64 * dp).toInt()
            drawImage(sprite(b.flourish.color()), dstOffset = IntOffset((p.x - s / 2).toInt(), (p.y - s / 2).toInt()), dstSize = IntSize(s, s), blendMode = BlendMode.Plus)
            drawCircle(Color.White, 5f * dp, p)
        }
        for (p in pops) {
            val l = p.layout ?: measurer.measure(p.text, style.copy(color = p.color, fontSize = style.fontSize * if (p.big) 1.7f else 1f)).also { p.layout = it }
            val rise = (1 - (1 - p.age / 1.1f) * (1 - p.age / 1.1f)) * 44 * dp
            val alpha = ((1.1f - p.age) / 0.4f).coerceIn(0f, 1f)
            val at = Offset(p.at.x - l.size.width / 2f, p.at.y - l.size.height / 2f - rise)
            // A dark outline keeps the number legible over fire and snow alike.
            drawText(l, Color(0xFF05090C), at, alpha, drawStyle = outline)
            drawText(l, p.color, at, alpha, drawStyle = Fill) // the paint is cached, so the stroke must be undone
        }
        if (flash > 0f) drawRect(
            Brush.radialGradient(listOf(Color.Transparent, flashColor), center, size.maxDimension * 0.72f), alpha = (flash * 0.75f).coerceIn(0f, 1f), size = Size(size.width, size.height),
        )
    }

    private val outline by lazy { Stroke(5f * dp, join = StrokeJoin.Round) }
    private val sprites = HashMap<Color, ImageBitmap>()
    private fun sprite(c: Color): ImageBitmap = sprites.getOrPut(c) {
        ImageBitmap(48, 48).also { bmp ->
            Canvas(bmp).drawCircle(Offset(24f, 24f), 24f, Paint().apply {
                shader = androidx.compose.ui.graphics.RadialGradientShader(
                    Offset(24f, 24f), 24f, listOf(Color.White.copy(alpha = 0.55f), c.copy(alpha = 0.42f), c.copy(alpha = 0f)), listOf(0f, 0.22f, 1f),
                )
            })
        }
    }

    private companion object { const val MOTES = 420 }
}
