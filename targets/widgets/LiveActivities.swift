import ActivityKit
import SwiftUI
import WidgetKit

// MARK: - Queue past its target (started and updated by the server)

private func waitText(_ seconds: Int?) -> String {
  guard let seconds else { return "No one waiting" }
  if seconds < 60 { return "Longest \(seconds)s" }
  if seconds < 3600 { return "Longest \(seconds / 60)m \(String(format: "%02d", seconds % 60))s" }
  return "Longest \(seconds / 3600)h \(String(format: "%02d", (seconds / 60) % 60))m"
}

private func inTarget(_ level: Int?) -> String {
  level.map { "\($0)% in target" } ?? "— in target"
}

struct QueueActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: QueueActivityAttributes.self) { context in
      QueueLockScreenView(name: context.attributes.queueName, state: context.state)
        .widgetURL(KoraApp.link("/supervisor"))
    } dynamicIsland: { context in
      let state = context.state
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Label(context.attributes.queueName, systemImage: "person.3.fill")
            .font(.headline)
            .lineLimit(1)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Text("\(state.waiting) waiting").font(.headline).monospacedDigit()
        }
        DynamicIslandExpandedRegion(.bottom) {
          Text(state.breaching ? "\(waitText(state.oldestWaitSeconds)) · \(inTarget(state.serviceLevel))" : "Back within target")
            .font(.subheadline)
            .foregroundStyle(.secondary)
        }
      } compactLeading: {
        Image(systemName: "person.3.fill").foregroundStyle(state.breaching ? Color("KoraCritical") : .primary)
      } compactTrailing: {
        Text("\(state.waiting)").monospacedDigit()
      } minimal: {
        Text("\(state.waiting)").monospacedDigit()
      }
      .widgetURL(KoraApp.link("/supervisor"))
    }
  }
}

private struct QueueLockScreenView: View {
  let name: String
  let state: QueueActivityAttributes.ContentState

  var body: some View {
    HStack(alignment: .center, spacing: 12) {
      VStack(alignment: .leading, spacing: 2) {
        Text(state.breaching ? "\(name) · past target" : "\(name) · back within target")
          .font(.caption.bold())
          .foregroundStyle(state.breaching ? Color("KoraCritical") : .secondary)
        Text("\(state.waiting) waiting").font(.title2.bold()).monospacedDigit()
        Text("\(waitText(state.oldestWaitSeconds)) · \(inTarget(state.serviceLevel))")
          .font(.subheadline)
          .foregroundStyle(.secondary)
      }
      Spacer(minLength: 0)
      Image(systemName: "person.3.fill").font(.title2).foregroundStyle(.secondary)
    }
    .padding(16)
  }
}

// MARK: - The call in progress (started by the app)

struct CallActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: CallActivityAttributes.self) { context in
      CallLockScreenView(attributes: context.attributes, state: context.state)
        .widgetURL(KoraApp.link(""))
    } dynamicIsland: { context in
      let state = context.state
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          Label(context.attributes.title, systemImage: "phone.fill").font(.headline).lineLimit(1)
        }
        DynamicIslandExpandedRegion(.trailing) {
          Text(timerInterval: context.attributes.startedAt...Date.distantFuture, countsDown: false)
            .monospacedDigit()
            .frame(maxWidth: 64)
        }
        DynamicIslandExpandedRegion(.bottom) {
          HStack {
            Text(callStatus(state)).foregroundStyle(.secondary)
            Spacer()
            EndCallButton()
          }
        }
      } compactLeading: {
        Image(systemName: state.muted ? "mic.slash.fill" : "phone.fill")
      } compactTrailing: {
        Text(timerInterval: context.attributes.startedAt...Date.distantFuture, countsDown: false)
          .monospacedDigit()
          .frame(maxWidth: 44)
      } minimal: {
        Image(systemName: "phone.fill")
      }
    }
  }
}

private func callStatus(_ state: CallActivityAttributes.ContentState) -> String {
  if state.onHold { return "On hold" }
  return state.muted ? "Muted" : "On a call"
}

private struct CallLockScreenView: View {
  let attributes: CallActivityAttributes
  let state: CallActivityAttributes.ContentState

  var body: some View {
    HStack(spacing: 12) {
      VStack(alignment: .leading, spacing: 2) {
        Text(attributes.title).font(.headline).lineLimit(1)
        HStack(spacing: 6) {
          if state.muted { Image(systemName: "mic.slash.fill") }
          Text(callStatus(state))
        }
        .font(.subheadline)
        .foregroundStyle(.secondary)
      }
      Spacer(minLength: 0)
      Text(timerInterval: attributes.startedAt...Date.distantFuture, countsDown: false)
        .font(.title3.bold())
        .monospacedDigit()
        .frame(maxWidth: 80)
      EndCallButton()
    }
    .padding(16)
  }
}

/// Opens Kora and ends the call (kora://app/call/end?k=…). The lock screen asks to unlock first.
private struct EndCallButton: View {
  var body: some View {
    if let url = KoraApp.actionLink("/call/end") {
      Link(destination: url) {
        Image(systemName: "phone.down.fill")
          .font(.title3)
          .foregroundStyle(.white)
          .frame(width: 44, height: 44)
          .background(Circle().fill(Color("KoraCritical")))
      }
      .accessibilityLabel("End call")
    }
  }
}
