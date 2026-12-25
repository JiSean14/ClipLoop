package expo.modules.videotools

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import java.io.File
import java.nio.ByteBuffer

private const val LARGEST_PIECE = 4 * 1024 * 1024

/**
 * Copies part of a video without encoding it again, so nothing is lost. A copy can only begin at a
 * full picture, which comes about once a second, so it may start a little early.
 * `extraTurn` changes only the note that says which way is up, in degrees clockwise.
 * Returns where it really starts, in milliseconds.
 */
fun cutClip(source: String, target: String, fromMs: Double, toMs: Double, extraTurn: Int): Double {
  val turn = MediaMetadataRetriever().run {
    try {
      setDataSource(source)
      extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toInt() ?: 0
    } finally {
      release()
    }
  }
  val extractor = MediaExtractor()
  var muxer: MediaMuxer? = null
  var finished = false
  try {
    extractor.setDataSource(source)
    val output = MediaMuxer(target, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4).also { muxer = it }
    output.setOrientationHint((turn + extraTurn) % 360)

    var video = -1
    var largest = LARGEST_PIECE
    val tracks = mutableMapOf<Int, Int>()
    for (index in 0 until extractor.trackCount) {
      val format = extractor.getTrackFormat(index)
      val type = format.getString(MediaFormat.KEY_MIME) ?: ""
      if (!type.startsWith("video/") && !type.startsWith("audio/")) continue
      if (type.startsWith("video/")) video = index
      if (format.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) {
        largest = maxOf(largest, format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE))
      }
      tracks[index] = output.addTrack(format)
    }
    check(video >= 0) { "The file has no picture" }

    // The full picture at or before the start decides where both picture and sound begin.
    extractor.selectTrack(video)
    extractor.seekTo((fromMs * 1000).toLong(), MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
    val start = extractor.sampleTime
    check(start >= 0) { "There is no picture at that time" }
    tracks.keys.filter { it != video }.forEach { extractor.selectTrack(it) }
    extractor.seekTo(start, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)

    output.start()
    val buffer = ByteBuffer.allocate(largest)
    val info = MediaCodec.BufferInfo()
    val end = (toMs * 1000).toLong()
    val waiting = tracks.keys.toMutableSet()
    while (waiting.isNotEmpty() && extractor.sampleTrackIndex >= 0) {
      val track = extractor.sampleTrackIndex
      val time = extractor.sampleTime
      if (time > end) {
        waiting.remove(track)
      } else if (time >= start) {
        val size = extractor.readSampleData(buffer, 0)
        val full = extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0
        info.set(0, size, time - start, if (full) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0)
        output.writeSampleData(tracks.getValue(track), buffer, info)
      }
      extractor.advance()
    }
    output.stop()
    finished = true
    return start / 1000.0
  } finally {
    extractor.release()
    try {
      muxer?.release()
    } finally {
      if (!finished) File(target).delete()
    }
  }
}
