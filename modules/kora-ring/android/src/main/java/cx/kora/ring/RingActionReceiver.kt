package cx.kora.ring

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Buttons that work without opening the app: Decline on the ringing notification (stop ringing
 * now), and Hang up / Mute on the ongoing-call notification (M12). JavaScript does the rest.
 */
class RingActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val action = RingAction.from(intent) ?: return
    if (action.action == RingAction.DECLINE) IncomingCallNotification.dismiss(context, action.uuid)
    RingEvents.emit(action)
  }
}
