package expo.modules.videotools

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import java.io.File
import java.nio.ByteBuffer

private const val SMALLEST_BUFFER = 4 * 1024 * 1024
/** Beyond 4 GB Android's own writer may lose its place in the file. Media3's does not. */
private const val LARGEST_FILE = 3_900_000_000L
private val VIDEO_NUMBERS = listOf(MediaFormat.KEY_WIDTH, MediaFormat.KEY_HEIGHT)
private val SOUND_NUMBERS = listOf(MediaFormat.KEY_SAMPLE_RATE, MediaFormat.KEY_CHANNEL_COUNT)

/** One clip, opened, with its picture and sound found. */
private class Source(path: String) {
  val extractor = MediaExtractor()
  val rotation: Int
  val lengthUs: Long
  val video: Int
  val sound: Int

  init {
    val retriever = MediaMetadataRetriever()
    try {
      extractor.setDataSource(path)
      retriever.setDataSource(path)
      fun number(key: Int) = retriever.extractMetadata(key)?.toLongOrNull() ?: 0
      rotation = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION).toInt()
      lengthUs = number(MediaMetadataRetriever.METADATA_KEY_DURATION) * 1000
      val types = (0 until extractor.trackCount).map {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME) ?: ""
      }
      video = types.indexOfFirst { it.startsWith("video/") }
      sound = types.indexOfFirst { it.startsWith("audio/") }
      check(video >= 0) { "A clip has no picture" }
    } catch (error: Throwable) {
      extractor.release()
      throw error
    } finally {
      retriever.release()
    }
  }

  val videoFormat: MediaFormat get() = extractor.getTrackFormat(video)
  val soundFormat: MediaFormat? get() = if (sound >= 0) extractor.getTrackFormat(sound) else null
}

private fun same(a: MediaFormat, b: MediaFormat, numbers: List<String>): Boolean {
  fun number(format: MediaFormat, key: String) = if (format.containsKey(key)) format.getInteger(key) else null
  // The player reads these once for the whole file, so they must match exactly.
  return a.getString(MediaFormat.KEY_MIME) == b.getString(MediaFormat.KEY_MIME) &&
    numbers.all { number(a, it) == number(b, it) } &&
    listOf("csd-0", "csd-1", "csd-2").all { a.getByteBuffer(it) == b.getByteBuffer(it) }
}

private fun fits(a: Source, b: Source): Boolean {
  val (soundA, soundB) = a.soundFormat to b.soundFormat
  if (a.rotation != b.rotation || !same(a.videoFormat, b.videoFormat, VIDEO_NUMBERS)) return false
  return if (soundA == null || soundB == null) soundA == soundB else same(soundA, soundB, SOUND_NUMBERS)
}

/**
 * Puts whole clips after each other without encoding, so nothing is lost. `extraTurn` changes only the
 * note that says which way is up, in degrees clockwise. Returns false, having made
 * nothing, when the clips differ too much to share one file, or are too large for it.
 */
fun joinClips(
  paths: List<String>,
  target: String,
  extraTurn: Int,
  onProgress: (Double) -> Unit,
  cancelled: () -> Boolean
): Boolean {
  if (paths.sumOf { File(it).length() } > LARGEST_FILE) return false
  val sources = mutableListOf<Source>()
  var muxer: MediaMuxer? = null
  var finished = false
  try {
    paths.forEach { sources.add(Source(it)) }
    val first = sources.first()
    if (sources.any { !fits(first, it) }) return false

    val output = MediaMuxer(target, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4).also { muxer = it }
    output.setOrientationHint((first.rotation + extraTurn) % 360)
    val videoTrack = output.addTrack(first.videoFormat)
    val soundTrack = first.soundFormat?.let { output.addTrack(it) } ?: -1
    output.start()

    val largest = sources.maxOf {
      val format = it.videoFormat
      if (format.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE) else 0
    }
    val buffer = ByteBuffer.allocate(maxOf(SMALLEST_BUFFER, largest))
    val info = MediaCodec.BufferInfo()
    var offset = 0L
    sources.forEachIndexed { index, source ->
      val extractor = source.extractor
      extractor.selectTrack(source.video)
      if (source.sound >= 0) extractor.selectTrack(source.sound)
      var last = 0L
      // Not until the time is below 0: sound can start a moment before the picture, at a time below 0.
      while (extractor.sampleTrackIndex >= 0) {
        check(!cancelled()) { "Cancelled" }
        val time = extractor.sampleTime
        if (time < 0) {
          check(extractor.sampleTrackIndex != source.video) { "A picture comes before the start" }
          extractor.advance()
          continue
        }
        val size = extractor.readSampleData(buffer, 0)
        val full = extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0
        info.set(0, size, offset + time, if (full) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0)
        val track = if (extractor.sampleTrackIndex == source.video) videoTrack else soundTrack
        output.writeSampleData(track, buffer, info)
        last = maxOf(last, time)
        extractor.advance()
      }
      // Never on top of the last picture, even if the file reports its length a little short.
      offset += maxOf(source.lengthUs, last + 1000)
      onProgress((index + 1.0) / sources.size)
    }
    output.stop()
    finished = true
    return true
  } finally {
    sources.forEach { it.extractor.release() }
    try {
      muxer?.release()
    } finally {
      if (!finished) File(target).delete()
    }
  }
}
