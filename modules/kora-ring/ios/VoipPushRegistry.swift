import Foundation
import PushKit

/// Owns PushKit for the app (M08). Started at launch by `KoraRingAppDelegate`, so a VoIP push
/// that wakes a killed app is handled before JavaScript has loaded.
final class VoipPushRegistry: NSObject, PKPushRegistryDelegate {
  static let shared = VoipPushRegistry()

  private var registry: PKPushRegistry?
  private(set) var token: String?
  /// Set by the module while JavaScript is listening.
  var onToken: ((String) -> Void)?

  func start() {
    guard registry == nil else { return }
    let registry = PKPushRegistry(queue: .main)
    registry.delegate = self
    registry.desiredPushTypes = [.voIP]
    self.registry = registry
  }

  func pushRegistry(_ registry: PKPushRegistry, didUpdate credentials: PKPushCredentials, for type: PKPushType) {
    let token = credentials.token.map { String(format: "%02x", $0) }.joined()
    self.token = token
    onToken?(token)
  }

  func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
    token = nil
  }

  /// Apple's rule (MOB-CALL-10): every VoIP push must report a call before this returns, or iOS
  /// stops delivering them. Stale rings are reported too; JavaScript ends those straight away.
  func pushRegistry(
    _ registry: PKPushRegistry,
    didReceiveIncomingPushWith payload: PKPushPayload,
    for type: PKPushType,
    completion: @escaping () -> Void
  ) {
    let data = payload.dictionaryPayload
    let uuid = (data["ring_id"] as? String) ?? UUID().uuidString
    let caller = (data["caller"] as? String) ?? "Kora call"
    KoraCallKeepBridge.reportIncomingCall(uuid, caller: caller, payload: data, completion: completion)
  }
}

enum CallKitRegion {
  /// Apple doesn't allow CallKit in mainland China (MOB-CALL-52). Without a VoIP token there,
  /// the server rings with a time-sensitive notification instead.
  static var isAvailable: Bool {
    return Locale.current.region?.identifier != "CN"
  }
}
