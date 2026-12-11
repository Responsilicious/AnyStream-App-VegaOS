import { useCallback, useEffect, useRef, useState } from 'react';
import { signInError, type ConnectStatus, type ServerFamily } from '../connect';
import { httpForServer, isJellyfinError, signInWithPassword, type DeviceInfo } from '../providers/jellyfin';
import type { ServerRecord, Session } from '../providers/types';

/**
 * Username and password sign-in for Jellyfin and Emby, shared by the TV and touch screens. Credentials are sent
 * exactly as typed. `clearPassword` runs after success and after a wrong password, so it is never kept.
 */
export function useSignIn(device: DeviceInfo, server: ServerRecord, notice: string | undefined, onSignedIn: (session: Session) => void, clearPassword: () => void) {
  const family: ServerFamily = server.kind === 'emby' ? 'emby' : 'jellyfin';
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<ConnectStatus | null>(notice ? { tone: 'info', title: notice } : null);
  const abortRef = useRef<AbortController | null>(null);
  const clear = useRef(clearPassword);
  clear.current = clearPassword;

  useEffect(() => () => abortRef.current?.abort(), []);

  const submit = useCallback(
    async (username: string, password: string) => {
      if (!username || busy) {
        return;
      }
      const controller = new AbortController();
      abortRef.current = controller;
      setBusy(true);
      setStatus({ tone: 'busy', title: 'Signing in…' });
      try {
        const session = await signInWithPassword(httpForServer(server, device), server, username, password, controller.signal);
        clear.current();
        onSignedIn(session);
      } catch (e) {
        setBusy(false);
        if (isJellyfinError(e) && e.kind === 'cancelled') {
          setStatus(null);
          return;
        }
        if (isJellyfinError(e) && e.kind === 'unauthorized') {
          clear.current();
        }
        setStatus({ tone: 'error', title: signInError(e, server.name, family) });
      }
    },
    [busy, device, family, onSignedIn, server],
  );

  const cancel = useCallback(() => abortRef.current?.abort(), []);

  return { family, busy, status, submit, cancel };
}
