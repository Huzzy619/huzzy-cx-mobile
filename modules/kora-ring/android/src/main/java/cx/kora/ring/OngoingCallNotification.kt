package cx.kora.ring

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person

/**
 * The call in progress on Android (M12, MOB-SCOPE-07): an ongoing CallStyle notification with a
 * running timer, Mute / Unmute and Hang up.
 *
 * It replaces CallKeep's plain "Kora call in progress" notification: same id (128) and channel
 * ("calls"), so it stays the call's foreground-service notification, which Android requires of
 * an ongoing CallStyle. The title is generic, never the caller.
 */
object OngoingCallNotification {
  // react-native-callkeep: Constants.FOREGROUND_SERVICE_NOTIFICATION_ID and our channelId
  // (src/features/calling/system-call.ts).
  private const val NOTIFICATION_ID = 128
  private const val CHANNEL_ID = "calls"

  fun show(context: Context, uuid: String, title: String, startedAtMs: Long, muted: Boolean) {
    val person = Person.Builder().setName(title).setImportant(true).build()
    val style = NotificationCompat.CallStyle.forOngoingCall(person, action(context, RingAction.HANG_UP, uuid))
    val muteLabel = if (muted) "Unmute" else "Mute"
    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(title)
      .setContentText(if (muted) "On a call · muted" else "On a call")
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setUsesChronometer(true)
      .setWhen(startedAtMs)
      .setContentIntent(openCall(context, uuid))
      .setStyle(style)
      .addAction(0, muteLabel, action(context, RingAction.MUTE, uuid))
      .build()
    try {
      NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification)
    } catch (_: SecurityException) {
      // Notifications are off for Kora: the call carries on without it.
    } catch (_: IllegalArgumentException) {
      // No foreground service holds the id yet (call ending): Android refuses an ongoing CallStyle.
    }
  }

  /** Hang up and mute work without opening the app. */
  private fun action(context: Context, name: String, uuid: String): PendingIntent {
    val intent = Intent(context, RingActionReceiver::class.java)
    RingAction.put(intent, name, uuid)
    return PendingIntent.getBroadcast(
      context,
      (name + uuid).hashCode(),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  /** Tapping the notification opens the call screen. */
  private fun openCall(context: Context, uuid: String): PendingIntent {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    RingAction.put(launch, RingAction.SHOW, uuid)
    return PendingIntent.getActivity(
      context,
      (RingAction.SHOW + "ongoing" + uuid).hashCode(),
      launch,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }
}
