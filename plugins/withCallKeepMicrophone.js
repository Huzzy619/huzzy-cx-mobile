/**
 * CallKeep's Expo plugin declares VoiceConnectionService with the `phoneCall` foreground type only.
 * Android 14+ also needs `microphone` while a call holds the mic (M07, calling.md MOB-CALL-12).
 */
const { withAndroidManifest } = require('expo/config-plugins');

const SERVICE = 'io.wazo.callkeep.VoiceConnectionService';

module.exports = function withCallKeepMicrophone(config) {
  return withAndroidManifest(config, (mod) => {
    const services = mod.modResults.manifest.application?.[0]?.service ?? [];
    for (const service of services) {
      if (service.$['android:name'] === SERVICE) service.$['android:foregroundServiceType'] = 'phoneCall|microphone';
    }
    return mod;
  });
};
