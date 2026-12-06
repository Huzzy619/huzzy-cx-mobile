import SwiftUI
import WidgetKit

/// Everything Kora shows outside the app on iPhone (M12, MOB-SCOPE-06/07).
@main
struct KoraWidgetBundle: WidgetBundle {
  var body: some Widget {
    QueueHealthWidget()
    FleetHealthWidget()
    MyDayWidget()
    QueueActivityWidget()
    CallActivityWidget()
  }
}
