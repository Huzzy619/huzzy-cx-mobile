package cx.kora.ring

import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.PowerManager
import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * JavaScript side of Android ringing: show and dismiss the incoming-call notification, pass on
 * Answer / Decline, and the checks behind "Make sure calls ring" (M08).
 */
class KoraRingModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("KoraRing")

    Events("onRingAction")

    OnCreate {
      RingEvents.listener = { action -> sendEvent("onRingAction", action.toMap()) }
    }

    OnDestroy {
      RingEvents.listener = null
    }

    // Answer (or the lock-screen full-screen intent) while the app was already running.
    OnNewIntent { intent ->
      val action = RingAction.from(intent) ?: return@OnNewIntent
      RingAction.clear(intent)
      showOverLockScreen()
      sendEvent("onRingAction", action.toMap())
    }

    Function("showIncomingCall") { uuid: String, caller: String, timeoutMs: Double ->
      IncomingCallNotification.show(context, uuid, caller, timeoutMs.toLong())
    }

    Function("showOngoingCall") { uuid: String, title: String, startedAtMs: Double, muted: Boolean ->
      OngoingCallNotification.show(context, uuid, title, startedAtMs.toLong(), muted)
    }

    Function("dismissIncomingCall") { uuid: String ->
      IncomingCallNotification.dismiss(context, uuid)
    }

    // Answer that cold-started the app: read once from the launch intent.
    Function("takeLaunchAction") {
      val intent = appContext.currentActivity?.intent
      val action = RingAction.from(intent) ?: return@Function null
      intent?.let(RingAction::clear)
      showOverLockScreen()
      action.toMap()
    }

    // The call is over: the app goes back behind the lock screen.
    Function("releaseLockScreen") {
      val activity = appContext.currentActivity ?: return@Function
      activity.runOnUiThread {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
          activity.setShowWhenLocked(false)
          activity.setTurnScreenOn(false)
        }
      }
    }

    Function("canUseFullScreenIntent") {
      if (Build.VERSION.SDK_INT < 34) return@Function true
      context.getSystemService(NotificationManager::class.java).canUseFullScreenIntent()
    }

    Function("isIgnoringBatteryOptimizations") {
      val power = context.getSystemService(PowerManager::class.java)
      power.isIgnoringBatteryOptimizations(context.packageName)
    }

    Function("openFullScreenIntentSettings") {
      if (Build.VERSION.SDK_INT < 34) return@Function
      openSettings(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, withPackage = true)
    }

    Function("openBatteryOptimizationSettings") {
      openSettings(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS, withPackage = false)
    }
  }

  /** A ringing call must be visible on a locked phone and wake the screen. */
  private fun showOverLockScreen() {
    val activity = appContext.currentActivity ?: return
    activity.runOnUiThread {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
        activity.setShowWhenLocked(true)
        activity.setTurnScreenOn(true)
      }
    }
  }

  private fun openSettings(action: String, withPackage: Boolean) {
    val intent = Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (withPackage) intent.data = Uri.parse("package:${context.packageName}")
    context.startActivity(intent)
  }
}
