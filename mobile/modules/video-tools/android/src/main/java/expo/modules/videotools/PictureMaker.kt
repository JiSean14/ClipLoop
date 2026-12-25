package expo.modules.videotools

import android.graphics.Bitmap
import android.graphics.Matrix
import android.media.MediaMetadataRetriever
import android.os.Build
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max

private const val LONGER_SIDE = 960
private const val JPEG_QUALITY = 85

/** Saves a small still from the middle of a video, turned the right way up. */
fun makePicture(source: String, target: String, extraTurn: Int) {
  val retriever = MediaMetadataRetriever()
  try {
    retriever.setDataSource(source)
    fun number(key: Int) = retriever.extractMetadata(key)?.toIntOrNull() ?: 0
    val middle = number(MediaMetadataRetriever.METADATA_KEY_DURATION) * 500L
    val option = MediaMetadataRetriever.OPTION_CLOSEST_SYNC
    val frame = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      retriever.getScaledFrameAtTime(middle, option, LONGER_SIDE, LONGER_SIDE)
    } else {
      retriever.getFrameAtTime(middle, option)
    } ?: throw IllegalStateException("The video has no picture to show")

    val scale = minOf(1f, LONGER_SIDE.toFloat() / max(frame.width, frame.height))
    val matrix = Matrix().apply {
      postScale(scale, scale)
      postRotate(extraTurn.toFloat())
    }
    val picture = Bitmap.createBitmap(frame, 0, 0, frame.width, frame.height, matrix, true)
    // Written under another name first, so a half-written picture is never shown.
    val unfinished = File("$target.part")
    try {
      val written = FileOutputStream(unfinished).use {
        picture.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, it)
      }
      check(written && unfinished.renameTo(File(target))) { "The picture could not be saved" }
    } finally {
      unfinished.delete()
    }
  } finally {
    retriever.release()
  }
}
