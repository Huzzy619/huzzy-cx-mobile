import ActivityKit
import ExpoModulesCore
import WidgetKit

/// Kora's widgets and Live Activities on iPhone (M12). See ../README.md.
///
/// - Widgets read one JSON snapshot from the app group; the app writes it and asks for a reload.
/// - The call Live Activity is started, updated and ended here, by the app.
/// - Queue Live Activities are started by the server; here we pass their tokens to JavaScript,
///   which sends them to the API.
public class KoraWidgetsModule: Module {
  private var watcher: AnyObject?

  public func definition() -> ModuleDefinition {
    Name("KoraWidgets")

    Events("onPushToStartToken", "onQueueActivityToken", "onQueueActivityDismissed")

    OnStartObserving {
      guard #available(iOS 16.2, *) else { return }
      let queues = QueueActivityWatcher()
      queues.onStartToken = { [weak self] token in
        self?.sendEvent("onPushToStartToken", ["token": token])
      }
      queues.onToken = { [weak self] activityId, token in
        self?.sendEvent("onQueueActivityToken", ["activityId": activityId, "token": token])
      }
      queues.onDismissed = { [weak self] activityId in
        self?.sendEvent("onQueueActivityDismissed", ["activityId": activityId])
      }
      queues.start()
      self.watcher = queues
    }

    OnStopObserving {
      if #available(iOS 16.2, *) { (self.watcher as? QueueActivityWatcher)?.stop() }
      self.watcher = nil
    }

    // --- Widgets ---

    Function("writeSnapshot") { (json: String) in
      SharedSnapshot.defaults?.set(json, forKey: SharedSnapshot.key)
      WidgetCenter.shared.reloadAllTimelines()
    }

    Function("clearSnapshot") {
      SharedSnapshot.defaults?.removeObject(forKey: SharedSnapshot.key)
      WidgetCenter.shared.reloadAllTimelines()
    }

    // --- Live Activities ---

    Function("areActivitiesEnabled") { () -> Bool in
      guard #available(iOS 16.2, *) else { return false }
      return ActivityAuthorizationInfo().areActivitiesEnabled
    }

    Function("startCallActivity") { (title: String, startedAtMs: Double, muted: Bool, onHold: Bool) in
      guard #available(iOS 16.2, *) else { return }
      CallActivity.start(
        title: title,
        startedAt: Date(timeIntervalSince1970: startedAtMs / 1000),
        muted: muted,
        onHold: onHold
      )
    }

    Function("updateCallActivity") { (muted: Bool, onHold: Bool) in
      guard #available(iOS 16.2, *) else { return }
      CallActivity.update(muted: muted, onHold: onHold)
    }

    Function("endCallActivity") {
      guard #available(iOS 16.2, *) else { return }
      CallActivity.endAll()
    }
  }
}

/// The app group both the app and the widget extension can read: "group.<app bundle id>".
enum SharedSnapshot {
  static let key = "kora.widgets.snapshot"

  static var defaults: UserDefaults? {
    guard let bundleId = Bundle.main.bundleIdentifier else { return nil }
    return UserDefaults(suiteName: "group.\(bundleId)")
  }
}

private func hex(_ data: Data) -> String {
  data.map { String(format: "%02x", $0) }.joined()
}

/// Passes on the tokens of queue Live Activities: the phone's push-to-start token (iOS 17.2+),
/// each running activity's update token, and when the person swipes one away.
@available(iOS 16.2, *)
final class QueueActivityWatcher {
  var onStartToken: ((String) -> Void)?
  var onToken: ((String, String) -> Void)?
  var onDismissed: ((String) -> Void)?

  private var tasks: [Task<Void, Never>] = []
  private var watched = Set<String>()

  func start() {
    for activity in Activity<QueueActivityAttributes>.activities { watch(activity) }
    tasks.append(Task { [weak self] in
      for await activity in Activity<QueueActivityAttributes>.activityUpdates {
        self?.watch(activity)
      }
    })
    if #available(iOS 17.2, *) {
      tasks.append(Task { [weak self] in
        for await data in Activity<QueueActivityAttributes>.pushToStartTokenUpdates {
          self?.onStartToken?(hex(data))
        }
      })
    }
  }

  func stop() {
    tasks.forEach { $0.cancel() }
    tasks = []
    watched = []
  }

  private func watch(_ activity: Activity<QueueActivityAttributes>) {
    guard watched.insert(activity.id).inserted else { return }
    let activityId = activity.attributes.activityId
    tasks.append(Task { [weak self] in
      for await data in activity.pushTokenUpdates {
        self?.onToken?(activityId, hex(data))
      }
    })
    tasks.append(Task { [weak self] in
      for await state in activity.activityStateUpdates where state == .dismissed {
        self?.onDismissed?(activityId)
      }
    })
  }
}

/// The one call Live Activity. Ending also clears any left behind by a crash.
@available(iOS 16.2, *)
enum CallActivity {
  static func start(title: String, startedAt: Date, muted: Bool, onHold: Bool) {
    endAll()
    guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
    let attributes = CallActivityAttributes(title: title, startedAt: startedAt)
    let state = CallActivityAttributes.ContentState(muted: muted, onHold: onHold)
    _ = try? Activity.request(
      attributes: attributes,
      content: ActivityContent(state: state, staleDate: nil),
      pushType: nil
    )
  }

  static func update(muted: Bool, onHold: Bool) {
    let state = CallActivityAttributes.ContentState(muted: muted, onHold: onHold)
    for activity in Activity<CallActivityAttributes>.activities {
      Task { await activity.update(ActivityContent(state: state, staleDate: nil)) }
    }
  }

  static func endAll() {
    for activity in Activity<CallActivityAttributes>.activities {
      Task { await activity.end(nil, dismissalPolicy: .immediate) }
    }
  }
}
