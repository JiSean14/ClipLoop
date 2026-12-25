package expo.modules.videotools

import android.graphics.Bitmap
import android.graphics.Color
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * On a phone or a virtual one. Every clip but `lively` is two seconds of red above blue, so a picture
 * tells which way up it is. `tall` also says where it was filmed.
 */
@RunWith(AndroidJUnit4::class)
class ReelTest {
  private val instrumentation = InstrumentationRegistry.getInstrumentation()
  private val context = instrumentation.targetContext
  private val folder = File(context.cacheDir, "reel-test").apply { mkdirs() }
  private val target = File(folder, "reel.mp4")

  @After
  fun tidy() {
    folder.deleteRecursively()
  }

  private fun clip(name: String): String {
    val file = File(folder, "$name.mp4")
    instrumentation.context.assets.open("$name.mp4").use { from -> file.outputStream().use(from::copyTo) }
    return file.path
  }

  private fun piece(name: String, fromMs: Int = 0, toMs: Int = 2000, turn: Int = 0) = Piece().also {
    it.path = clip(name)
    it.fromMs = fromMs.toDouble()
    it.toMs = toMs.toDouble()
    it.turn = turn
  }

  private fun make(width: Int, height: Int, vararg pieces: Piece) {
    val done = CompletableFuture<Result<Unit>>()
    instrumentation.runOnMainSync {
      ReelMaker(context).start(pieces.toList(), needsOf(pieces.toList()), target.path, width, height) { done.complete(it) }
    }
    done.get(90, TimeUnit.SECONDS).getOrThrow()
  }

  private fun <T> read(look: (MediaMetadataRetriever) -> T): T {
    val retriever = MediaMetadataRetriever()
    try {
      retriever.setDataSource(target.path)
      return look(retriever)
    } finally {
      retriever.release()
    }
  }

  private fun number(key: Int) = read { it.extractMetadata(key) }?.toInt()
  private fun pictureAt(ms: Long): Bitmap =
    read { it.getFrameAtTime(ms * 1000, MediaMetadataRetriever.OPTION_CLOSEST) }!!

  /** `x` and `y` from 0 to 1. */
  private fun Bitmap.color(x: Double, y: Double): String {
    val pixel = getPixel((x * (width - 1)).toInt(), (y * (height - 1)).toInt())
    val (red, blue) = Color.red(pixel) to Color.blue(pixel)
    return if (red > 128 && blue < 90) "red" else if (blue > 128 && red < 90) "blue" else if (red < 60 && blue < 60) "black" else "other"
  }

