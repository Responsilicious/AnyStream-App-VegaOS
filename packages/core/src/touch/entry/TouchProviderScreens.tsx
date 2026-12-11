import { Linking, StyleSheet, Text, View } from 'react-native';
import { PLEX_LINK_ADDRESS } from '../../config';
import { displayAddress, spokenCode } from '../../connect';
import type { PlexServerChoice } from '../../connections/connectionStore';
import type { ConnectionView } from '../../connections/model';
import { usePlexLink } from '../../entry/useCodeSignIn';
import { useEmbyUsers } from '../../entry/useEmbyUsers';
import { usePlexServers } from '../../entry/usePlexServers';
import type { PublicUser } from '../../providers/emby';
import type { DeviceInfo } from '../../providers/jellyfin/http';
import type { Ed25519Signer, PlexHttp, PlexLinkResult, PlexUser } from '../../providers/plex';
import type { ServerRecord } from '../../providers/types';
import { connectionSubtitle, pickerRowStatus, pickerRowSubtitle, providerName, type PickerRow } from '../../servers';
import { useBack } from '../../useBack';
import { touchColors as c, touchType as t } from '../theme';
import { Action, CodeCells, entryStyles, EntryScreen, Hero, Lead, Note, PersonTile, ServerCard, ServerListRow, Status, Steps, type RowTone } from './kit';

interface PlexLinkProps {
  plex: PlexHttp;
  signer: Ed25519Signer | undefined;
  onLinked: (user: PlexUser, result: PlexLinkResult) => void;
  onCancel: () => void;
  onChangeProvider: () => void;
}

/**
 * Sign in with Plex. On a phone the link page is usually opened on the same device, so Open plex.tv/link opens
 * it in the browser; the code stays here to type in, and this screen finishes by itself once Plex approves.
 */
export function TouchPlexLink({ plex, signer, onLinked, onCancel, onChangeProvider }: PlexLinkProps) {
  const { code, status, canRetry, retry } = usePlexLink(plex, signer, onLinked);
  useBack(() => {
    onCancel();
    return true;
  });
  const url = `https://${PLEX_LINK_ADDRESS.replace(/^https?:\/\//, '')}`;
  const steps = (
    <View>
      <Text style={entryStyles.section}>How to link</Text>
      <Steps
        steps={[
          `Open ${PLEX_LINK_ADDRESS} in your browser, here or on another device.`,
          'Sign in to your Plex account.',
          'Enter the code shown here.',
          'Come back to AnyStream to choose your servers.',
        ]}
      />
    </View>
  );
  return (
    <EntryScreen onBack={onCancel} aside={steps}>
      <Hero>Sign in with Plex</Hero>
      <Lead>Link your Plex account, then choose your servers.</Lead>
      <CodeCells code={code} label="Your link code" spoken={code ? `Plex link code ${spokenCode(code)}` : 'No code yet'} />
      <Status status={status} />
      <View style={entryStyles.gapLarge}>
        {canRetry ? (
          <Action label="Get new code" kind="primary" onPress={retry} />
        ) : (
          <Action label={`Open ${PLEX_LINK_ADDRESS}`} kind="primary" disabled={!code} onPress={() => Linking.openURL(url).catch(() => undefined)} />
        )}
        <Action label="Back to provider selection" onPress={onChangeProvider} style={entryStyles.gap} />
      </View>
      <Note>Plex handles sign-in in your browser. AnyStream never sees your Plex password.</Note>
    </EntryScreen>
  );
}

interface PlexPickProps {
  account: PlexHttp;
  accountName: string;
  saved: string[];
  removed: string[];
  firstRun: boolean;
  onDiscovered: (servers: PlexServerChoice[]) => void;
  onSave: (choices: PlexServerChoice[]) => void;
  onOtherAccount: () => void;
  onCancel: () => void;
}

function pickTone(row: PickerRow): RowTone {
  if (row.alreadyAdded) {
    return 'off';
  }
  return row.reach.state === 'online' ? 'ok' : row.reach.state === 'checking' ? 'busy' : 'off';
}

/** Choose your Plex servers: tick the ones to add. Servers already here are shown but cannot be added twice. */
export function TouchPlexPicker({ account, accountName, saved, removed, firstRun, onDiscovered, onSave, onOtherAccount, onCancel }: PlexPickProps) {
  const { rows, load, toggle, ticked, choices, refresh } = usePlexServers(account, saved, removed, onDiscovered);
  useBack(() => {
    onCancel();
    return true;
  });
  const empty = load.name === 'ready' && rows.length === 0;
  const footer = (
    <View>
      <Text style={styles.count}>{`${ticked.length} ${ticked.length === 1 ? 'server' : 'servers'} selected`}</Text>
      <View style={styles.footerRow}>
        <Action label="Refresh" onPress={refresh} style={styles.refresh} />
        <Action
          label={ticked.length > 1 ? 'Add servers' : 'Add server'}
          kind="primary"
          disabled={ticked.length === 0}
          onPress={() => onSave(choices())}
          style={styles.flex}
        />
      </View>
    </View>
  );
  return (
    <EntryScreen onBack={onCancel} footer={footer}>
      <Hero>Choose your Plex servers</Hero>
      <Lead>{`Signed in as ${accountName}.`}</Lead>
      {load.name === 'loading' && rows.length === 0 ? <Status status={{ tone: 'busy', title: 'Finding servers…' }} style={styles.status} /> : null}
      {load.name === 'error' ? <Status status={{ tone: 'error', title: load.message }} style={styles.status} /> : null}
      {empty ? (
        <Status
          status={{ tone: 'info', title: 'No servers on this account', detail: 'Ask the server owner to share their library with you, then refresh.' }}
          style={styles.status}
        />
      ) : null}
      {rows.map(row => (
        <ServerListRow
          key={row.server.machineId}
          title={row.server.name}
          subtitle={pickerRowSubtitle(row)}
          status={pickerRowStatus(row)}
          tone={pickTone(row)}
          checkbox
          checked={row.selected || row.alreadyAdded}
          disabled={row.alreadyAdded}
          onPress={() => toggle(row.server.machineId)}
        />
      ))}
      <Action label="Use another Plex account" kind="text" onPress={onOtherAccount} style={styles.other} />
      <Note>{firstRun ? 'You can add more servers later in More, then Servers.' : 'Adding servers keeps your current library open.'}</Note>
    </EntryScreen>
  );
}

