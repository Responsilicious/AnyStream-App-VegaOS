import { useRef, useState } from 'react';
import { Image, StyleSheet, Text, View, type TextInput } from 'react-native';
import { displayAddress, familyName, spokenCode, type ConnectStatus, type ServerFamily } from '../../connect';
import type { ConnectionView } from '../../connections/model';
import { useQuickConnect } from '../../entry/useCodeSignIn';
import { useServerConnect } from '../../entry/useServerConnect';
import { useSignIn } from '../../entry/useSignIn';
import { MAX_LENGTH } from '../../keyboard';
import type { DeviceInfo } from '../../providers/jellyfin';
import type { ServerKind, ServerRecord, Session } from '../../providers/types';
import { connectionSubtitle } from '../../servers';
import { useBack } from '../../useBack';
import { touchColors as c, touchType as t } from '../theme';
import { useWindowClass } from '../useWindowClass';
import { Action, CodeCells, entryStyles, EntryScreen, Field, Hero, Lead, Note, ServerCard, ServerListRow, Status, Steps } from './kit';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const ART = require('../../assets/welcome-art.jpg');

/** First launch: artwork, a short explanation and one main action. Back leaves the app, except from Help. */
export function TouchWelcome({ onConnect }: { onConnect: () => void }) {
  const [help, setHelp] = useState(false);
  const { width, height } = useWindowClass();
  useBack(() => {
    if (help) {
      setHelp(false);
      return true;
    }
    return false;
  });
  // The artwork is 1010 × 700; it shrinks on a short landscape phone so the actions stay in view.
  const artWidth = Math.min(width - 40, 520, (height * 0.42 * 1010) / 700);
  const art = (
    <Image
      source={ART}
      accessibilityIgnoresInvertColors
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{ width: artWidth, height: (artWidth * 700) / 1010, alignSelf: 'center', borderRadius: 16 }}
      resizeMode="cover"
    />
  );
  if (help) {
    return (
      <EntryScreen onBack={() => setHelp(false)}>
        <Hero>Setting up</Hero>
        <Steps
          steps={[
            'You need a Jellyfin, Emby or Plex server that this device can reach, and an account on it.',
            'Jellyfin and Emby: find the server address in its dashboard under Networking, for example https://media.example.com or 192.168.1.20:8096. Turn on Quick Connect in Jellyfin for the easiest sign-in.',
            'Plex: no address needed. You link this device to your Plex account with a code at plex.tv/link, then pick your servers.',
          ]}
        />
        <Action label="Connect to server" kind="primary" onPress={onConnect} style={entryStyles.gapLarge} />
      </EntryScreen>
    );
  }
  return (
    <EntryScreen aside={art}>
      <Text style={styles.welcome} accessibilityRole="header">
        {'Your library.\nReady to play.'}
      </Text>
      <Lead>Connect to your Jellyfin, Emby or Plex server to get started.</Lead>
      <Action label="Connect to server" kind="primary" onPress={onConnect} />
      <Action label="Help with setup" onPress={() => setHelp(true)} style={entryStyles.gap} />
      <Note>An existing Jellyfin, Emby or Plex server and account are required.</Note>
    </EntryScreen>
  );
}

interface ChooserProps {
  active?: ConnectionView;
  onChoose: (provider: ServerKind) => void;
  onManage?: () => void;
  onBack: () => void;
}

