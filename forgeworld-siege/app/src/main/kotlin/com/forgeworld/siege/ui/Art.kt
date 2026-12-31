package com.forgeworld.siege.ui

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/** Decodes the baked paintings off the main thread and keeps a bounded number of them. */
class ArtStore(context: Context, private val io: CoroutineDispatcher = Dispatchers.IO) {
    private val assets = context.applicationContext.assets
    private val cache = object : LruCache<String, ImageBitmap>(BUDGET_BYTES) {
        override fun sizeOf(key: String, value: ImageBitmap) = value.width * value.height * 4
    }

    fun ready(name: String, sample: Int): ImageBitmap? = cache.get("$name@$sample")

    suspend fun load(name: String, sample: Int): ImageBitmap? = ready(name, sample) ?: withContext(io) {
        runCatching {
            assets.open("art/$name.webp").use {
                BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply {
                    inSampleSize = sample
                    inPreferredConfig = Bitmap.Config.ARGB_8888
                })
            }?.asImageBitmap()
        }.getOrNull()?.also { it.prepareToDraw(); cache.put("$name@$sample", it) }
    }

    private companion object { const val BUDGET_BYTES = 48 * 1024 * 1024 }
}

val LocalArt = staticCompositionLocalOf<ArtStore> { error("ArtStore not provided") }

@Composable
fun rememberArt(name: String, sample: Int = 1): ImageBitmap? {
    val store = LocalArt.current
    val art by produceState(store.ready(name, sample), name, sample) { value = store.load(name, sample) }
    return art
}

/** Fills its bounds, cropping. [focusY] picks which part of a tall picture survives a wide crop. */
@Composable
fun Picture(name: String, modifier: Modifier = Modifier, sample: Int = 1, focusY: Float = 0.5f, filter: ColorFilter? = null) {
    val art = rememberArt(name, sample)
    Canvas(modifier) {
        val a = art ?: return@Canvas
        val scale = maxOf(size.width / a.width, size.height / a.height)
        val w = (size.width / scale).toInt().coerceAtMost(a.width)
        val h = (size.height / scale).toInt().coerceAtMost(a.height)
        drawImage(
            a, IntOffset((a.width - w) / 2, ((a.height - h) * focusY).toInt()), IntSize(w, h),
            dstSize = IntSize(size.width.toInt(), size.height.toInt()), colorFilter = filter,
        )
    }
}
