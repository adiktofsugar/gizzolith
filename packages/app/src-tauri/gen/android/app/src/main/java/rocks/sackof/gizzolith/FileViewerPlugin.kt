package rocks.sackof.gizzolith

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import androidx.core.content.FileProvider
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin
import java.io.File

@InvokeArg
class FileToOpen {
  lateinit var path: String
  lateinit var mediaType: String
}

@TauriPlugin
class FileViewerPlugin(private val activity: Activity) : Plugin(activity) {
  @Command
  fun open(invoke: Invoke) {
    val file = invoke.parseArgs(FileToOpen::class.java)
    // Other apps can't read this app's files, so they get an address with permission for this one.
    val address = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", File(file.path))
    val intent = Intent(Intent.ACTION_VIEW)
      .setDataAndType(address, file.mediaType)
      .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    try {
      activity.startActivity(intent)
      invoke.resolve()
    } catch (_: ActivityNotFoundException) {
      invoke.reject("No app on this device can show it")
    }
  }
}
