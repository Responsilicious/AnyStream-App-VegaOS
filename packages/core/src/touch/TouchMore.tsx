import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { APP_VERSION } from '../config';
import { Icon } from './Icon';
import { edgeFor, touchColors as c, touchType as t } from './theme';
import { useWindowClass } from './useWindowClass';

interface Props {
  userName: string;
  serverName: string;
  onSwitchServer: () => void;
  onManageServers: () => void;
  onAddServer: () => void;
  onSwitchProfile?: () => void;
  onSignOut: () => void;
}

/** More: who and where you are, then the server and account actions the TV keeps on its profile page. */
export function TouchMore({ userName, serverName, onSwitchServer, onManageServers, onAddServer, onSwitchProfile, onSignOut }: Props) {
  const { cls } = useWindowClass();
  const edge = edgeFor(cls);
  const rows: { label: string; detail?: string; onPress: () => void; danger?: boolean }[] = [
    { label: 'Switch server', detail: serverName, onPress: onSwitchServer },
    ...(onSwitchProfile ? [{ label: 'Switch profile', detail: userName, onPress: onSwitchProfile }] : []),
    { label: 'Manage servers', detail: 'Rename, sign in again, scan for new files', onPress: onManageServers },
    { label: 'Add a server', onPress: onAddServer },
    { label: 'Sign out of this server', onPress: onSignOut, danger: true },
  ];
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: edge, paddingVertical: 16, maxWidth: 720, width: '100%', alignSelf: 'center' }}>
      <View style={styles.who}>
        <View style={styles.avatar}>
          <Text style={styles.initial}>{(userName.trim()[0] ?? '?').toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name} accessibilityRole="header">
            {userName}
          </Text>
          <Text style={styles.server}>{serverName}</Text>
        </View>
      </View>
      <View style={styles.list}>
        {rows.map((row, i) => (
          <Pressable
            key={row.label}
            accessibilityRole="button"
            accessibilityLabel={row.detail ? `${row.label}, ${row.detail}` : row.label}
            onPress={row.onPress}
            style={({ pressed }) => [styles.row, i > 0 && styles.divider, pressed && { opacity: 0.7 }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, row.danger && { color: c.danger }]}>{row.label}</Text>
              {row.detail ? (
                <Text style={styles.detail} numberOfLines={1}>
                  {row.detail}
                </Text>
              ) : null}
            </View>
            <Icon name="chevron" color={c.textMuted} size={18} />
          </Pressable>
        ))}
      </View>
      <Text style={styles.version}>AnyStream {APP_VERSION}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  who: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 20 },
  avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  initial: { color: c.accentText, fontSize: 24, fontWeight: '700' },
  name: { color: c.text, fontSize: t.title, fontWeight: '700' },
  server: { color: c.textMuted, fontSize: t.body, marginTop: 2 },
  list: { backgroundColor: c.surface, borderRadius: 14, overflow: 'hidden' },
  row: { minHeight: 60, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  divider: { borderTopWidth: 1, borderTopColor: c.border },
  label: { color: c.text, fontSize: 16 },
  detail: { color: c.textMuted, fontSize: t.caption, marginTop: 2 },
  version: { color: c.textMuted, fontSize: t.caption, marginTop: 20, textAlign: 'center' },
});