  private fun samples(path: String, kind: String): Int {
    val extractor = MediaExtractor()
    try {
      extractor.setDataSource(path)
      val track = (0 until extractor.trackCount).first {
        extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)!!.startsWith(kind)
      }
      extractor.selectTrack(track)
      var count = 0
      while (extractor.sampleTrackIndex >= 0) {
        // The sound of these clips starts a moment before 0, as in many videos. A reel leaves that out.
        if (extractor.sampleTime >= 0) count += 1
        extractor.advance()
      }
      return count
    } finally {
      extractor.release()
    }
  }

  @Test
  fun joiningKeepsEveryPicture() {
    val path = clip("tall")
    assertTrue(joinClips(listOf(path, path, path), target.path, 90, {}, { false }))
    assertEquals(3 * samples(path, "video/"), samples(target.path, "video/"))
    assertEquals(3 * samples(path, "audio/"), samples(target.path, "audio/"))
    assertEquals(90, number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION))
    assertEquals(6000.0, number(MediaMetadataRetriever.METADATA_KEY_DURATION)!!.toDouble(), 200.0)
    assertNull(read { it.extractMetadata(MediaMetadataRetriever.METADATA_KEY_LOCATION) })
  }

  @Test
  fun clipsThatDifferAreNotJoined() {
    assertFalse(joinClips(listOf(clip("tall"), clip("wide")), target.path, 0, {}, { false }))
    assertFalse(joinClips(listOf(clip("tall"), clip("silent")), target.path, 0, {}, { false }))
    assertFalse(target.exists())
  }

  @Test
  fun joiningCanBeStopped() {
    val path = clip("tall")
    assertTrue(runCatching { joinClips(listOf(path, path), target.path, 0, {}, { true }) }.isFailure)
    assertFalse(target.exists())
  }

  @Test
  fun differentClipsBecomeOneReel() {
    make(180, 320, piece("tall", 500, 1500), piece("wide"), piece("wide", turn = 90), piece("silent", 0, 1000))
    val turned = number(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)!! % 180 != 0
    val size = listOf(
      number(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH),
      number(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
    )
    assertEquals(if (turned) listOf(320, 180) else listOf(180, 320), size)
    assertEquals(6000.0, number(MediaMetadataRetriever.METADATA_KEY_DURATION)!!.toDouble(), 250.0)
    assertEquals("yes", read { it.extractMetadata(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) })
    assertNull(read { it.extractMetadata(MediaMetadataRetriever.METADATA_KEY_LOCATION) })

    // Filling the frame.
    pictureAt(500).run { assertEquals(listOf("red", "blue"), listOf(color(0.5, 0.1), color(0.5, 0.9))) }
    // Whole, with black above and below.
    pictureAt(2000).run {
      assertEquals("black", color(0.5, 0.1))
      assertEquals("black", color(0.5, 0.9))
      assertEquals(listOf("red", "blue"), listOf(color(0.05, 0.42), color(0.95, 0.58)))
    }
    // A quarter turn clockwise brings the top to the right.
    pictureAt(4000).run { assertEquals(listOf("blue", "red"), listOf(color(0.1, 0.5), color(0.9, 0.5))) }
    pictureAt(5500).run { assertEquals(listOf("red", "blue"), listOf(color(0.5, 0.1), color(0.5, 0.9))) }
  }

  @Test
  fun soundIsAsRichAsTheRichestClip() {
    // The first is mono and the second stereo, at 200 thousand bits a second.
    make(180, 320, piece("tall"), piece("stereo"))
    val extractor = MediaExtractor()
    extractor.setDataSource(target.path)
    val sound = (0 until extractor.trackCount).map { extractor.getTrackFormat(it) }
      .first { it.getString(MediaFormat.KEY_MIME)!!.startsWith("audio/") }
    extractor.release()
    assertEquals(2, sound.getInteger(MediaFormat.KEY_CHANNEL_COUNT))
    assertEquals(48_000, sound.getInteger(MediaFormat.KEY_SAMPLE_RATE))
    val needs = needsOf(listOf(piece("tall"), piece("stereo")))
    assertTrue("Asked for ${needs.soundRate}", needs.soundRate >= 200_000)
    assertTrue("Asked for ${needs.videoRate}", needs.videoRate >= 1_000_000)
  }

  @Test
  fun aPlaceWrittenTheWayIphonesDoIsLeftOut() {
    assertTrue(File(clip("placed")).readBytes().contains("+01.3000+103.8000"))
    make(180, 320, piece("placed", 0, 1000))
    val made = target.readBytes()
    assertFalse(made.contains("+01.3000+103.8000"))
    assertFalse(made.contains("location"))
  }

  private fun ByteArray.contains(words: String) = String(this, Charsets.ISO_8859_1).contains(words)

  @Test
  fun makingCanBeStopped() {
    val pieces = List(5) { piece("lively") }
    val done = CompletableFuture<Result<Unit>>()
    instrumentation.runOnMainSync {
      val maker = ReelMaker(context)
      maker.start(pieces, needsOf(pieces), target.path, 320, 180) { done.complete(it) }
      maker.cancel()
    }
    assertTrue(done.get(20, TimeUnit.SECONDS).isFailure)
    assertFalse(target.exists())
  }

  @Test
  fun measuringTellsStillFromLively() {
    val still = measureClip(clip("tall")) { false }
    val lively = measureClip(clip("lively")) { false }
    val silent = measureClip(clip("silent")) { false }
    for (measured in listOf(still, lively, silent)) {
      assertEquals(20.0, measured.getValue("atMs").size.toDouble(), 2.0)
      assertEquals(1, measured.values.map { it.size }.distinct().size)
    }
    assertTrue(still.getValue("movement").max() < 0.01)
    assertTrue(still.getValue("shiftX").all { it == 0.0 })
    assertTrue(lively.getValue("movement").average() > 0.01)
    assertTrue(lively.getValue("light").average() in 0.2..0.8)
    assertTrue(lively.getValue("sound").average() > 0.02)
    assertTrue(silent.getValue("sound").all { it == 0.0 })
  }
}
