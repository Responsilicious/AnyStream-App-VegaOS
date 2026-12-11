import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import type { SourceChoice } from '../components/SourceMenu';
import type { SourceHit } from '../search/model';
import { colors } from '../theme';
import { Sheet, SheetRow, TButton } from './parts';
import { t } from './theme';

interface Props {
  title: string;
  choices: SourceChoice[];
  /** 'open': copies on this server, opened straight away. 'switch': copies elsewhere, behind "Switch to …?". */
  mode: 'open' | 'switch';
  onOpen: (hit: SourceHit) => void;
  onSwitch: (hit: SourceHit) => Promise<string | undefined>;
  onClose: () => void;
}

/**
 * The touch form of SourceMenu (docs/cross-server-search.md): pick a copy, and for one on another server confirm
 * the switch. Nothing switches until Switch is tapped; a failure stays here with the reason.
 */
export function SourceSheet({ title, choices, mode, onOpen, onSwitch, onClose }: Props) {
  const [confirm, setConfirm] = useState<SourceChoice | undefined>(() => (mode === 'switch' && choices.length === 1 ? choices[0] : undefined));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  const doSwitch = async (choice: SourceChoice) => {
    setBusy(true);
    setError(undefined);
    const failure = await onSwitch(choice.hit);
    if (failure) {
      setBusy(false);
      setError(failure);
    }
  };

  return (
    <Sheet visible title={confirm ? `Switch to ${confirm.label}?` : title} onClose={busy ? () => undefined : onClose}>
      {confirm ? (
        <View style={styles.confirm}>
          <Text style={styles.body}>
            {`“${title}” is on ${confirm.label}. Switching changes the server you're browsing; you can switch back any time.`}
          </Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {busy ? <ActivityIndicator color={colors.accent} style={styles.spinner} /> : null}
          <View style={styles.buttons}>
            <TButton
              label="Cancel"
              disabled={busy}
              onPress={() => (choices.length > 1 ? setConfirm(undefined) : onClose())}
              style={styles.button}
            />
            <TButton label="Switch" primary disabled={busy} onPress={() => void doSwitch(confirm)} style={styles.button} />
          </View>
        </View>
      ) : (
        choices.map(choice => (
          <SheetRow
            key={choice.hit.key}
            label={choice.label}
            detail={choice.detail}
            icon="server"
            onPress={() => (mode === 'open' ? onOpen(choice.hit) : setConfirm(choice))}
          />
        ))
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  confirm: { paddingHorizontal: 8 },
  body: { color: colors.text, fontSize: t.text.body, lineHeight: Math.round(t.text.body * 1.4) },
  error: { color: colors.danger, fontSize: t.text.small, marginTop: 12 },
  spinner: { marginTop: 12 },
  buttons: { flexDirection: 'row', marginTop: 20 },
  button: { flex: 1, marginHorizontal: 4 },
});
