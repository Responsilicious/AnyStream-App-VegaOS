import { StyleSheet, Text, View } from 'react-native';
import { AuthButton } from '../components/AuthButton';
import { AuthFrame, authStyles, HeroTitle, ServerIdentity, StatusLine } from '../components/AuthFrame';
import { displayAddress, spokenCode } from '../connect';
import { useQuickConnect } from '../entry/useCodeSignIn';
import { px } from '../layout';
import type { DeviceInfo } from '../providers/jellyfin';
import type { ServerRecord, Session } from '../providers/types';
import { colors, type } from '../theme';
import { useBack } from '../useBack';

interface Props {
  device: DeviceInfo;
  server: ServerRecord;
  onSignedIn: (session: Session) => void;
  onUsePassword: () => void;
  onCancel: () => void;
}

/**
 * Jellyfin Quick Connect (docs/sign-in.md): the server's six-character code beside the server's identity, and
 * steps for approving it from a signed-in Jellyfin app. The TV signs in by itself once approved. Checking for
 * approval stops as soon as this screen goes away.
 */
export function QuickConnectScreen({ device, server, onSignedIn, onUsePassword, onCancel }: Props) {
  const { code, status, canRetry, retry } = useQuickConnect(device, server, onSignedIn);

  useBack(() => {
    onCancel();
    return true;
  });

  const steps = [
    'Open Jellyfin on your phone or computer.',
    `Sign in to ${server.name}.`,
    'Go to Settings → Quick Connect.',
    'Enter the code shown on this TV and approve.',
  ];

  const right = (
    <View style={styles.right}>
      {steps.map((text, i) => (
        <View key={i} style={styles.step}>
          <View style={styles.stepNumber}>
            <Text style={styles.stepNumberText}>{i + 1}</Text>
          </View>
          <Text style={styles.stepText}>{text}</Text>
        </View>
      ))}
      <View style={styles.actions}>
        {canRetry && <AuthButton label="Get new code" primary preferred compact onPress={retry} style={styles.action} />}
        <AuthButton label="Use username & password" icon="link" compact preferred={!canRetry} onPress={onUsePassword} style={styles.action} />
        <AuthButton label="Cancel" icon="close" compact onPress={onCancel} />
      </View>
      <Text style={styles.footnote}>You'll be signed in automatically after approval.</Text>
    </View>
  );

  return (
    <AuthFrame onBack={onCancel} right={right}>
      <HeroTitle>Quick Connect</HeroTitle>
      <Text style={authStyles.lead}>Sign in using a device already connected to Jellyfin.</Text>
      <View style={styles.card}>
        <ServerIdentity name={server.name} address={displayAddress(server.baseUrl)} large />
        <View style={styles.rule} />
        <Text style={styles.codeLabel}>Your sign-in code</Text>
        <View style={styles.code} accessible accessibilityLabel={code ? `Quick Connect code ${spokenCode(code)}` : 'No code yet'}>
          {Array.from(code ?? '      ').map((ch, i) => (
            <View key={i} style={styles.codeCell}>
              <Text style={styles.codeChar}>{ch}</Text>
            </View>
          ))}
        </View>
        <StatusLine status={status} />
      </View>
    </AuthFrame>
  );
}

/** Code cells fit the left column: six cells and their gaps inside the card's padding. */
const CELL = 104;

const styles = StyleSheet.create({
  right: { width: px(860) },
  step: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: px(118),
    paddingHorizontal: px(28),
    marginBottom: px(18),
    borderRadius: px(16),
    borderWidth: px(2),
    borderColor: colors.surfaceFocused,
    backgroundColor: colors.surface,
  },
  stepNumber: {
    width: px(74),
    height: px(74),
    borderRadius: px(37),
    borderWidth: px(2),
    borderColor: colors.accent,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: px(30),
  },
  stepNumberText: { color: colors.text, fontSize: type.heading, fontWeight: '800' },
  stepText: { flex: 1, color: colors.text, fontSize: type.card, lineHeight: px(38) },
  actions: { flexDirection: 'row', flexWrap: 'wrap', marginTop: px(16) },
  action: { marginRight: px(18), marginBottom: px(18) },
  footnote: { alignSelf: 'flex-end', color: colors.textMuted, fontSize: type.body, marginTop: px(28) },
  card: { padding: px(36), borderRadius: px(20), borderWidth: px(2), borderColor: colors.surfaceFocused, backgroundColor: colors.surface },
  rule: { height: px(2), backgroundColor: colors.surfaceFocused, marginVertical: px(24) },
  codeLabel: { color: colors.text, fontSize: type.card, fontWeight: '700', marginBottom: px(16) },
  code: { flexDirection: 'row', marginBottom: px(32) },
  codeCell: {
    width: px(CELL),
    height: px(CELL * 1.04),
    marginRight: px(12),
    borderRadius: px(12),
    borderWidth: px(2),
    borderColor: colors.surfaceFocused,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeChar: { color: colors.text, fontSize: px(64), fontWeight: '800' },
});