/** Add a server: Jellyfin, Emby and Plex each with their own action, because they sign in differently. */
export function TouchProviderChooser({ active, onChoose, onManage, onBack }: ChooserProps) {
  useBack(() => {
    onBack();
    return true;
  });
  const cards: { kind: ServerKind; title: string; detail: string; action: string }[] = [
    { kind: 'jellyfin', title: 'Jellyfin', detail: 'Enter a server address, then sign in or use Quick Connect.', action: 'Connect Jellyfin' },
    { kind: 'emby', title: 'Emby', detail: 'Enter your Emby server address, then sign in with your server account.', action: 'Connect Emby' },
    { kind: 'plex', title: 'Plex', detail: 'Sign in with Plex to find servers you own or can access.', action: 'Sign in with Plex' },
  ];
  return (
    <EntryScreen onBack={onBack}>
      <Hero>Add a server</Hero>
      <Lead>Choose how you want to connect your library.</Lead>
      {cards.map((card, i) => (
        <View key={card.kind} style={[entryStyles.card, styles.provider]}>
          <Text style={styles.providerTitle}>{card.title}</Text>
          <Text style={styles.providerDetail}>{card.detail}</Text>
          <Action label={card.action} kind={i === 0 ? 'primary' : 'secondary'} onPress={() => onChoose(card.kind)} />
        </View>
      ))}
      {active && onManage ? (
        <>
          <Text style={entryStyles.section}>Already connected</Text>
          <ServerListRow title={active.displayName} subtitle={connectionSubtitle(active)} status="Active" tone="ok" selected />
          <Action label="Manage servers" icon="server" onPress={onManage} />
        </>
      ) : null}
      <Note>Each server keeps its own account, library and viewing progress.</Note>
    </EntryScreen>
  );
}

interface ConnectProps {
  device: DeviceInfo;
  initialAddress: string;
  family?: ServerFamily;
  onConnected: (server: ServerRecord, quickConnect: boolean) => void;
  onUseOtherProvider?: (family: ServerFamily, address: string) => void;
  onChangeProvider?: () => void;
  onBack: () => void;
}

const NOT_CHECKED: ConnectStatus = { tone: 'info', title: 'Address not yet checked' };

/**
 * Connect to a Jellyfin or Emby server: the address in a real text box with the URL keyboard, Connect, and a
 * search of this network. The server's name is shown before any credentials are asked for.
 */
