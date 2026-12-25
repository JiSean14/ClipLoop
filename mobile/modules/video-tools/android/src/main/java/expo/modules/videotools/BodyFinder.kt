package expo.modules.videotools

import android.app.Activity
import android.graphics.Bitmap
import android.os.Handler
import android.os.Looper
import android.view.PixelCopy
import android.view.SurfaceView
import android.view.View
import android.view.ViewGroup
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.pose.Pose
import com.google.mlkit.vision.pose.PoseDetection
import com.google.mlkit.vision.pose.defaults.PoseDetectorOptions
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

private const val LONGER_SIDE = 640

/**
 * Finds a person's joints in the camera picture that is already on the screen. Copying that,
 * instead of asking the camera for one more stream, keeps the recording smooth.
 */
class BodyFinder {
  private val main = Handler(Looper.getMainLooper())
  private val detector = PoseDetection.getClient(
    PoseDetectorOptions.Builder().setDetectorMode(PoseDetectorOptions.STREAM_MODE).build()
  )

  /** `turn` is how many degrees clockwise the picture must be turned to stand upright. */
  fun find(activity: Activity, turn: Int, done: (Result<Map<String, Any>?>) -> Unit) {
    main.post {
      try {
        val surface = findSurface(activity.window.decorView)
          ?: throw IllegalStateException("The camera picture is not on a SurfaceView")
        // The camera is off or still starting.
        if (!surface.holder.surface.isValid || surface.width == 0 || surface.height == 0) {
          return@post done(Result.success(null))
        }
        // CameraX gives the view the camera's own sideways size and stretches it into shape.
        val width = surface.width * abs(surface.scaleX.toDouble())
        val height = surface.height * abs(surface.scaleY.toDouble())
        val scale = LONGER_SIDE / max(width, height)
        val picture = Bitmap.createBitmap(
          (width * scale).roundToInt().coerceAtLeast(1),
          (height * scale).roundToInt().coerceAtLeast(1),
          Bitmap.Config.ARGB_8888
        )
        PixelCopy.request(surface, picture, { result ->
          when (result) {
            PixelCopy.SUCCESS -> detect(picture, turn, done)
            PixelCopy.ERROR_SOURCE_NO_DATA -> done(Result.success(null))
            else -> done(Result.failure(IllegalStateException("Copying the picture failed: $result")))
          }
        }, main)
      } catch (error: Exception) {
        done(Result.failure(error))
      }
    }
  }

  fun close() = detector.close()

  private fun detect(picture: Bitmap, turn: Int, done: (Result<Map<String, Any>?>) -> Unit) {
    val sideways = turn == 90 || turn == 270
    val width = if (sideways) picture.height else picture.width
    val height = if (sideways) picture.width else picture.height
    try {
      detector.process(InputImage.fromBitmap(picture, turn))
        .addOnSuccessListener { done(Result.success(joints(it, width, height))) }
        .addOnFailureListener { done(Result.failure(it)) }
    } catch (error: Exception) {
      done(Result.failure(error))
    }
  }

  /** In parts of the longer side, so that distances mean the same in both directions. */
  private fun joints(pose: Pose, width: Int, height: Int): Map<String, Any>? {
    val longer = max(width, height).toDouble()
    val joints = pose.allPoseLandmarks.sortedBy { it.landmarkType }.map {
      mapOf(
        "x" to it.position.x / longer,
        "y" to it.position.y / longer,
        "sure" to it.inFrameLikelihood.toDouble()
      )
    }
    if (joints.isEmpty()) return null
    return mapOf("joints" to joints, "width" to width / longer, "height" to height / longer)
  }

  private fun findSurface(view: View): SurfaceView? {
    if (view is SurfaceView) return view
    if (view !is ViewGroup) return null
    for (index in 0 until view.childCount) findSurface(view.getChildAt(index))?.let { return it }
    return null
  }
}
