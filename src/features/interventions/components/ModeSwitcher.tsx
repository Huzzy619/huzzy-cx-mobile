import { INTERVENTION_MODES, MODE_LABEL, type InterventionMode } from '@/core/interventions';
import { SegmentedControl } from '@/ui';

/** MOB-CMP-25: Monitor · Whisper · Barge · Take over. The screen decides what a change does. */
export function ModeSwitcher({
  mode,
  onChange,
}: {
  mode: InterventionMode;
  onChange: (mode: InterventionMode) => void;
}) {
  return (
    <SegmentedControl
      segments={INTERVENTION_MODES.map((value) => ({ value, label: MODE_LABEL[value] }))}
      value={mode}
      onChange={onChange}
    />
  );
}
