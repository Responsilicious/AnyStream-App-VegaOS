import { useCallback, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { displayAddress, unavailableMessage } from '../../connect';
import type { ConnectionStore } from '../../connections/connectionStore';
import type { SwitchPhase } from '../../connections/contextCoordinator';
import type { ConnectionStatus, ConnectionView } from '../../connections/model';
import { useConnectionChecks } from '../../entry/useConnectionChecks';
import { PIN_LENGTH, useHomeProfiles } from '../../entry/useHomeProfiles';
import { useLibraryScan } from '../../entry/useLibraryScan';
import { useScanRights } from '../../entry/useScanRights';
import type { DeviceInfo } from '../../providers/jellyfin/http';
import type { MediaProvider, ServerRecord } from '../../providers/types';
import { toneFor } from '../../screens/ServerManagerScreen';
import {
  connectionSubtitle,
  MANAGER_ACTION_LABELS,
  managerActions,
  removeMessage,
  routeText,
  rowLabel,
  scanStatusText,
  signOutMessage,
  startupText,
  statusText,
  type ManagerAction,
} from '../../servers';
import { useBack } from '../../useBack';
import { touchColors as c, touchType as t } from '../theme';
import { useWindowClass } from '../useWindowClass';
import { Action, entryStyles, EntryScreen, Field, Hero, Lead, Note, PersonTile, ServerCard, ServerListRow, Status } from './kit';

/** The TV says "this TV"; here it is the phone or tablet. */
const LABELS: Record<ManagerAction, string> = { ...MANAGER_ACTION_LABELS, remove: 'Remove from this device' };

interface UnavailableProps {
  server: ServerRecord;
  checking: boolean;
  onRetry: () => void;
  onChangeServer: () => void;
  onManageServers?: () => void;
}

/** The saved server did not answer at start-up. The sign-in is kept, so Retry goes straight to Home. */
export function TouchServerUnavailable({ server, checking, onRetry, onChangeServer, onManageServers }: UnavailableProps) {
  return (
    <EntryScreen>
      <Hero>Server unavailable</Hero>
      <Lead>{unavailableMessage(server.name, 'this device')}</Lead>
      <ServerCard name={server.name} address={displayAddress(server.baseUrl)} />
      <Action label={checking ? 'Checking…' : 'Retry'} kind="primary" disabled={checking} onPress={onRetry} />
      <Action label={onManageServers ? 'Switch server' : 'Change server'} icon="server" disabled={checking} onPress={onChangeServer} style={entryStyles.gap} />
      {onManageServers ? <Action label="Manage servers" disabled={checking} onPress={onManageServers} style={entryStyles.gap} /> : null}
      <Status status={checking ? { tone: 'busy', title: 'Checking server…' } : null} />
    </EntryScreen>
  );
}

interface SwitcherProps {
  store: ConnectionStore;
  device: DeviceInfo;
  phase: SwitchPhase;
  target?: string;
  error?: string;
  onSwitch: (connectionId: string) => void;
  onClose: () => void;
  onAddServer: () => void;
  onManage: () => void;
}

/** Switch server: tapping a row switches, and the current server stays open until the new one is checked. */
export function TouchSwitcher({ store, device, phase, target, error, onSwitch, onClose, onAddServer, onManage }: SwitcherProps) {
  const rows = useConnectionChecks(store, device, { skipActive: true });
  useBack(() => {
    onClose();
    return true;
  });
  const busy = phase === 'checking' || phase === 'preparing';
  const targetName = target ? store.get(target)?.displayName : undefined;
  return (
    <EntryScreen onBack={onClose} title="Switch server">
      <Lead>Choose a library to browse.</Lead>
      {store.list().map(v => {
        const r = rows[v.connection.id];
        const status: ConnectionStatus = v.active ? 'online' : r?.status ?? 'checking';
        return (
          <ServerListRow
            key={v.connection.id}
            title={v.displayName}
            subtitle={connectionSubtitle(v)}
            status={v.active ? 'Current' : statusText(status, r?.route)}
            tone={toneFor(status)}
            selected={v.active}
            disabled={busy}
            accessibilityLabel={v.active ? `${v.displayName}, ${connectionSubtitle(v)}, current server` : rowLabel(v, status)}
            onPress={() => (v.active ? onClose() : onSwitch(v.connection.id))}
          />
        );
      })}
      {busy ? <Status status={{ tone: 'busy', title: `Checking ${targetName ?? 'server'}…`, detail: 'Your current server stays open until this works.' }} /> : null}
      {!busy && error ? <Status status={{ tone: 'error', title: error }} /> : null}
      <View style={entryStyles.gapLarge}>
        {busy ? <Action label="Cancel" icon="close" onPress={onClose} style={{ marginBottom: 12 }} /> : null}
        <Action label="Add server" icon="plus" disabled={busy} onPress={onAddServer} />
        <Action label="Manage servers" icon="server" disabled={busy} onPress={onManage} style={entryStyles.gap} />
      </View>
    </EntryScreen>
  );
}

interface ManagerProps {
  store: ConnectionStore;
  device: DeviceInfo;
  providerFor: (connectionId: string) => MediaProvider | undefined;
  onSwitch: (connectionId: string) => void;
  onAddServer: () => void;
  onSignInAgain: (view: ConnectionView) => void;
  onActiveRemoved: () => void;
  onBack: () => void;
}

type Mode =
  | { name: 'list' }
  | { name: 'detail'; id: string }
  | { name: 'confirm-remove'; id: string }
  | { name: 'confirm-sign-out'; id: string }
  | { name: 'rename'; id: string }
  | { name: 'scan'; id: string };

/**
 * Settings → Servers. A phone shows the list, and a tap opens that server's page; a wide window shows the page
 * beside the list. Opening a server's page never switches to it.
 */
export function TouchServerManager({ store, device, providerFor, onSwitch, onAddServer, onSignInAgain, onActiveRemoved, onBack }: ManagerProps) {
  const [views, setViews] = useState<ConnectionView[]>(() => store.list());
  const [mode, setMode] = useState<Mode>({ name: 'list' });
  const [alias, setAlias] = useState('');
  const rows = useConnectionChecks(store, device, { remember: true });
  const { canScan, providerOf } = useScanRights(rows, providerFor);
  const { width } = useWindowClass();
  const wide = width >= 900;
  const [shown, setShown] = useState<string | undefined>(() => store.list()[0]?.connection.id);

  const reload = useCallback(() => {
    const next = store.list();
    setViews(next);
    setShown(id => (next.some(v => v.connection.id === id) ? id : next[0]?.connection.id));
  }, [store]);

  const toList = () => setMode({ name: 'list' });
  const toDetail = (id: string) => setMode(wide ? { name: 'list' } : { name: 'detail', id });

  useBack(() => {
    if (mode.name === 'list') {
      onBack();
    } else if (mode.name === 'detail') {
      toList();
    } else {
      toDetail(mode.id);
    }
    return true;
  });

  const row = (id: string) => rows[id] ?? { status: 'checking' as ConnectionStatus };
  const target = mode.name === 'list' ? undefined : views.find(v => v.connection.id === mode.id);

  const act = (view: ConnectionView, action: ManagerAction) => {
    const id = view.connection.id;
    switch (action) {
      case 'switch':
        onSwitch(id);
        return;
      case 'scan':
        setMode({ name: 'scan', id });
        return;
      case 'sign-in':
        onSignInAgain(view);
        return;
      case 'rename':
        setAlias(view.server.alias ?? '');
        setMode({ name: 'rename', id });
        return;
      case 'startup':
        store.setStartup('pinned', id);
        break;
      case 'clear-startup':
        store.setStartup('last-used');
        break;
      case 'remove':
        setMode({ name: 'confirm-remove', id });
        return;
      case 'sign-out-account':
        setMode({ name: 'confirm-sign-out', id });
        return;
    }
    reload();
  };

  if (target && (mode.name === 'confirm-remove' || mode.name === 'confirm-sign-out')) {
    const removing = mode.name === 'confirm-remove';
    const impact = removing ? undefined : store.accountImpact(target.account.id);
    const message = removing
      ? removeMessage(target, 'this device')
      : signOutMessage(target.account.displayName, (impact?.connections ?? []).map(v => v.displayName), 'this device');
    const confirm = () => {
      const wasActive = removing ? target.active : !!impact?.connections.some(v => v.active);
      if (removing) {
        store.remove(target.connection.id);
      } else {
        store.signOutAccount(target.account.id);
      }
      reload();
      toList();
      if (wasActive) {
        onActiveRemoved();
      }
    };
    return (
      <EntryScreen onBack={() => toDetail(target.connection.id)} logo={false}>
        <Hero>{removing ? `Remove ${target.displayName}?` : 'Sign out of Plex?'}</Hero>
        <Lead>{message}</Lead>
        <Action label={removing ? 'Remove' : 'Sign out'} kind="danger" onPress={confirm} />
        <Action label="Cancel" onPress={() => toDetail(target.connection.id)} style={entryStyles.gap} />
      </EntryScreen>
    );
  }

  if (target && mode.name === 'rename') {
    const save = () => {
      store.rename(target.connection.id, alias);
      reload();
      toDetail(target.connection.id);
    };
    return (
      <EntryScreen onBack={() => toDetail(target.connection.id)} title="Rename">
        <Lead>{`Only this device sees the new name. ${target.server.name} keeps its own name on the server.`}</Lead>
        <Field label="Name" value={alias} onChangeText={text => setAlias(text.slice(0, 128))} placeholder={target.server.name} autoFocus returnKeyType="done" onSubmit={save} />
        <Action label="Save" kind="primary" onPress={save} />
        <Action label="Cancel" onPress={() => toDetail(target.connection.id)} style={entryStyles.gap} />
      </EntryScreen>
    );
  }

  const scanner = target && mode.name === 'scan' ? providerOf(target.connection.id) : undefined;
  if (target && scanner) {
    return <ScanPage provider={scanner} serverName={target.displayName} onDone={() => toDetail(target.connection.id)} />;
  }

  const detailFor = (v: ConnectionView) => {
    const r = row(v.connection.id);
    const actions = managerActions(v, r.status, canScan[v.connection.id]);
    return (
      <View>
        <Text style={styles.detailTitle} numberOfLines={2} accessibilityRole="header">
          {v.displayName}
        </Text>
        <Text style={styles.detailSub}>{connectionSubtitle(v)}</Text>
        <View style={[entryStyles.card, styles.facts]}>
          <Fact label="Connection" value={r.route ? routeText(r.route) : statusText(r.status)} />
          <Fact label="At startup" value={startupText(v)} />
        </View>
        {actions.map((action, i) => (
          <Action
            key={action}
            label={LABELS[action]}
            kind={action === 'remove' ? 'danger' : i === 0 && (action === 'switch' || action === 'sign-in') ? 'primary' : 'secondary'}
            onPress={() => act(v, action)}
            style={styles.detailAction}
          />
        ))}
        {v.server.provider === 'plex' ? <Action label={LABELS['sign-out-account']} kind="text" onPress={() => act(v, 'sign-out-account')} /> : null}
        <Note>{v.server.provider === 'plex' ? 'Removing this entry does not delete media or your Plex account.' : 'Removing this entry does not delete media from the server.'}</Note>
      </View>
    );
  };

  if (target && mode.name === 'detail') {
    return (
      <EntryScreen onBack={toList} title="Server" logo={false}>
        {detailFor(target)}
      </EntryScreen>
    );
  }

  const selected = wide ? views.find(v => v.connection.id === shown) : undefined;
  return (
    <EntryScreen onBack={onBack} title="Servers" aside={selected ? detailFor(selected) : undefined}>
      <Lead>Manage the libraries available on this device.</Lead>
      {views.map(v => {
        const r = row(v.connection.id);
        return (
          <ServerListRow
            key={v.connection.id}
            title={v.displayName}
            subtitle={connectionSubtitle(v)}
            status={statusText(r.status, r.route)}
            tone={toneFor(r.status)}
            selected={wide ? v.connection.id === shown : v.active}
            flags={[v.active ? 'Active' : '', v.startup ? 'Startup' : ''].filter(Boolean)}
            accessibilityLabel={rowLabel(v, r.status)}
            onPress={() => (wide ? setShown(v.connection.id) : toDetail(v.connection.id))}
          />
        );
      })}
      <Action label="Add server" icon="plus" kind={views.length === 0 ? 'primary' : 'secondary'} onPress={onAddServer} style={entryStyles.gap} />
    </EntryScreen>
  );
}

function ScanPage({ provider, serverName, onDone }: { provider: MediaProvider; serverName: string; onDone: () => void }) {
  const { libraries, result, scan } = useLibraryScan(provider);
  return (
    <EntryScreen onBack={onDone} title="Scan for new files">
      <Lead>{`${serverName} looks for files that were added or changed since its last scan. Titles it already has keep their details.`}</Lead>
      {result ? <Status status={{ tone: result.state === 'started' ? 'success' : result.state === 'sending' ? 'busy' : 'error', title: scanStatusText(result.state, result.target, serverName) }} style={styles.scanStatus} /> : null}
      <Action label="All libraries" kind="primary" onPress={() => scan()} />
      {libraries.map(library => (
        <Action key={library.id} label={library.name} onPress={() => scan(library)} style={entryStyles.gap} />
      ))}
      <Action label="Done" kind="text" onPress={onDone} style={entryStyles.gapLarge} />
    </EntryScreen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

interface ProfilesProps {
  store: ConnectionStore;
  device: DeviceInfo;
  view: ConnectionView;
  onSwitched: () => void;
  onCancel: () => void;
}

/** Who's watching? for a Plex Home. A protected profile asks for its own PIN on the number keyboard. */
export function TouchProfiles({ store, device, view, onSwitched, onCancel }: ProfilesProps) {
  const { state, users, pin, enterPin, select, backToList } = useHomeProfiles(store, device, view, onSwitched, onCancel);
  useBack(() => {
    if (state.name === 'pin') {
      backToList();
    } else {
      onCancel();
    }
    return true;
  });

  if (state.name === 'pin' || (state.name === 'switching' && state.user.protected)) {
    const user = state.user;
    const typed = (text: string) => enterPin(text.replace(/\D/g, ''));
    return (
      <EntryScreen onBack={backToList} logo={false}>
        <Hero>{`PIN for ${user.name}`}</Hero>
        <Lead>This is the profile's Plex PIN, not the link code.</Lead>
        <Field label="PIN" value={pin} onChangeText={typed} secret keyboard="number-pad" autoFocus maxLength={PIN_LENGTH} editable={state.name === 'pin'} />
        <Status
          status={state.name === 'switching' ? { tone: 'busy', title: `Switching to ${user.name}…` } : state.name === 'pin' && state.error ? { tone: 'error', title: state.error } : null}
        />
      </EntryScreen>
    );
  }

  return (
    <EntryScreen onBack={onCancel} title="Who's watching?">
      <Lead>{`Profiles in this Plex Home, on ${view.displayName}.`}</Lead>
      {state.name === 'loading' ? <Status status={{ tone: 'busy', title: 'Finding profiles…' }} /> : null}
      {state.name === 'list' && users.length <= 1 ? (
        <Status status={{ tone: 'info', title: 'This Plex account has no other Home profiles.', detail: 'Add people to your Plex Home on plex.tv to switch here.' }} />
      ) : null}
      <View style={entryStyles.people}>
        {users.map(user => {
          const current = user.uuid === view.connection.profileId;
          const note = [current ? 'Current' : '', user.restricted ? 'Restricted' : '', user.protected ? 'PIN' : ''].filter(Boolean).join(' · ');
          return <PersonTile key={user.uuid} name={user.name} note={note || undefined} current={current} disabled={state.name === 'switching'} onPress={() => select(users, user)} />;
        })}
      </View>
      {state.name === 'switching' ? <Status status={{ tone: 'busy', title: `Switching to ${state.user.name}…` }} /> : null}
      {state.name === 'error' ? <Status status={{ tone: 'error', title: state.message }} /> : null}
      <Action label="Cancel" kind="text" onPress={onCancel} style={entryStyles.gapLarge} />
    </EntryScreen>
  );
}

const styles = StyleSheet.create({
  detailTitle: { color: c.text, fontSize: t.title, fontWeight: '800' },
  detailSub: { color: c.textMuted, fontSize: t.body, marginTop: 4, marginBottom: 16 },
  facts: { marginBottom: 16, paddingVertical: 8 },
  fact: { flexDirection: 'row', paddingVertical: 6 },
  factLabel: { width: 110, color: c.textMuted, fontSize: t.body },
  factValue: { flex: 1, color: c.text, fontSize: t.body },
  detailAction: { marginBottom: 10 },
  scanStatus: { marginTop: 0, marginBottom: 16 },
});
