import { useEffect, useRef, useState } from 'react';
import { connectProblem, connectStatus, type ConnectStatus } from '../connect';
import { describeError, isJellyfinError, JellyfinHttp, QuickConnectFlow, type DeviceInfo } from '../providers/jellyfin';
import {
  describePlexError,
  getPlexUser,
  isPlexError,
  PlexLinker,
  type Ed25519Signer,
  type PlexHttp,
  type PlexLinkResult,
  type PlexUser,
} from '../providers/plex';
import type { ServerRecord, Session } from '../providers/types';

/** Where a code sign-in (Jellyfin Quick Connect or Plex link) is: shared by the TV and touch screens. */
export type CodeState =
  | { name: 'requesting' }
  | { name: 'waiting'; code: string }
  | { name: 'approved'; code: string }
  | { name: 'expired' }
  | { name: 'error'; status: ConnectStatus };

export interface CodeSignIn {
  state: CodeState;
  code: string | null;
  status: ConnectStatus;
  /** Expired or failed: Get new code is offered. */
  canRetry: boolean;
  retry: () => void;
}

function describe(state: CodeState, waiting: string, approved: string): ConnectStatus {
  switch (state.name) {
    case 'requesting':
      return { tone: 'busy', title: 'Getting a code…' };
    case 'waiting':
      return { tone: 'busy', title: waiting, detail: 'Keep this screen open.' };
    case 'approved':
      return { tone: 'success', title: 'Approved', detail: approved };
    case 'expired':
      return { tone: 'error', title: 'This code has expired', detail: 'Get a new code to try again.' };
    case 'error':
      return state.status;
  }
}

function result(state: CodeState, retry: () => void, waiting: string, approved: string): CodeSignIn {
  return {
    state,
    code: state.name === 'waiting' || state.name === 'approved' ? state.code : null,
    status: describe(state, waiting, approved),
    canRetry: state.name === 'expired' || state.name === 'error',
    retry,
  };
}

/**
 * Jellyfin Quick Connect: one code per attempt, signs in by itself once approved. Checking for approval stops
 * as soon as the screen using this goes away.
 */
export function useQuickConnect(device: DeviceInfo, server: ServerRecord, onSignedIn: (session: Session) => void): CodeSignIn {
  const [state, setState] = useState<CodeState>({ name: 'requesting' });
  // Bumped by Get new code: each attempt is a fresh request with its own cancellation.
  const [attempt, setAttempt] = useState(0);
  // Read through a ref so a new callback from the parent does not restart the request.
  const signedIn = useRef(onSignedIn);
  signedIn.current = onSignedIn;

  useEffect(() => {
    const controller = new AbortController();
    const flow = new QuickConnectFlow(new JellyfinHttp(server.baseUrl, device), server);
    setState({ name: 'requesting' });
    (async () => {
      try {
        const { code } = await flow.start(controller.signal);
        setState({ name: 'waiting', code });
        const session = await flow.waitForApproval(controller.signal, () => setState({ name: 'approved', code }));
        if (!controller.signal.aborted) {
          signedIn.current(session);
        }
      } catch (e) {
        if (controller.signal.aborted || (isJellyfinError(e) && e.kind === 'cancelled')) {
          return;
        }
        if (isJellyfinError(e) && e.kind === 'quick-connect-expired') {
          setState({ name: 'expired' });
        } else if (isJellyfinError(e) && e.kind === 'quick-connect-disabled') {
          setState({ name: 'error', status: { tone: 'error', title: describeError(e), detail: 'Sign in with your username and password instead.' } });
        } else {
          setState({ name: 'error', status: connectStatus(connectProblem(e)) });
        }
      }
    })();
    return () => controller.abort();
  }, [attempt, device, server]);

  return result(state, () => setAttempt(n => n + 1), 'Waiting for approval…', 'Signing in…');
}

/**
 * Sign in with Plex: the code Plex returned, entered at plex.tv/link. AnyStream never asks for the Plex
 * password. One code per attempt; expiry offers Get new code instead of looping.
 */
export function usePlexLink(plex: PlexHttp, signer: Ed25519Signer | undefined, onLinked: (user: PlexUser, result: PlexLinkResult) => void): CodeSignIn {
  const [state, setState] = useState<CodeState>({ name: 'requesting' });
  const [attempt, setAttempt] = useState(0);
  const linked = useRef(onLinked);
  linked.current = onLinked;

  useEffect(() => {
    const controller = new AbortController();
    const linker = new PlexLinker(plex, signer);
    setState({ name: 'requesting' });
    (async () => {
      try {
        const pin = await linker.start(controller.signal);
        setState({ name: 'waiting', code: pin.code });
        const res = await linker.waitForApproval(pin, controller.signal);
        setState({ name: 'approved', code: pin.code });
        const user = await getPlexUser(plex.withToken(res.token), controller.signal);
        if (!controller.signal.aborted) {
          linked.current(user, res);
        }
      } catch (e) {
        if (controller.signal.aborted || (isPlexError(e) && e.kind === 'cancelled')) {
          return;
        }
        if (isPlexError(e) && e.kind === 'link-expired') {
          setState({ name: 'expired' });
        } else {
          setState({ name: 'error', status: { tone: 'error', title: describePlexError(e) } });
        }
      }
    })();
    return () => controller.abort();
  }, [attempt, plex, signer]);

  return result(state, () => setAttempt(n => n + 1), 'Waiting for Plex approval…', 'Finding your servers…');
}
