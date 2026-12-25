package expo.modules.videotools

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioManager
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class VideoToolsModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("VideoTools")

    Function("readPhone") {
      val battery = context.applicationContext.registerReceiver(
        null,
        IntentFilter(Intent.ACTION_BATTERY_CHANGED)
      )
      val level = battery?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
      val scale = battery?.getIntExtra(BatteryManager.EXTRA_SCALE, -1) ?: -1
      val tenths = battery?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0

      mapOf(
        "heat" to heat(),
        "batteryPercent" to if (level >= 0 && scale > 0) level * 100.0 / scale else null,
        // Phones that do not measure it report 0.
        "batteryCelsius" to if (tenths != 0) tenths / 10.0 else null,
        "charging" to ((battery?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0),
        "call" to call()
      )
    }

    AsyncFunction("readClip") { path: String ->
      val retriever = MediaMetadataRetriever()
      val extractor = MediaExtractor()
      try {
        retriever.setDataSource(path)
        extractor.setDataSource(path)
        val types = (0 until extractor.trackCount).mapNotNull {
          extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)
        }
        fun number(key: Int) = retriever.extractMetadata(key)?.toDoubleOrNull()
          ?: throw IllegalStateException("The video is incomplete")

        mapOf(
          "seconds" to number(MediaMetadataRetriever.METADATA_KEY_DURATION) / 1000.0,
          "width" to number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH),
          "height" to number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT),
          "rotation" to number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION),
          "videoType" to (types.firstOrNull { it.startsWith("video/") } ?: "none"),
          "hasSound" to types.any { it.startsWith("audio/") }
        )
      } finally {
        retriever.release()
        extractor.release()
      }
    }
  }

  private fun heat(): String {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return "unknown"
    val power = context.getSystemService(Context.POWER_SERVICE) as PowerManager
    return when (power.currentThermalStatus) {
      PowerManager.THERMAL_STATUS_NONE -> "normal"
      PowerManager.THERMAL_STATUS_LIGHT, PowerManager.THERMAL_STATUS_MODERATE -> "warm"
      PowerManager.THERMAL_STATUS_SEVERE -> "serious"
      else -> "critical"
    }
  }

  /** Readable without a phone permission. Covers normal and internet calls. */
  private fun call(): String {
    val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    return when (audio.mode) {
      AudioManager.MODE_RINGTONE -> "ringing"
      AudioManager.MODE_IN_CALL, AudioManager.MODE_IN_COMMUNICATION -> "active"
      else -> "none"
    }
  }
}
