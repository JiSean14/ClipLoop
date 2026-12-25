package expo.modules.videotools

import android.app.Activity

/** The movement tracker is only in the trial app, so the full app carries no Google ML Kit. */
class BodyFinder {
  fun find(activity: Activity, turn: Int, done: (Result<Map<String, Any>?>) -> Unit) =
    done(Result.failure(IllegalStateException("The movement tracker is only in the trial app")))

  fun close() {}
}