export function TouchConnect({ device, initialAddress, family = 'jellyfin', onConnected, onUseOtherProvider, onChangeProvider, onBack }: ConnectProps) {
  const { address, changeAddress, phase, setPhase, status, setStatus, found, nearby, problem, connect, connectNearby, search, stop } = useServerConnect(
    device,
    initialAddress,
    family,
  );
  const input = useRef<TextInput>(null);

  useBack(() => {
    if (phase === 'checking' || phase === 'searching') {
      stop();
    } else if (phase === 'failed') {
      setPhase('idle');
    } else {
      onBack();
    }
    return true;
  });

  const setText = (text: string) => changeAddress({ text: text.slice(0, MAX_LENGTH.server), caret: Math.min(text.length, MAX_LENGTH.server) });

  if (phase === 'failed') {
    return (
      <EntryScreen onBack={() => setPhase('idle')}>
        <Hero>Could not reach this server</Hero>
        <Lead>{`Check the address and make sure your ${familyName(family)} server is available.`}</Lead>
        <ServerCard name={address.text} address="Your address has been kept so you can try again." />
        <Action label="Try again" kind="primary" onPress={() => connect(address.text)} />
        <Action
          label="Edit address"
          onPress={() => {
            setPhase('idle');
            setStatus(null);
            setTimeout(() => input.current?.focus(), 50);
          }}
          style={entryStyles.gap}
        />
        {onChangeProvider ? <Action label="Choose another provider" icon="server" onPress={onChangeProvider} style={entryStyles.gap} /> : null}
        <Note>Your saved servers have not changed.</Note>
      </EntryScreen>
    );
  }

  const otherProduct = problem?.kind === 'wrong-product' && problem.detected && onUseOtherProvider ? problem.detected : undefined;
  const checking = phase === 'checking';
  const searching = phase === 'searching';
  const list =
    nearby.length > 0 && phase !== 'found' ? (
      <View>
        <Text style={entryStyles.section}>On this network</Text>
        {nearby.map(server => (
          <ServerListRow
            key={server.id}
            title={server.name}
            subtitle={displayAddress(server.address)}
            disabled={checking}
            onPress={() => connectNearby(server)}
            accessibilityLabel={`Connect to ${server.name}, ${displayAddress(server.address)}`}
          />
        ))}
      </View>
    ) : undefined;

  return (
    <EntryScreen onBack={onBack} aside={list}>
      <Hero>{family === 'emby' ? 'Connect to Emby' : 'Connect to Jellyfin'}</Hero>
      <Field
        inputRef={input}
        label="Server address"
        value={address.text}
        onChangeText={setText}
        placeholder="https://"
        keyboard="url"
        returnKeyType="go"
        onSubmit={() => (phase === 'found' && found ? onConnected(found.server, found.quick) : connect(address.text))}
        editable={!checking}
        autoFocus={!initialAddress}
        hint="The full address, including any port or path. For remote access, use your server's HTTPS address."
      />
      <Status status={status ?? NOT_CHECKED} style={styles.statusGap} />
      {phase === 'found' && found ? (
        <>
          <Action label="Continue to sign in" kind="primary" onPress={() => onConnected(found.server, found.quick)} />
          <Action label="Use a different address" onPress={() => input.current?.focus()} style={entryStyles.gap} />
        </>
      ) : (
        <>
          <Action
            label={checking ? 'Cancel' : 'Connect'}
            kind={checking ? 'secondary' : 'primary'}
            disabled={searching}
            onPress={checking ? stop : () => connect(address.text)}
          />
          <Action
            label={searching ? 'Stop searching' : 'Find servers on this network'}
            icon={searching ? 'close' : 'search'}
            disabled={checking}
            onPress={searching ? stop : search}
            style={entryStyles.gap}
          />
          {otherProduct ? (
            <Action
              label={`Connect as ${familyName(otherProduct)} instead`}
              icon="server"
              onPress={() => onUseOtherProvider?.(otherProduct, address.text)}
              style={entryStyles.gap}
            />
          ) : null}
        </>
      )}
      {onChangeProvider && !checking ? <Action label="Change provider" kind="text" onPress={onChangeProvider} style={entryStyles.gap} /> : null}
    </EntryScreen>
  );
}

interface SignInProps {
  device: DeviceInfo;
  server: ServerRecord;
  quickConnect: boolean;
  initialUserName?: string;
  notice?: string;
  onSignedIn: (session: Session) => void;
  onQuickConnect: () => void;
  onChangeServer: () => void;
  onChooseUser?: () => void;
  onChangeProvider?: () => void;
  onBack: () => void;
}

/**
 * Username and password on the device's keyboard, with the server's name and Change server above. Password
 * managers can fill both fields. The password is held only in memory until it has been sent.
 */
