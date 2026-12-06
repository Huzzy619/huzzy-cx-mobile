import SwiftUI
import WidgetKit

/// Home-screen (small, medium) and lock-screen widgets for queue health, fleet health and my day.
/// Text accents follow iOS's tinted and clear styles (widgetAccentable).
struct CardView: View {
  @Environment(\.widgetFamily) private var family
  let entry: CardEntry

  private var card: WidgetCard { entry.card }

  var body: some View {
    switch family {
    case .accessoryInline:
      Text("\(card.title): \(card.value)")
        .widgetURL(URL(string: card.link))
    case .accessoryCircular:
      VStack(spacing: 0) {
        Text(card.value.components(separatedBy: " ").first ?? card.value)
          .font(.title3.bold())
          .minimumScaleFactor(0.6)
          .widgetAccentable()
        Text(card.value.components(separatedBy: " ").dropFirst().joined(separator: " "))
          .font(.caption2)
          .lineLimit(1)
          .minimumScaleFactor(0.6)
      }
      .containerBackground(for: .widget) { AccessoryWidgetBackground() }
      .widgetURL(URL(string: card.link))
    case .accessoryRectangular:
      VStack(alignment: .leading, spacing: 1) {
        Text(card.alert ?? card.title).font(.caption2.bold()).widgetAccentable()
        Text(card.value).font(.headline).lineLimit(1).minimumScaleFactor(0.7)
        Text(card.detail).font(.caption2).lineLimit(1)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .containerBackground(for: .widget) { Color.clear }
      .widgetURL(URL(string: card.link))
    default:
      homeScreen
    }
  }

  private var homeScreen: some View {
    VStack(alignment: .leading, spacing: 4) {
      HStack(alignment: .firstTextBaseline) {
        Text(card.title).font(.caption).foregroundStyle(.secondary).lineLimit(1)
        Spacer(minLength: 4)
        if let alert = card.alert {
          Text(alert).font(.caption2.bold()).foregroundStyle(Color("KoraCritical")).widgetAccentable()
        }
      }
      Text(card.value)
        .font(.title2.bold())
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .widgetAccentable()
      Text(card.detail).font(.caption).foregroundStyle(.secondary).lineLimit(2)
      Spacer(minLength: 0)
      if let action = card.action {
        actionButton(action)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    .containerBackground(for: .widget) { Color("KoraWidgetBackground") }
    // A small widget is one tap target: with a button, the whole widget does the button's job.
    .widgetURL(URL(string: family == .systemSmall ? (card.action?.link ?? card.link) : card.link))
  }

  @ViewBuilder
  private func actionButton(_ action: WidgetCard.Action) -> some View {
    let label = Text(action.label)
      .font(.callout.bold())
      .padding(.horizontal, 12)
      .padding(.vertical, 6)
      .background(Capsule().fill(Color.accentColor))
      .foregroundStyle(Color("KoraWidgetBackground"))
      .widgetAccentable()
    if family == .systemSmall {
      label
    } else if let url = URL(string: action.link) {
      Link(destination: url) { label }
    }
  }
}

private let families: [WidgetFamily] = [
  .systemSmall, .systemMedium, .accessoryRectangular, .accessoryCircular, .accessoryInline,
]

struct QueueHealthWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "KoraQueueHealth", provider: CardProvider(kind: "queue")) { entry in
      CardView(entry: entry)
    }
    .configurationDisplayName("Queue health")
    .description("Customers waiting, longest wait and time in target.")
    .supportedFamilies(families)
  }
}

struct FleetHealthWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "KoraFleetHealth", provider: CardProvider(kind: "fleet")) { entry in
      CardView(entry: entry)
    }
    .configurationDisplayName("Today")
    .description("AI resolution, escalations and conversations today.")
    .supportedFamilies(families)
  }
}

struct MyDayWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "KoraMyDay", provider: CardProvider(kind: "day")) { entry in
      CardView(entry: entry)
    }
    .configurationDisplayName("My day")
    .description("Your status and conversations handled today.")
    .supportedFamilies(families)
  }
}
