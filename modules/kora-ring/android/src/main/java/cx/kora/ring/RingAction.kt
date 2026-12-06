package cx.kora.ring

import android.content.Intent

/**
 * What the agent did with the incoming-call notification. Carried as extras on the intent that
 * opens the app, and handed to JavaScript as { action, uuid }.
 */
data class RingAction(val action: String, val uuid: String) {
  fun toMap() = mapOf("action" to action, "uuid" to uuid)

  companion object {
    const val ANSWER = "answer"
    const val DECLINE = "decline"
    /** The full-screen intent: the phone was locked, so open the app on its ringing screen. */
    const val SHOW = "show"
    /** From the ongoing-call notification (M12). */
    const val HANG_UP = "hangup"
    const val MUTE = "mute"

    private const val EXTRA_ACTION = "cx.kora.ring.ACTION"
    private const val EXTRA_UUID = "cx.kora.ring.UUID"

    fun from(intent: Intent?): RingAction? {
      val action = intent?.getStringExtra(EXTRA_ACTION) ?: return null
      val uuid = intent.getStringExtra(EXTRA_UUID) ?: return null
      return RingAction(action, uuid)
    }

    fun clear(intent: Intent) {
      intent.removeExtra(EXTRA_ACTION)
      intent.removeExtra(EXTRA_UUID)
    }

    fun put(intent: Intent, action: String, uuid: String): Intent =
      intent.putExtra(EXTRA_ACTION, action).putExtra(EXTRA_UUID, uuid)
  }
}

/** Hands actions to the module while JavaScript is running. */
object RingEvents {
  var listener: ((RingAction) -> Unit)? = null

  fun emit(action: RingAction) {
    listener?.invoke(action)
  }
}