interface EmbyUsersProps {
  device: DeviceInfo;
  server: ServerRecord;
  rememberedUserId?: string;
  onChoose: (user?: PublicUser) => void;
  onNoUsers: () => void;
  onChangeServer: () => void;
  onBack: () => void;
}

/** Who's watching? before an Emby sign-in: only the users the server itself lists. Choosing one never signs in by itself. */
export function TouchEmbyUsers({ device, server, rememberedUserId, onChoose, onNoUsers, onChangeServer, onBack }: EmbyUsersProps) {
  const users = useEmbyUsers(server, device, onNoUsers);
  useBack(() => {
    onBack();
    return true;
  });
  return (
    <EntryScreen onBack={onBack}>
      <Hero>Who's watching?</Hero>
      <ServerCard name={server.name} address={displayAddress(server.baseUrl)} action="Change" onAction={onChangeServer} />
      {users === null ? (
        <Status status={{ tone: 'busy', title: 'Finding users…' }} />
      ) : (
        <View style={entryStyles.people}>
          {users.map(user => (
            <PersonTile
              key={user.id}
              name={user.name}
              note={user.hasPassword ? 'Password' : undefined}
              imageUrl={user.imageUrl}
              current={user.id === rememberedUserId}
              onPress={() => onChoose(user)}
            />
          ))}
        </View>
      )}
      <Action label="Other user" disabled={users === null} onPress={() => onChoose(undefined)} style={entryStyles.gapLarge} />
      <Note>Enter a username if it is not listed. Users shown here are made visible by your server.</Note>
    </EntryScreen>
  );
}

/** Several servers were added on first launch: the user says which opens; we never just take the first. */
export function TouchPickFirst({ views, onPick }: { views: ConnectionView[]; onPick: (id: string) => void }) {
  useBack(() => true);
  return (
    <EntryScreen>
      <Hero>Open which first?</Hero>
      <Lead>All of these are saved. You can switch between them any time from the server menu.</Lead>
      {views.map(v => (
        <ServerListRow
          key={v.connection.id}
          title={v.displayName}
          subtitle={connectionSubtitle(v)}
          status="Saved"
          tone="ok"
          accessibilityLabel={`Open ${v.displayName}`}
          onPress={() => onPick(v.connection.id)}
        />
      ))}
    </EntryScreen>
  );
}

/** Added in-app: the current server stays in use unless the user picks one here. */
export function TouchSaved({
  views,
  currentName,
  onSwitch,
  onDone,
}: {
  views: ConnectionView[];
  currentName?: string;
  onSwitch: (id: string) => void;
  onDone: () => void;
}) {
  useBack(() => {
    onDone();
    return true;
  });
  if (views.length === 1) {
    const v = views[0];
    return (
      <EntryScreen onBack={onDone}>
        <Hero>{`${providerName(v.server.provider)} server added`}</Hero>
        <Lead>{`${v.displayName} is ready to browse.`}</Lead>
        <ServerListRow title={v.displayName} subtitle={connectionSubtitle(v)} status="Connected" tone="ok" />
        {currentName ? <Text style={styles.current}>{`Your current server is still ${currentName}.`}</Text> : null}
        <Action label={`Switch to ${v.displayName}`} kind="primary" onPress={() => onSwitch(v.connection.id)} style={entryStyles.gap} />
        <Action label="Keep current server" onPress={onDone} style={entryStyles.gap} />
        <Note>You can switch later from the server menu.</Note>
      </EntryScreen>
    );
  }
  return (
    <EntryScreen onBack={onDone} footer={<Action label="Done" kind="primary" onPress={onDone} />}>
      <Hero>{views.length > 1 ? 'Servers added' : 'Server added'}</Hero>
      <Lead>You're still watching from your current server. Tap one to switch to it now.</Lead>
      {views.map(v => (
        <ServerListRow
          key={v.connection.id}
          title={v.displayName}
          subtitle={connectionSubtitle(v)}
          status="Switch now"
          tone="ok"
          accessibilityLabel={`Switch to ${v.displayName} now`}
          onPress={() => onSwitch(v.connection.id)}
        />
      ))}
    </EntryScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  count: { color: c.textMuted, fontSize: t.body, marginBottom: 8 },
  footerRow: { flexDirection: 'row' },
  refresh: { marginRight: 12, minWidth: 110 },
  status: { marginTop: 0, marginBottom: 16 },
  other: { alignSelf: 'flex-start', marginTop: 8 },
  current: { color: c.text, fontSize: 15, marginTop: 8 },
});
