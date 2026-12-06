package cx.kora.widgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.view.View
import android.widget.RemoteViews

/**
 * One home-screen widget (classic RemoteViews: no Compose needed, light on low-end phones).
 * Tapping it opens the matching screen; the "day" widget also has "Go available".
 */
abstract class KoraWidget(private val kind: String) : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    val views = render(context, Snapshot.card(context, kind))
    ids.forEach { manager.updateAppWidget(it, views) }
  }

  private fun render(context: Context, card: WidgetCard): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.kora_widget)
    views.setTextViewText(R.id.kora_widget_title, card.title)
    views.setTextViewText(R.id.kora_widget_value, card.value)
    views.setTextViewText(R.id.kora_widget_detail, card.detail)
    if (card.alert.isNullOrEmpty()) {
      views.setViewVisibility(R.id.kora_widget_alert, View.GONE)
    } else {
      views.setViewVisibility(R.id.kora_widget_alert, View.VISIBLE)
      views.setTextViewText(R.id.kora_widget_alert, card.alert)
    }
    views.setOnClickPendingIntent(R.id.kora_widget_root, open(context, card.link, 0))
    if (card.actionLabel.isNullOrEmpty() || card.actionLink.isNullOrEmpty()) {
      views.setViewVisibility(R.id.kora_widget_action, View.GONE)
    } else {
      views.setViewVisibility(R.id.kora_widget_action, View.VISIBLE)
      views.setTextViewText(R.id.kora_widget_action, card.actionLabel)
      views.setOnClickPendingIntent(R.id.kora_widget_action, open(context, card.actionLink, 1))
    }
    return views
  }

  /** A kora:// link into the app. Request codes differ per widget kind and button. */
  private fun open(context: Context, link: String, button: Int): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(link))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    val code = kind.hashCode() * 10 + button
    return PendingIntent.getActivity(
      context,
      code,
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  companion object {
    private val PROVIDERS = listOf(QueueWidget::class.java, FleetWidget::class.java, DayWidget::class.java)

    /** Redraw every placed Kora widget from the latest snapshot. */
    fun refreshAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      for (provider in PROVIDERS) {
        val ids = manager.getAppWidgetIds(ComponentName(context, provider))
        if (ids.isEmpty()) continue
        val intent = Intent(context, provider)
          .setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
          .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
        context.sendBroadcast(intent)
      }
    }
  }
}

class QueueWidget : KoraWidget("queue")

class FleetWidget : KoraWidget("fleet")

class DayWidget : KoraWidget("day")
