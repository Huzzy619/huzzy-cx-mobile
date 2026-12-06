import Foundation
import WidgetKit

/// One widget's content. Every string comes worded from the app (src/lib/widgets/model.ts).
struct WidgetCard: Codable {
  struct Action: Codable {
    let label: String
    let link: String
  }

  let title: String
  let value: String
  let detail: String
  /// A short warning ("Past target", "Credits low"), or nil.
  let alert: String?
  let link: String
  let action: Action?
}

/// The snapshot the app writes after each refresh.
struct WidgetSnapshot: Codable {
  let v: Int
  let signedIn: Bool
  /// Milliseconds since 1970.
  let updatedAt: Double
  let appLink: String
  let widgets: [String: WidgetCard]
  /// The install's link key: links that act (End call) carry it as `k=` (M13).
  let linkKey: String?
}

/// Where the snapshot lives, and the app's URL scheme. This extension's bundle id is
/// "<app bundle id>.widgets"; the app group is "group.<app bundle id>".
enum KoraApp {
  static let snapshotKey = "kora.widgets.snapshot"

  static var bundleId: String {
    let id = Bundle.main.bundleIdentifier ?? "cx.kora.app.widgets"
    return id.components(separatedBy: ".").dropLast().joined(separator: ".")
  }

  /// Matches app.config.ts: kora-dev, kora-staging, kora.
  static var scheme: String {
    if bundleId.hasSuffix(".dev") { return "kora-dev" }
    if bundleId.hasSuffix(".staging") { return "kora-staging" }
    return "kora"
  }

  static func link(_ path: String) -> URL? {
    URL(string: "\(scheme)://app\(path)")
  }

  /// A link that does something in the app. Without the key the app only opens.
  static func actionLink(_ path: String) -> URL? {
    guard let key = readSnapshot()?.linkKey, !key.isEmpty else { return link(path) }
    return URL(string: "\(scheme)://app\(path)?k=\(key)")
  }

  static func readSnapshot() -> WidgetSnapshot? {
    guard
      let json = UserDefaults(suiteName: "group.\(bundleId)")?.string(forKey: snapshotKey),
      let data = json.data(using: .utf8)
    else { return nil }
    return try? JSONDecoder().decode(WidgetSnapshot.self, from: data)
  }
}

/// What a widget shows now. Same rules as Snapshot.kt on Android.
struct CardEntry: TimelineEntry {
  let date: Date
  let card: WidgetCard

  /// After this long without a refresh, ask to open Kora instead of showing old numbers.
  static let staleAfter: TimeInterval = 60 * 60

  static func current(kind: String, now: Date = .now) -> CardEntry {
    guard let snapshot = KoraApp.readSnapshot(), snapshot.signedIn else {
      return CardEntry(date: now, card: message("Sign in to Kora", "Your numbers show here once you sign in."))
    }
    guard let card = snapshot.widgets[kind] else {
      return CardEntry(date: now, card: message("Not for your role", "Open Kora for your own view.", link: snapshot.appLink))
    }
    let updated = Date(timeIntervalSince1970: snapshot.updatedAt / 1000)
    guard now.timeIntervalSince(updated) > staleAfter else { return CardEntry(date: now, card: card) }
    let stale = WidgetCard(
      title: card.title, value: card.value, detail: "Open Kora to refresh",
      alert: nil, link: card.link, action: card.action
    )
    return CardEntry(date: now, card: stale)
  }

  static func message(_ value: String, _ detail: String, link: String? = nil) -> WidgetCard {
    WidgetCard(
      title: "Kora", value: value, detail: detail, alert: nil,
      link: link ?? KoraApp.link("")?.absoluteString ?? "kora://app", action: nil
    )
  }

  /// Shown in the widget gallery.
  static func sample(kind: String) -> CardEntry {
    let card: WidgetCard
    switch kind {
    case "queue":
      card = WidgetCard(title: "Billing", value: "3 waiting", detail: "Longest 1m 20s · 92% in target",
                        alert: nil, link: "", action: nil)
    case "fleet":
      card = WidgetCard(title: "Today", value: "78% AI resolved", detail: "9% escalated · 412 conversations",
                        alert: nil, link: "", action: nil)
    default:
      card = WidgetCard(title: "My day", value: "12 handled", detail: "Away",
                        alert: nil, link: "", action: .init(label: "Go available", link: ""))
    }
    return CardEntry(date: .now, card: card)
  }
}

/// Re-reads the snapshot at least every 15 minutes; the app also reloads after each refresh.
struct CardProvider: TimelineProvider {
  let kind: String

  func placeholder(in context: Context) -> CardEntry {
    CardEntry.sample(kind: kind)
  }

  func getSnapshot(in context: Context, completion: @escaping (CardEntry) -> Void) {
    completion(context.isPreview ? CardEntry.sample(kind: kind) : CardEntry.current(kind: kind))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<CardEntry>) -> Void) {
    let next = Date.now.addingTimeInterval(15 * 60)
    completion(Timeline(entries: [CardEntry.current(kind: kind)], policy: .after(next)))
  }
}
