import { useEffect, useMemo, useState } from 'react';
import type { ConnectionStore } from '../connections/connectionStore';
import type { ConnectionView } from '../connections/model';
import type { DeviceInfo } from '../providers/jellyfin/http';
import {
  describePlexError,
  isPlexError,
  listHomeUsers,
  listPlexServers,
  PLEX_CLIENTS_URL,
  PlexHttp,
  switchHomeUser,
  type PlexHomeUser,
} from '../providers/plex';

export type ProfilesState =
  | { name: 'loading' }
  | { name: 'list'; users: PlexHomeUser[] }
  | { name: 'pin'; users: PlexHomeUser[]; user: PlexHomeUser; error?: string }
  | { name: 'switching'; users: PlexHomeUser[]; user: PlexHomeUser }
  | { name: 'error'; message: string; users?: PlexHomeUser[] };

export const PIN_LENGTH = 4;

/**
 * Plex Home profiles for one connection, shared by the TV and touch pickers. A protected profile asks for its
 * own PIN; the switch fetches that profile's own server token, so Plex keeps enforcing its restrictions.
 */
export function useHomeProfiles(store: ConnectionStore, device: DeviceInfo, view: ConnectionView, onSwitched: () => void, onCancel: () => void) {
  const [state, setState] = useState<ProfilesState>({ name: 'loading' });
  const [pin, setPin] = useState('');
  // The account is fixed for the life of the screen.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const account = useMemo(() => new PlexHttp(PLEX_CLIENTS_URL, device, store.getSecret(view.account.credentialRef)), []);

  useEffect(() => {
    const controller = new AbortController();
    listHomeUsers(account, controller.signal).then(
      users => !controller.signal.aborted && setState({ name: 'list', users }),
      e => !controller.signal.aborted && setState({ name: 'error', message: describePlexError(e) }),
    );
    return () => controller.abort();
  }, [account]);

  const choose = async (users: PlexHomeUser[], user: PlexHomeUser, code?: string) => {
    setState({ name: 'switching', users, user });
    try {
      const profileToken = await switchHomeUser(account, user.uuid, code);
      const servers = await listPlexServers(account.withToken(profileToken));
      const here = servers.find(s => s.machineId === view.server.nativeId);
      if (!here) {
        setState({ name: 'error', message: `${user.name} does not have access to ${view.displayName}.`, users });
        return;
      }
      store.setPlexProfile(view.connection.id, { profileId: user.uuid, profileName: user.name, serverToken: here.accessToken });
      onSwitched();
    } catch (e) {
      if (isPlexError(e) && e.kind === 'wrong-pin') {
        setPin('');
        setState({ name: 'pin', users, user, error: describePlexError(e) });
      } else {
        setState({ name: 'error', message: describePlexError(e), users });
      }
    }
  };

  const select = (users: PlexHomeUser[], user: PlexHomeUser) => {
    if (user.uuid === view.connection.profileId) {
      onCancel();
    } else if (user.protected) {
      setPin('');
      setState({ name: 'pin', users, user });
    } else {
      choose(users, user);
    }
  };

  /** The PIN as typed so far; a full PIN is sent straight away. */
  const enterPin = (text: string) => {
    if (state.name !== 'pin') {
      return;
    }
    const next = text.slice(0, PIN_LENGTH);
    setPin(next);
    if (next.length === PIN_LENGTH) {
      choose(state.users, state.user, next);
    }
  };

  /** A digit from the TV keypad. */
  const press = (digit: string) => enterPin(pin + digit);

  const backToList = () => {
    if (state.name === 'pin') {
      setPin('');
      setState({ name: 'list', users: state.users });
    }
  };

  const users = state.name === 'list' || state.name === 'switching' || state.name === 'pin' ? state.users : state.name === 'error' ? state.users ?? [] : [];

  return { state, users, pin, setPin, press, enterPin, select, backToList };
}
