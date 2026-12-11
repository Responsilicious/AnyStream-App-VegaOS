import type { TrackInfo, TrackSelection } from '../providers/types';
import { Sheet, type SheetAction } from './parts';

/**
 * Audio and subtitles in the player, as a bottom sheet. Choosing one reloads the stream at the same position
 * (PlayerEngine.reload); the sheet stays open with the reason if the server refuses.
 */
export function TrackSheet({
  tracks,
  selection,
  busy,
  error,
  onChoose,
  onClose,
}: {
  tracks: TrackInfo | undefined;
  selection: TrackSelection | undefined;
  busy?: boolean;
  error?: string | null;
  onChoose: (change: Partial<TrackSelection>) => void;
  onClose: () => void;
}) {
  const audio = tracks?.audio ?? [];
  const subtitles = tracks?.subtitles ?? [];
  const current = selection?.subtitleIndex ?? -1;
  const actions: SheetAction[] = [
    ...audio.map(a => ({ section: 'Audio', label: a.label, selected: a.index === selection?.audioIndex, disabled: busy, onPress: () => onChoose({ audioIndex: a.index }) })),
    { section: 'Subtitles', label: 'Off', selected: current < 0, disabled: busy, onPress: () => onChoose({ subtitleIndex: -1 }) },
    ...subtitles.map(st => ({ section: 'Subtitles', label: st.label, selected: st.index === current, disabled: busy, onPress: () => onChoose({ subtitleIndex: st.index }) })),
  ];
  return <Sheet title={busy ? 'Changing…' : 'Audio and subtitles'} actions={actions} onClose={onClose} error={error} />;
}
