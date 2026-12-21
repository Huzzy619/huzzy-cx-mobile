// MMKV v4 loads Nitro (a native module) at import time; tests use MMKV's own in-memory mock instead.
jest.mock('react-native-mmkv', () => {
  const { createMockMMKV } = jest.requireActual('react-native-mmkv/lib/createMMKV/createMockMMKV');
  return { createMMKV: (config?: { id: string }) => createMockMMKV(config) };
});

// Reanimated 4 needs the native UI thread, and its own mock pulls in react-native-web. This mock covers the
// API the app uses (extend it when a component uses more); animations resolve to their final value.
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const layout = () => {
    const builder = { duration: () => builder, delay: () => builder, springify: () => builder };
    return builder;
  };
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c: unknown) => c },
    View,
    createAnimatedComponent: (c: unknown) => c,
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: (factory: () => object) => factory(),
    withTiming: (value: unknown) => value,
    withSpring: (value: unknown) => value,
    withRepeat: (value: unknown) => value,
    FadeIn: layout(),
    FadeOut: layout(),
    FadeInDown: layout(),
    FadeOutDown: layout(),
  };
});

// NetInfo's native module isn't available under Jest.
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('@react-native-community/netinfo', () => require('@react-native-community/netinfo/jest/netinfo-mock.js'));

// Native push modules: tests exercise lib/push/model.ts; the glue needs a device.
jest.mock('expo-notifications', () => ({
  AndroidImportance: { MAX: 5, HIGH: 4, DEFAULT: 3, LOW: 2 },
  AndroidNotificationVisibility: { PRIVATE: 0 },
  BackgroundNotificationTaskResult: { NewData: 1, NoData: 2, Failed: 3 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationCategoryAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  getDevicePushTokenAsync: jest.fn(async () => ({ type: 'ios', data: 'token' })),
  addPushTokenListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponse: jest.fn(() => null),
  clearLastNotificationResponse: jest.fn(),
  registerTaskAsync: jest.fn(async () => null),
  setBadgeCountAsync: jest.fn(async () => true),
  dismissAllNotificationsAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));

jest.mock('expo-screen-capture', () => ({
  preventScreenCaptureAsync: jest.fn(async () => undefined),
  allowScreenCaptureAsync: jest.fn(async () => undefined),
  enableAppSwitcherProtectionAsync: jest.fn(async () => undefined),
  disableAppSwitcherProtectionAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(async () => undefined),
  getRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  createAudioPlayer: jest.fn(() => ({ play: jest.fn(), seekTo: jest.fn(async () => undefined) })),
  useAudioPlayer: jest.fn(() => ({
    play: jest.fn(),
    pause: jest.fn(),
    replace: jest.fn(),
    seekTo: jest.fn(),
    setPlaybackRate: jest.fn(),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  })),
  useAudioPlayerStatus: jest.fn(() => ({ playing: false, isBuffering: false, currentTime: 0, duration: 0 })),
}));

// M06 attachments: pickers are only reached from a tap; tests never open them.
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(async () => ({ granted: false })),
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: false })),
  launchCameraAsync: jest.fn(async () => ({ canceled: true, assets: null })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));
// Ask Kora dictation (AK03): the native speech recogniser.
jest.mock('expo-speech-recognition', () => ({
  ExpoSpeechRecognitionModule: {
    isRecognitionAvailable: jest.fn(() => true),
    requestPermissionsAsync: jest.fn(async () => ({ granted: false })),
    start: jest.fn(),
    stop: jest.fn(),
  },
  useSpeechRecognitionEvent: jest.fn(),
}));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({ canceled: true, assets: null })),
}));
jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: jest.fn() },
  SaveFormat: { JPEG: 'jpeg' },
}));

// Calls (M07): native WebRTC, LiveKit audio session and CallKit / ConnectionService.
jest.mock('react-native-callkeep', () => ({
  __esModule: true,
  default: {
    setup: jest.fn(async () => true),
    setAvailable: jest.fn(),
    addEventListener: jest.fn(),
    startCall: jest.fn(),
    reportConnectingOutgoingCallWithUUID: jest.fn(),
    reportConnectedOutgoingCallWithUUID: jest.fn(),
    setCurrentCallActive: jest.fn(),
    endCall: jest.fn(),
    reportEndCallWithUUID: jest.fn(),
    setMutedCall: jest.fn(),
    setOnHold: jest.fn(),
    getInitialEvents: jest.fn(async () => []),
    clearInitialEvents: jest.fn(),
  },
  AudioSessionCategoryOption: { allowBluetooth: 4, allowBluetoothA2DP: 32 },
  AudioSessionMode: { voiceChat: 'AVAudioSessionModeVoiceChat' },
  CONSTANTS: { END_CALL_REASONS: { FAILED: 1, REMOTE_ENDED: 2, ANSWERED_ELSEWHERE: 4, MISSED: 2 } },
}));
jest.mock('@livekit/react-native-webrtc', () => ({
  RTCAudioSession: { audioSessionDidActivate: jest.fn(), audioSessionDidDeactivate: jest.fn() },
}));
jest.mock('@livekit/react-native', () => ({
  registerGlobals: jest.fn(),
  AndroidAudioTypePresets: { communication: {} },
  AudioSession: {
    configureAudio: jest.fn(async () => undefined),
    startAudioSession: jest.fn(async () => undefined),
    stopAudioSession: jest.fn(async () => undefined),
    selectAudioOutput: jest.fn(async () => undefined),
    showAudioRoutePicker: jest.fn(async () => undefined),
  },
}));
