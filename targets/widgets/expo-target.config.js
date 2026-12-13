/**
 * The iOS widget extension (M12): home and lock-screen widgets plus the call and queue Live
 * Activities. Built by @bacons/apple-targets on prebuild; colours from tokens/source.css.
 *
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = (config) => ({
  type: 'widget',
  // Not "KoraWidgets": the kora-widgets native module's pod has that name, and the two
  // Swift modules would collide in the build folder (iOS 17 target vs the app's 16.4).
  name: 'KoraWidgetsExtension',
  displayName: 'Kora',
  // <app bundle id>.widgets: the widget derives the app group and URL scheme from this.
  bundleIdentifier: '.widgets',
  // containerBackground and the iOS 17 widget APIs; older phones get no widgets.
  deploymentTarget: '17.0',
  frameworks: ['SwiftUI', 'WidgetKit', 'ActivityKit'],
  entitlements: {
    'com.apple.security.application-groups': config.ios.entitlements['com.apple.security.application-groups'],
  },
  colors: {
    $widgetBackground: { light: '#FFFFFF', dark: '#151F25' },
    $accent: { light: '#17232B', dark: '#F1F3F2' },
    KoraWidgetBackground: { light: '#FFFFFF', dark: '#151F25' },
    KoraCritical: { light: '#B42318', dark: '#F97066' },
  },
});
