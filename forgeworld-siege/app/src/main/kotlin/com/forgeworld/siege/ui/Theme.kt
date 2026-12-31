package com.forgeworld.siege.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Outline
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.forgeworld.siege.R
import com.forgeworld.siege.engine.Allegiance

/** Cold everywhere except the fire. Ember orange is reserved for the player and for things worth touching. */
object Hue {
    val Ink = Color(0xFF0B151B)
    val Slate = Color(0xFF14252E)
    val Steel = Color(0xFF2B434E)
    val Fog = Color(0xFF9DB4BC)
    val Bone = Color(0xFFF2E8D5)
    val Frost = Color(0xFFA9E6F2)
    val Ember = Color(0xFFFFA24A)
    val Gold = Color(0xFFE6BE78)
    val Blood = Color(0xFFE05A44)
    val Kelp = Color(0xFF8FE0B4)
}

fun Allegiance.tint() = when (this) {
    Allegiance.HEARTH -> Color(0xFFDE8F4E)
    Allegiance.RIME -> Color(0xFF9CCEDB)
    Allegiance.DEEP -> Color(0xFF74BE9C)
    Allegiance.UNSWORN -> Color(0xFFB9A892)
}

object Type {
    val Gotisch = FontFamily(Font(R.font.grenze_gotisch_semibold, FontWeight.SemiBold))
    val Grenze = FontFamily(Font(R.font.grenze_semibold, FontWeight.SemiBold))
    val Sans = FontFamily(Font(R.font.alegreya_sans_medium, FontWeight.Medium), Font(R.font.alegreya_sans_extrabold, FontWeight.ExtraBold))

    val Title = TextStyle(fontFeatureSettings = "lnum", fontFamily = Gotisch, fontWeight = FontWeight.SemiBold, fontSize = 54.sp, lineHeight = 50.sp, color = Hue.Bone)
    val Heading = TextStyle(fontFeatureSettings = "lnum", fontFamily = Gotisch, fontWeight = FontWeight.SemiBold, fontSize = 30.sp, lineHeight = 32.sp, color = Hue.Bone)
    val Name = TextStyle(fontFeatureSettings = "lnum", fontFamily = Grenze, fontWeight = FontWeight.SemiBold, fontSize = 19.sp, lineHeight = 21.sp, color = Hue.Bone)
    val Body = TextStyle(fontFeatureSettings = "lnum", fontFamily = Sans, fontWeight = FontWeight.Medium, fontSize = 16.sp, lineHeight = 21.sp, color = Hue.Bone)
    val Small = Body.copy(fontSize = 14.sp, lineHeight = 17.sp, color = Hue.Fog)
    val Button = TextStyle(fontFeatureSettings = "lnum", fontFamily = Sans, fontWeight = FontWeight.ExtraBold, fontSize = 17.sp, lineHeight = 20.sp, color = Hue.Bone)
    val Number = TextStyle(fontFeatureSettings = "lnum", fontFamily = Grenze, fontWeight = FontWeight.SemiBold, fontSize = 26.sp, lineHeight = 26.sp, color = Hue.Bone)
}

@Composable
fun Say(text: String, style: TextStyle = Type.Body, modifier: Modifier = Modifier, color: Color = style.color, align: TextAlign = TextAlign.Unspecified, lines: Int = Int.MAX_VALUE) {
    BasicText(text, modifier, style.copy(color = color, textAlign = align), maxLines = lines, overflow = TextOverflow.Ellipsis)
}

/** A plate with its corners struck off, the one shape everything in the game is cut from. */
class CutShape(private val cut: Dp) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val c = with(density) { cut.toPx() }.coerceAtMost(size.minDimension / 2)
        return Outline.Generic(Path().apply {
            moveTo(c, 0f); lineTo(size.width - c, 0f); lineTo(size.width, c); lineTo(size.width, size.height - c)
            lineTo(size.width - c, size.height); lineTo(c, size.height); lineTo(0f, size.height - c); lineTo(0f, c); close()
        })
    }
}

val Plate = CutShape(8.dp)
val SmallPlate = CutShape(5.dp)

enum class Weight { PRIMARY, QUIET }

@Composable
fun Action(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, weight: Weight = Weight.QUIET, enabled: Boolean = true) {
    val source = remember { MutableInteractionSource() }
    val pressed by source.collectIsPressedAsState()
    val fill = when {
        !enabled -> Brush.verticalGradient(listOf(Hue.Slate, Hue.Slate))
        weight == Weight.PRIMARY -> Brush.verticalGradient(if (pressed) listOf(Color(0xFF8E4318), Color(0xFFB8602A)) else listOf(Color(0xFFD9793A), Color(0xFF9A4A1C)))
        else -> Brush.verticalGradient(if (pressed) listOf(Hue.Slate, Hue.Steel) else listOf(Color(0xFF223843), Hue.Slate))
    }
    Box(
        modifier
            .defaultMinSize(minHeight = 48.dp)
            .clip(Plate)
            .background(fill)
            .border(1.dp, if (!enabled) Hue.Steel else if (weight == Weight.PRIMARY) Hue.Gold else Color(0xFF4F6D79), Plate)
            .clickable(source, null, enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 10.dp),
        Alignment.Center,
    ) { Say(text, Type.Button, color = if (enabled) Hue.Bone else Hue.Fog.copy(alpha = 0.7f), align = TextAlign.Center) }
}
