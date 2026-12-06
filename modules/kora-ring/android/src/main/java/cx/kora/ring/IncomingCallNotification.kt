package cx.kora.ring

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person

/**
 * The ringing screen for Android (M08, MOB-CALL-12): a CallStyle notification on its own
 * channel with the phone's ringtone, a full-screen intent for the lock screen, and Answer /
 * Decline. It keeps ringing (FLAG_INSISTENT) until answered, declined, cancelled or expired.
 */
object IncomingCallNotification {
  private const val CHANNEL_ID = "incoming_calls"

  fun show(context: Context, uuid: String, caller: String, timeoutMs: Long) {
    ensureChannel(context)
    val person = Person.Builder().setName(caller).setImportant(true).build()
    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(context.applicationInfo.icon)
      .setContentTitle(caller)
      .setContentText("Incoming call")
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(false)
      .setTimeoutAfter(timeoutMs)
      .setFullScreenIntent(openApp(context, RingAction.SHOW, uuid), true)
      .setStyle(
        NotificationCompat.CallStyle.forIncomingCall(
          person,
          decline(context, uuid),
          openApp(context, RingAction.ANSWER, uuid),
        ),
      )
      .build()
    notification.flags = notification.flags or android.app.Notification.FLAG_INSISTENT

    try {
      NotificationManagerCompat.from(context).notify(idFor(uuid), notification)
    } catch (_: SecurityException) {
      // Notifications are off for Kora: "Make sure calls ring" shows the fix.
    }
  }

  fun dismiss(context: Context, uuid: String) {
    NotificationManagerCompat.from(context).cancel(idFor(uuid))
  }

  private fun idFor(uuid: String) = uuid.hashCode()

  /** Answer and the full-screen intent both open the app, which then takes over. */
  private fun openApp(context: Context, action: String, uuid: String): PendingIntent {
    val launch = context.packageManager.getLaunchIntentForPackage(context.packageName)
      ?: Intent()
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    RingAction.put(launch, action, uuid)
    return PendingIntent.getActivity(
      context,
      requestCode(action, uuid),
      launch,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  /** Decline works without opening the app. */
  private fun decline(context: Context, uuid: String): PendingIntent {
    val intent = Intent(context, RingActionReceiver::class.java)
    RingAction.put(intent, RingAction.DECLINE, uuid)
    return PendingIntent.getBroadcast(
      context,
      requestCode(RingAction.DECLINE, uuid),
      intent,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
  }

  private fun requestCode(action: String, uuid: String) = (action + uuid).hashCode()

  private fun ensureChannel(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(NotificationManager::class.java)
    if (manager.getNotificationChannel(CHANNEL_ID) != null) return
    val channel = NotificationChannel(CHANNEL_ID, "Incoming calls", NotificationManager.IMPORTANCE_HIGH)
    channel.description = "Customer calls ringing this phone"
    channel.setSound(
      RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build(),
    )
    channel.enableVibration(true)
    channel.vibrationPattern = longArrayOf(0, 800, 600, 800)
    channel.lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
    manager.createNotificationChannel(channel)
  }
}
