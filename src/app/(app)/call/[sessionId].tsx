import { CallScreen } from '@/features/calling';
import { TransferSheet } from '@/features/desk';

/** The route composes features: the call screen gets the desk's transfer sheet. */
export default function Call() {
  return (
    <CallScreen
      renderTransfer={({ visible, interactionId, onClose, onDone }) => (
        <TransferSheet visible={visible} interactionId={interactionId} onClose={onClose} onDone={onDone} />
      )}
    />
  );
}
