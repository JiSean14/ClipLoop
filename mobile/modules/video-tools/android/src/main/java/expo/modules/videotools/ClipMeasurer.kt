package expo.modules.videotools

import android.graphics.ImageFormat
import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import java.nio.ByteOrder
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.sqrt

/** Ten looks a second: enough to tell shake from movement. */
private const val STEP_US = 100_000L
private const val LONGER_SIDE = 160
private const val FARTHEST_SHIFT = 12
private const val WAIT_US = 10_000L
private const val PATIENCE_NS = 10_000_000_000L

/** A small gray copy of a picture. `sharp` is measured on the full one, before it is made small. */
private class Small(val width: Int, val height: Int, val gray: IntArray, val sharp: Double) {
  val light = gray.average() / 255
  val columns = DoubleArray(width) { x -> (0 until height).sumOf { y -> gray[y * width + x] }.toDouble() / height }
  val rows = DoubleArray(height) { y -> (0 until width).sumOf { x -> gray[y * width + x] }.toDouble() / width }
}

/**
 * Looks through a clip ten times a second. Every list has one number for each look:
 * `atMs`; `light`, 0 to 1; `sharp`, about 0.25 for a blur and nearer 1 for crisp edges; `shiftX` and
 * `shiftY`, how far the whole picture moved, in parts of its longer side; `movement`, what still
 * changed after that shift; `sound`, loudness from 0 to 1. It only measures. Choosing is done elsewhere.
 */
fun measureClip(path: String, cancelled: () -> Boolean): Map<String, List<Double>> {
  val names = listOf("atMs", "light", "sharp", "shiftX", "shiftY", "movement", "sound")
  val found = names.associateWith { mutableListOf<Double>() }
  fun note(name: String, value: Double) = found.getValue(name).add(value)

  var before: Small? = null
  var nextLook = 0L
  decode(path, "video/", cancelled) { codec, index, info ->
    if (info.size > 0 && info.presentationTimeUs >= nextLook) {
      codec.getOutputImage(index)?.use { image ->
        nextLook = max(nextLook + STEP_US, info.presentationTimeUs)
        val now = makeSmall(image)
        val last = before
        val dx = if (last == null) 0 else bestShift(last.columns, now.columns)
        val dy = if (last == null) 0 else bestShift(last.rows, now.rows)
        note("atMs", info.presentationTimeUs / 1000.0)
        note("light", now.light)
        note("sharp", now.sharp)
        note("shiftX", dx.toDouble() / LONGER_SIDE)
        note("shiftY", dy.toDouble() / LONGER_SIDE)
        note("movement", if (last == null) 0.0 else changeAfterShift(last, now, dx, dy))
        before = now
      }
    }
  }

  val loudness = loudness(path, cancelled)
  found.getValue("atMs").toList().forEach { at ->
    note("sound", loudness.getOrElse((at * 1000 / STEP_US).toInt()) { 0.0 })
  }
  return found
}

private fun makeSmall(image: Image): Small {
  val plane = image.planes[0]
  val crop = image.cropRect
  val deep = image.format == ImageFormat.YCBCR_P010
  val buffer = plane.buffer
  fun gray(x: Int, y: Int): Int {
    val at = (crop.top + y) * plane.rowStride + (crop.left + x) * plane.pixelStride
    return buffer.get(if (deep) at + 1 else at).toInt() and 0xFF
  }

  val (fullWidth, fullHeight) = crop.width() to crop.height()
  val step = max(fullWidth, fullHeight).toDouble() / LONGER_SIDE
  val width = max(1, (fullWidth / step).toInt())
  val height = max(1, (fullHeight / step).toInt())
  // An edge rises over a short way when it is sharp, and over a long way when it is not.
  val short = max(1, max(fullWidth, fullHeight) / 960)
  val long = short * 4
  var near = 0L
  var far = 0L
  val half = (step / 4).toInt()
  val pixels = IntArray(width * height) { index ->
    val x = ((index % width + 0.5) * step).toInt().coerceIn(half, max(half, fullWidth - 1 - half))
    val y = ((index / width + 0.5) * step).toInt().coerceIn(half, max(half, fullHeight - 1 - half))
    val here = gray(x, y)
    if (x + long < fullWidth && y + long < fullHeight) {
      near += abs(gray(x + short, y) - here) + abs(gray(x, y + short) - here)
      far += abs(gray(x + long, y) - here) + abs(gray(x, y + long) - here)
    }
    (gray(x - half, y - half) + gray(x + half, y - half) + gray(x - half, y + half) + gray(x + half, y + half)) / 4
  }
  return Small(width, height, pixels, if (far > 0) near.toDouble() / far else 0.0)
}

