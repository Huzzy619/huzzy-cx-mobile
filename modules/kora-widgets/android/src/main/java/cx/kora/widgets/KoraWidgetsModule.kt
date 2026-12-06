package cx.kora.widgets

import android.content.Context
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Kora's home-screen widgets on Android (M12). The app writes one JSON snapshot whose text is
 * already worded (src/lib/widgets/model.ts); the widgets only lay it out.
 */
class KoraWidgetsModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("KoraWidgets")

    Function("writeSnapshot") { json: String ->
      Snapshot.write(context, json)
      KoraWidget.refreshAll(context)
    }

    Function("clearSnapshot") {
      Snapshot.clear(context)
      KoraWidget.refreshAll(context)
    }
  }
}
