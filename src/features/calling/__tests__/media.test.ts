import { CallMedia } from '../media';

const mockConnect = jest.fn<Promise<void>, []>();
const mockSetMic = jest.fn(async (_on: boolean) => undefined);
const mockLeave = jest.fn(async () => undefined);

jest.mock('livekit-client', () => ({
  Room: class {
    localParticipant = { setMicrophoneEnabled: mockSetMic };
    remoteParticipants = new Map();
    on() {
      return this;
    }
    connect = mockConnect;
    disconnect = mockLeave;
  },
  RoomEvent: {},
  Track: { Kind: {} },
  ParticipantKind: {},
  DisconnectReason: {},
  ConnectionQuality: {},
}));
jest.mock('@livekit/react-native', () => ({ AudioSession: {}, AndroidAudioTypePresets: {} }));
jest.mock('@/lib/data-saver', () => ({ callAudioPublishing: () => ({}), isDataSaverOn: () => false }));

const handlers = {
  onConnected: jest.fn(),
  onReconnecting: jest.fn(),
  onReconnected: jest.fn(),
  onDisconnected: jest.fn(),
  onQuality: jest.fn(),
};

it('never opens the mic of a room that was left while it connected', async () => {
  const media = new CallMedia();
  let connected!: () => void;
  mockConnect.mockReturnValueOnce(new Promise<void>((resolve) => (connected = resolve)));
  const connecting = media.connect('wss://lk', 't', handlers);
  await new Promise<void>((resolve) => setImmediate(() => resolve()));
  await media.disconnect();
  connected();
  await connecting;
  expect(mockSetMic).not.toHaveBeenCalled();
  expect(handlers.onConnected).not.toHaveBeenCalled();
});