export function TouchSignIn({
  device,
  server,
  quickConnect,
  initialUserName,
  notice,
  onSignedIn,
  onQuickConnect,
  onChangeServer,
  onChooseUser,
  onChangeProvider,
  onBack,
}: SignInProps) {
  const [username, setUsername] = useState(initialUserName ?? '');
  const [password, setPassword] = useState('');
  const passwordRef = useRef<TextInput>(null);
  const { family, busy, status, submit, cancel } = useSignIn(device, server, notice, onSignedIn, () => setPassword(''));
  const product = familyName(family);

  useBack(() => {
    if (busy) {
      cancel();
    } else {
      onBack();
    }
    return true;
  });

  return (
    <EntryScreen onBack={onBack}>
      <Hero>{`Sign in to ${product}`}</Hero>
      <ServerCard name={server.name} address={displayAddress(server.baseUrl)} action="Change" onAction={onChangeServer} disabled={busy} />
      {quickConnect ? (
        <>
          <Action label="Use Quick Connect" kind="secondary" disabled={busy} onPress={onQuickConnect} />
          <Text style={styles.or}>or sign in with your password</Text>
        </>
      ) : null}
      <Field
        label="Username"
        value={username}
        onChangeText={text => setUsername(text.slice(0, MAX_LENGTH.username))}
        placeholder={`Your ${product} username`}
        autoFocus={!initialUserName}
        returnKeyType="next"
        onSubmit={() => passwordRef.current?.focus()}
        autoComplete="username"
        textContentType="username"
        editable={!busy}
      />
      <Field
        inputRef={passwordRef}
        label="Password"
        value={password}
        onChangeText={text => setPassword(text.slice(0, MAX_LENGTH.password))}
        placeholder="Password"
        secret
        autoFocus={!!initialUserName}
        returnKeyType="go"
        onSubmit={() => submit(username, password)}
        autoComplete="password"
        textContentType="password"
        editable={!busy}
      />
      <Action
        label={busy ? 'Cancel' : 'Sign in'}
        kind={busy ? 'secondary' : 'primary'}
        disabled={!busy && !username}
        onPress={busy ? cancel : () => submit(username, password)}
      />
      {status ? <Status status={status} /> : <Note>{`Use your account on this ${product} server.`}</Note>}
      {onChooseUser || onChangeProvider ? (
        <View style={styles.links}>
          {onChooseUser ? <Action label="Choose another user" kind="text" disabled={busy} onPress={onChooseUser} /> : <View />}
          {onChangeProvider ? <Action label="Change provider" kind="text" disabled={busy} onPress={onChangeProvider} /> : null}
        </View>
      ) : null}
    </EntryScreen>
  );
}

interface QuickProps {
  device: DeviceInfo;
  server: ServerRecord;
  onSignedIn: (session: Session) => void;
  onUsePassword: () => void;
  onCancel: () => void;
}

/** Jellyfin Quick Connect: the code, and how to approve it from another signed-in Jellyfin app. */
export function TouchQuickConnect({ device, server, onSignedIn, onUsePassword, onCancel }: QuickProps) {
  const { code, status, canRetry, retry } = useQuickConnect(device, server, onSignedIn);
  useBack(() => {
    onCancel();
    return true;
  });
  const steps = (
    <View>
      <Text style={entryStyles.section}>How to approve</Text>
      <Steps
        steps={[
          'Open Jellyfin on another device, or in your browser.',
          `Sign in to ${server.name}.`,
          'Go to Settings, then Quick Connect.',
          'Enter this code and approve.',
        ]}
      />
    </View>
  );
  return (
    <EntryScreen onBack={onCancel} aside={steps}>
      <Hero>Quick Connect</Hero>
      <Lead>Sign in using a device already signed in to Jellyfin.</Lead>
      <ServerCard name={server.name} address={displayAddress(server.baseUrl)} />
      <CodeCells code={code} label="Your sign-in code" spoken={code ? `Quick Connect code ${spokenCode(code)}` : 'No code yet'} />
      <Status status={status} />
      <View style={entryStyles.gapLarge}>
        {canRetry ? <Action label="Get new code" kind="primary" onPress={retry} style={{ marginBottom: 12 }} /> : null}
        <Action label="Use username and password" onPress={onUsePassword} />
      </View>
      <Note>You'll be signed in automatically after approval.</Note>
    </EntryScreen>
  );
}

const styles = StyleSheet.create({
  welcome: { color: c.text, fontSize: 34, lineHeight: 40, fontWeight: '800', marginBottom: 12, marginTop: 8 },
  provider: { marginBottom: 12 },
  providerTitle: { color: c.text, fontSize: t.title, fontWeight: '800' },
  providerDetail: { color: c.textMuted, fontSize: 15, lineHeight: 21, marginTop: 4, marginBottom: 14 },
  statusGap: { marginTop: 0, marginBottom: 20 },
  or: { color: c.textMuted, fontSize: t.body, textAlign: 'center', marginVertical: 14 },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 },
});
