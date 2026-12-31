package rocks.sackof.gizzolith

import android.content.Intent
import android.os.Bundle
import android.view.View
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsCompat.Type
import androidx.core.view.updatePadding

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    ignoreRepeatedShare(savedInstanceState)
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    keepClearOfSystemBars()
  }

  /** Android starts a recreated activity, or one from the recent apps, with the same intent as the first time. */
  private fun ignoreRepeatedShare(savedInstanceState: Bundle?) {
    val isFromRecentApps = intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0
    val isRepeated = savedInstanceState != null || isFromRecentApps
    if (isRepeated && intent.action == Intent.ACTION_SEND) {
      intent = Intent(intent).setAction(Intent.ACTION_MAIN)
    }
  }

  /** Android draws apps beneath its bars and keyboard, and the page doesn't know where those are. */
  private fun keepClearOfSystemBars() {
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val covered = insets.getInsets(Type.systemBars() or Type.displayCutout() or Type.ime())
      view.updatePadding(covered.left, covered.top, covered.right, covered.bottom)
      WindowInsetsCompat.CONSUMED
    }
  }
}
