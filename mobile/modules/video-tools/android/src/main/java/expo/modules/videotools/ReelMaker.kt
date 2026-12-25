package expo.modules.videotools

import android.content.Context
import android.media.MediaCodecList
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import androidx.annotation.OptIn
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.Metadata
import androidx.media3.common.MimeTypes
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.ChannelMixingAudioProcessor
import androidx.media3.common.audio.ChannelMixingMatrix
import androidx.media3.common.audio.SonicAudioProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.container.Mp4TimestampData
import androidx.media3.effect.Presentation
import androidx.media3.effect.ScaleAndRotateTransformation
import androidx.media3.transformer.AudioEncoderSettings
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
/** Bits a second for each channel, for clips that do not say how much they have. */
private const val LEAST_SOUND = 128_000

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

  fun start(
    pieces: List<Piece>,
    needs: Needs,
    target: String,
    width: Int,
    height: Int,
    onEnd: (Result<Unit>) -> Unit
  ) {
    check(transformer == null) { "A reel is already being made" }
    // Without fallback: a smaller or poorer reel than asked for must fail, not pass quietly.
    val encoders = DefaultEncoderFactory.Builder(context)
      .setRequestedVideoEncoderSettings(VideoEncoderSettings.Builder().setBitrate(needs.videoRate).build())
      .setRequestedAudioEncoderSettings(AudioEncoderSettings.Builder().setBitrate(needs.soundRate).build())
      .setEnableFallback(false)
      .build()
    // A reel is made for sharing, so it must not tell where it was filmed. Phones write that in more
    // than one way, so only the time stays of what the first clip says about itself.
    val withoutPlace = InAppMp4Muxer.Factory { entries: MutableSet<Metadata.Entry> ->
      entries.retainAll { it is Mp4TimestampData }
    }
    val made = Transformer.Builder(context)
      .setVideoMimeType(MimeTypes.VIDEO_H264)
      .setAudioMimeType(MimeTypes.AUDIO_AAC)
      .setEncoderFactory(encoders)
      .setMuxerFactory(withoutPlace)
      // By default it gives up after 10 seconds without progress, which a busy or warm phone can need.
      .setMaxDelayBetweenMuxerSamplesMs(60_000)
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
      made.start(composition(pieces, needs, width, height), target)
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

  private fun composition(pieces: List<Piece>, needs: Needs, width: Int, height: Int): Composition {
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
      EditedMediaItem.Builder(clip).setEffects(Effects(sameSound(needs), effects)).build()
    }
    // Asking for both gives clips recorded without sound silence, instead of failing.
    val sequence = EditedMediaItemSequence.withAudioAndVideoFrom(items)
    return Composition.Builder(sequence)
      .setHdrMode(Composition.HDR_MODE_TONE_MAP_HDR_TO_SDR_USING_OPEN_GL)
      .build()
  }
}

/** Without this the first clip decides, and one in mono would make the whole reel mono. */
@OptIn(UnstableApi::class)
private fun sameSound(needs: Needs): List<AudioProcessor> {
  val rate = SonicAudioProcessor().apply { setOutputSampleRateHz(needs.sampleRate) }
  val channels = ChannelMixingAudioProcessor().apply {
    for (count in 1..2) putChannelMixingMatrix(ChannelMixingMatrix.createForConstantGain(count, needs.channels))
    for (count in 3..6) putChannelMixingMatrix(ChannelMixingMatrix.createForConstantPower(count, needs.channels))
  }
  return listOf(rate, channels)
}

/** What the reel must have so that no clip in it loses quality. */
class Needs(val videoRate: Int, val soundRate: Int, val sampleRate: Int, val channels: Int)

/** Opens every clip, so not on the main thread. */
@OptIn(UnstableApi::class)
fun needsOf(pieces: List<Piece>): Needs {
  val clips = pieces.map { it.path }.distinct().map(::factsOf)
  // The first encoder is the one Media3 takes.
  val limit = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
    .filter { it.isEncoder && MimeTypes.VIDEO_H264 in it.supportedTypes }
    .firstNotNullOfOrNull {
      it.getCapabilitiesForType(MimeTypes.VIDEO_H264)?.videoCapabilities?.bitrateRange?.upper
    } ?: Int.MAX_VALUE
  check(clips.all { it.videoRate <= limit }) { "This phone cannot write a video as rich as these clips" }
  val sampleRate = clips.maxOf { it.sampleRate }.takeIf { it in 8_000..48_000 } ?: 48_000
  val channels = clips.maxOf { it.channels }.coerceIn(1, 2)
  return Needs(
    videoRate = clips.maxOf { it.videoRate * (if (it.older) EXTRA_DATA else EXTRA_DATA * EXTRA_FOR_NEWER) }
      .coerceIn(1_000_000.0, max(1_000_000.0, limit.toDouble())).toInt(),
    // More than this many bits for each sound sample is not allowed in AAC.
    soundRate = max(LEAST_SOUND * channels, (clips.maxOf { it.soundRate } * EXTRA_DATA).toInt())
      .coerceAtMost(6 * sampleRate * channels),
    sampleRate = sampleRate,
    channels = channels
  )
}

/** `older` is H.264. */
private class Facts(val videoRate: Double, val older: Boolean, val soundRate: Int, val sampleRate: Int, val channels: Int)

private fun factsOf(path: String): Facts {
  val extractor = MediaExtractor()
  try {
    extractor.setDataSource(path)
    val formats = (0 until extractor.trackCount).map { extractor.getTrackFormat(it) }
    fun MediaFormat.number(key: String) = if (containsKey(key)) getInteger(key) else 0
    fun kind(format: MediaFormat) = format.getString(MediaFormat.KEY_MIME) ?: ""
    val lengthUs = formats.maxOf { if (it.containsKey(MediaFormat.KEY_DURATION)) it.getLong(MediaFormat.KEY_DURATION) else 0 }
    val sound = formats.firstOrNull { kind(it).startsWith("audio/") }
    return Facts(
      videoRate = if (lengthUs > 0) File(path).length() * 8 * 1_000_000.0 / lengthUs else 0.0,
      older = formats.any { kind(it) == MimeTypes.VIDEO_H264 },
      soundRate = sound?.number(MediaFormat.KEY_BIT_RATE) ?: 0,
      sampleRate = sound?.number(MediaFormat.KEY_SAMPLE_RATE) ?: 0,
      channels = sound?.number(MediaFormat.KEY_CHANNEL_COUNT) ?: 0
    )
  } finally {
    extractor.release()
  }
}
