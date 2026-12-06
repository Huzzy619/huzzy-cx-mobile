import ExpoModulesCore

/// Starts PushKit as the app launches, including a background launch caused by a VoIP push.
public class KoraRingAppDelegate: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    if CallKitRegion.isAvailable {
      VoipPushRegistry.shared.start()
    }
    return true
  }
}
