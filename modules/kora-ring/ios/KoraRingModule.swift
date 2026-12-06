import ExpoModulesCore

/// JavaScript side of PushKit: the VoIP token and whether CallKit is allowed. The ring itself
/// never waits for JavaScript (see VoipPushRegistry).
public class KoraRingModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KoraRing")

    Events("onVoipToken")

    OnStartObserving {
      VoipPushRegistry.shared.onToken = { [weak self] token in
        self?.sendEvent("onVoipToken", ["token": token])
      }
    }

    OnStopObserving {
      VoipPushRegistry.shared.onToken = nil
    }

    Function("getVoipToken") { () -> String? in
      VoipPushRegistry.shared.token
    }

    Function("isCallKitAvailable") { () -> Bool in
      CallKitRegion.isAvailable
    }
  }
}
