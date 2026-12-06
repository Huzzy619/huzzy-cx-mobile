package cx.kora.widgets

import android.content.Context
import org.json.JSONObject

/** What one widget shows. Every string comes worded from the app. */
data class WidgetCard(
  val title: String,
  val value: String,
  val detail: String,
  /** A short warning ("Past target", "Credits low"), or null. */
  val alert: String?,
  val link: String,
  val actionLabel: String?,
  val actionLink: String?,
)

/**
 * The snapshot the app writes after each refresh (format: src/lib/widgets/model.ts). Kept in the
 * app's private preferences; cleared on sign-out and on switching organisation.
 */
object Snapshot {
  private const val PREFS = "kora_widgets"
  private const val KEY = "snapshot"
  /** After this long without a refresh the widget asks to open Kora instead of showing old numbers. */
  private const val STALE_MS = 60 * 60 * 1000L

  fun write(context: Context, json: String) {
    prefs(context).edit().putString(KEY, json).apply()
  }

  fun clear(context: Context) {
    prefs(context).edit().remove(KEY).apply()
  }

  fun card(context: Context, kind: String, now: Long = System.currentTimeMillis()): WidgetCard {
    val snapshot = read(context)
    val openApp = snapshot?.optString("appLink").orEmpty().ifEmpty { "kora://app" }
    if (snapshot == null || !snapshot.optBoolean("signedIn")) {
      return WidgetCard("Kora", "Sign in to Kora", "Your numbers show here once you sign in.", null, openApp, null, null)
    }
    val widget = snapshot.optJSONObject("widgets")?.optJSONObject(kind)
      ?: return WidgetCard("Kora", "Not for your role", "Open Kora for your own view.", null, openApp, null, null)
    val stale = now - snapshot.optLong("updatedAt") > STALE_MS
    val action = widget.optJSONObject("action")
    return WidgetCard(
      title = widget.optString("title"),
      value = widget.optString("value"),
      detail = if (stale) "Open Kora to refresh" else widget.optString("detail"),
      alert = if (stale || widget.isNull("alert")) null else widget.optString("alert"),
      link = widget.optString("link").ifEmpty { openApp },
      actionLabel = action?.optString("label"),
      actionLink = action?.optString("link"),
    )
  }

  private fun read(context: Context): JSONObject? {
    val raw = prefs(context).getString(KEY, null) ?: return null
    return runCatching { JSONObject(raw) }.getOrNull()
  }

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
}