/** How far the second row of numbers lies to the right of the first. */
private fun bestShift(a: DoubleArray, b: DoubleArray): Int {
  val farthest = minOf(FARTHEST_SHIFT, a.size / 4)
  // Brightness that changes everywhere is not movement.
  val lighter = b.average() - a.average()
  fun difference(shift: Int): Double {
    val from = max(0, -shift)
    val to = minOf(a.size, a.size - shift)
    return (from until to).sumOf { abs(b[it + shift] - a[it] - lighter) } / (to - from)
  }
  // On a tie, as with a plain wall, the smaller shift is right.
  return (-farthest..farthest).sortedBy { abs(it) }.minBy { difference(it) }
}

private fun changeAfterShift(a: Small, b: Small, dx: Int, dy: Int): Double {
  if (a.width != b.width || a.height != b.height) return 0.0
  val lighter = (b.light - a.light) * 255
  var sum = 0.0
  var count = 0
  for (y in max(0, -dy) until minOf(a.height, a.height - dy)) {
    for (x in max(0, -dx) until minOf(a.width, a.width - dx)) {
      sum += abs(b.gray[(y + dy) * b.width + x + dx] - a.gray[y * a.width + x] - lighter)
      count += 1
    }
  }
  return if (count > 0) sum / count / 255 else 0.0
}

/** Loudness of each tenth of a second, 0 to 1. Empty when the clip has no sound. */
private fun loudness(path: String, cancelled: () -> Boolean): List<Double> {
  val sums = mutableListOf<Double>()
  val counts = mutableListOf<Int>()
  decode(path, "audio/", cancelled) { codec, index, info ->
    val samples = codec.getOutputBuffer(index)
    if (samples != null && info.size > 0) {
      samples.position(info.offset).limit(info.offset + info.size)
      val numbers = samples.slice().order(ByteOrder.nativeOrder()).asShortBuffer()
      // A piece is about 20 ms, so it belongs to one tenth.
      val slot = (max(0, info.presentationTimeUs) / STEP_US).toInt()
      while (sums.size <= slot) {
        sums.add(0.0)
        counts.add(0)
      }
      while (numbers.hasRemaining()) {
        val value = numbers.get() / 32768.0
        sums[slot] += value * value
        counts[slot] += 1
      }
    }
  }
  return sums.mapIndexed { slot, sum -> if (counts[slot] > 0) sqrt(sum / counts[slot]) else 0.0 }
}

/** Runs one track through the phone's decoder. Does nothing when the clip has no such track. */
private fun decode(
  path: String,
  kind: String,
  cancelled: () -> Boolean,
  look: (MediaCodec, Int, MediaCodec.BufferInfo) -> Unit
) {
  val extractor = MediaExtractor()
  var codec: MediaCodec? = null
  try {
    extractor.setDataSource(path)
    val track = (0 until extractor.trackCount).firstOrNull {
      extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith(kind) == true
    } ?: return
    val format = extractor.getTrackFormat(track)
    if (kind == "video/") {
      format.setInteger(
        MediaFormat.KEY_COLOR_FORMAT,
        MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible
      )
    }
    extractor.selectTrack(track)
    val decoder = MediaCodec.createDecoderByType(format.getString(MediaFormat.KEY_MIME)!!).also { codec = it }
    decoder.configure(format, null, null, 0)
    decoder.start()

    val info = MediaCodec.BufferInfo()
    var allSent = false
    var lastSign = System.nanoTime()
    while (true) {
      check(!cancelled()) { "Cancelled" }
      check(System.nanoTime() - lastSign < PATIENCE_NS) { "The phone stopped reading the clip" }
      if (!allSent) {
        val input = decoder.dequeueInputBuffer(WAIT_US)
        if (input >= 0) {
          val size = extractor.readSampleData(decoder.getInputBuffer(input)!!, 0)
          allSent = size < 0
          if (allSent) {
            decoder.queueInputBuffer(input, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
          } else {
            decoder.queueInputBuffer(input, 0, size, extractor.sampleTime, 0)
            extractor.advance()
          }
        }
      }
      val output = decoder.dequeueOutputBuffer(info, if (allSent) WAIT_US else 0)
      if (output >= 0) {
        lastSign = System.nanoTime()
        look(decoder, output, info)
        decoder.releaseOutputBuffer(output, false)
        if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) return
      }
    }
  } finally {
    codec?.release()
    extractor.release()
  }
}
