package expo.modules.videotools

import android.content.Context
import android.media.MediaCodecInfo
import android.media.MediaCodecList
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.Metadata
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.container.Mp4LocationData
import androidx.media3.effect.Presentation
import androidx.media3.effect.ScaleAndRotateTransformation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.DefaultEncoderFactory
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.InAppMp4Muxer
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import androidx.media3.transformer.VideoEncoderSettings
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import java.util.concurrent.CancellationException
import kotlin.math.max

/** Encoding again loses a little, so it gets more data than the original had. */
private const val EXTRA_DATA = 1.25
/** The reel is H.264, which needs more data than newer kinds for the same picture. */
private const val EXTRA_FOR_NEWER = 1.6

class Piece : Record {
  @Field var path: String = ""
  @Field var fromMs: Double = 0.0
  @Field var toMs: Double = 0.0
  /** Degrees clockwise, on top of what the file itself says. */
  @Field var turn: Int = 0
}

/** Makes one video of trimmed and turned pieces, each whole on black. Use it from the main thread. */
@OptIn(UnstableApi::class)
class ReelMaker(private val context: Context) {
  private var transformer: Transformer? = null
  private var target: String? = null
  private var onEnd: ((Result<Unit>) -> Unit)? = null

  fun start(pieces: List<Piece>, target: String, width: Int, height: Int, onEnd: (Result<Unit>) -> Unit) {
    check(transformer == null) { "A reel is already being made" }
    val video = VideoEncoderSettings.Builder().setBitrate(dataRate(pieces)).build()
    // Without fallback: a smaller or poorer reel than asked for must fail, not pass quietly.
    val encoders = DefaultEncoderFactory.Builder(context)
      .setRequestedVideoEncoderSettings(video)
      .setEnableFallback(false)
      .build()
    // A reel is made for sharing, so it must not tell where it was filmed.
    val withoutPlace = InAppMp4Muxer.Factory { entries: MutableSet<Metadata.Entry> ->
      entries.removeAll { it is Mp4LocationData }
    }
    val made = Transformer.Builder(context)
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setEncoderFactory(encoders)
      .setMuxerFactory(withoutPlace)
      .addListener(object : Transformer.Listener {
        override fun onCompleted(composition: Composition, exportResult: ExportResult) = end(Result.success(Unit))
        override fun onError(composition: Composition, exportResult: ExportResult, exportException: ExportException) =
          end(Result.failure(exportException))
      })
      .build()
    transformer = made
    this.target = target
    this.onEnd = onEnd
    try {
      made.start(composition(pieces, width, height), target)
    } catch (error: Exception) {
      end(Result.failure(error))
    }
  }

  /** 0 to 1. */
  fun progress(): Double {
    val holder = ProgressHolder()
    val state = transformer?.getProgress(holder)
    return if (state == Transformer.PROGRESS_STATE_AVAILABLE) holder.progress / 100.0 else 0.0
  }

  fun cancel() {
    val running = transformer ?: return
    running.cancel()
    end(Result.failure(CancellationException("Cancelled")))
  }

  private fun end(result: Result<Unit>) {
    val tell = onEnd ?: return
    if (result.isFailure) target?.let { File(it).delete() }
    transformer = null
    target = null
    onEnd = null
    tell(result)
  }

  private fun composition(pieces: List<Piece>, width: Int, height: Int): Composition {
    val items = pieces.map { piece ->
      val clip = MediaItem.Builder()
        .setUri(Uri.fromFile(File(piece.path)))
        .setClippingConfiguration(
          MediaItem.ClippingConfiguration.Builder()
            .setStartPositionMs(piece.fromMs.toLong())
            .setEndPositionMs(piece.toMs.toLong())
            .build()
        )
        .build()
      val effects = mutableListOf<Effect>()
      // This one counts the other way round.
      if (piece.turn % 360 != 0) {
        effects.add(ScaleAndRotateTransformation.Builder().setRotationDegrees(360f - piece.turn % 360).build())
      }
      effects.add(Presentation.createForWidthAndHeight(width, height, Presentation.LAYOUT_SCALE_TO_FIT))
      EditedMediaItem.Builder(clip).setEffects(Effects(emptyList(), effects)).build()
    }
    // Asking for both gives clips recorded without sound silence, instead of failing.
    val sequence = EditedMediaItemSequence.withAudioAndVideoFrom(items)
    return Composition.Builder(sequence)
      .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
      .build()
  }
}

/** The highest data rate among the clips and some more, up to what this phone can write. */
private fun dataRate(pieces: List<Piece>): Int {
  val highest = pieces.map { it.path }.distinct().maxOf(::averageDataRate)
  val limits = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
    .filter { it.isEncoder && MimeTypes.VIDEO_H264 in it.supportedTypes }
    .mapNotNull { encoder: MediaCodecInfo ->
      encoder.getCapabilitiesForType(MimeTypes.VIDEO_H264)?.videoCapabilities?.bitrateRange?.upper
    }
  // The first is the one Media3 takes.
  val limit = limits.firstOrNull() ?: Int.MAX_VALUE
  return max(1_000_000.0, highest * EXTRA_DATA).coerceAtMost(limit.toDouble()).toInt()
}

private fun averageDataRate(path: String): Double {
  val extractor = MediaExtractor()
  try {
    extractor.setDataSource(path)
    val lengthUs = (0 until extractor.trackCount).maxOf {
      val format = extractor.getTrackFormat(it)
      if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) else 0
    }
    val older = (0 until extractor.trackCount).any {
      extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME) == MimeTypes.VIDEO_H264
    }
    val rate = if (lengthUs > 0) File(path).length() * 8 * 1_000_000.0 / lengthUs else 0.0
    return if (older) rate else rate * EXTRA_FOR_NEWER
  } finally {
    extractor.release()
  }
}
