package com.aurax.fit.storyshare

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Hands a PNG to Instagram or Facebook Stories as a sticker layer.
 *
 * The regular share sheet sends a flat image, and most targets either show its
 * transparent areas as black or re-encode it to JPEG. The Stories intents take
 * the file as `interactive_asset_uri` instead, which keeps the alpha channel so
 * the card sits on top of whatever photo or background the user picks.
 */
private data class StoryTarget(
  val packageName: String,
  val action: String,
  val appIdExtra: String
)

private val TARGETS = mapOf(
  "instagram" to StoryTarget(
    packageName = "com.instagram.android",
    action = "com.instagram.share.ADD_TO_STORY",
    appIdExtra = "source_application"
  ),
  "facebook" to StoryTarget(
    packageName = "com.facebook.katana",
    action = "com.facebook.stories.ADD_TO_STORY",
    appIdExtra = "com.facebook.platform.extra.APPLICATION_ID"
  )
)

class AuraStoryShareModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("AuraStoryShare")

    AsyncFunction<List<String>>("getAvailableTargetsAsync") {
      TARGETS.filter { (_, target) -> resolves(buildIntent(target)) }.keys.toList()
    }

    AsyncFunction(
      "shareStickerAsync"
    ) { targetId: String, fileUri: String, appId: String?, topColor: String, bottomColor: String ->
      val target = TARGETS[targetId] ?: return@AsyncFunction false
      val activity = appContext.currentActivity ?: return@AsyncFunction false

      val path = Uri.parse(fileUri).path ?: return@AsyncFunction false
      // expo-file-system's own provider already exposes the cache directory,
      // which is where the exported card is written.
      val contentUri = FileProvider.getUriForFile(
        context,
        "${context.packageName}.FileSystemFileProvider",
        File(path)
      )

      val intent = buildIntent(target).apply {
        putExtra(target.appIdExtra, appId ?: context.packageName)
        putExtra("interactive_asset_uri", contentUri)
        putExtra("top_background_color", topColor)
        putExtra("bottom_background_color", bottomColor)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }

      if (!resolves(intent)) {
        return@AsyncFunction false
      }

      // The URI travels as an extra, not as the intent's data, so the flag
      // above does not cover it; the grant has to be made explicitly.
      activity.grantUriPermission(
        target.packageName,
        contentUri,
        Intent.FLAG_GRANT_READ_URI_PERMISSION
      )
      activity.startActivity(intent)
      true
    }
  }

  private fun buildIntent(target: StoryTarget) = Intent(target.action).apply {
    type = "image/png"
    setPackage(target.packageName)
  }

  private fun resolves(intent: Intent) =
    intent.resolveActivity(context.packageManager) != null
}
