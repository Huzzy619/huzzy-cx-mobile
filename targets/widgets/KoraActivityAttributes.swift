// Shared with targets/widgets/KoraActivityAttributes.swift: the two files must stay identical
// (ActivityKit matches the app's and the widget's types by name). A Jest test checks this.

import ActivityKit
import Foundation

/// A queue past its wait target (M12). Started and updated by the server with pushes; the field
/// names match the API's payload. Aggregate numbers only, never a customer.
struct QueueActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var waiting: Int
    var oldestWaitSeconds: Int?
    var targetWaitSeconds: Int
    var serviceLevel: Int?
    var breaching: Bool
  }

  var activityId: String
  var queueName: String
}

/// The call in progress (M12). Started by the app; the title is generic, never the caller.
struct CallActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var muted: Bool
    var onHold: Bool
  }

  var title: String
  var startedAt: Date
}
