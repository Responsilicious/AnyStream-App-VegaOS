import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addressProblem,
  CHECKING,
  connectProblem,
  connectStatus,
  serverFound,
  type ConnectProblem,
  type ConnectStatus,
  type ServerFamily,
} from '../connect';
import { discoverServers, subnetHosts, type FoundServer } from '../discovery';
import { startEdit, type TextEdit } from '../keyboard';
import { platform } from '../platform';
import { httpForServer, identifyServer, isJellyfinError, probeServer, QuickConnectFlow, type DeviceInfo } from '../providers/jellyfin';
import type { ServerRecord } from '../providers/types';

export type ConnectPhase = 'idle' | 'checking' | 'found' | 'searching' | 'failed';

/**
 * The work behind Connect to server, shared by the TV and touch screens: checking an address, searching the
 * local network, and what to say about each. The address survives errors; a new address undoes "Server found".
 */
export function useServerConnect(device: DeviceInfo, initialAddress: string, family: ServerFamily) {
  const [address, setAddress] = useState<TextEdit>(() => startEdit(initialAddress));
  const [phase, setPhase] = useState<ConnectPhase>('idle');
  const [status, setStatus] = useState<ConnectStatus | null>(null);
  const [found, setFound] = useState<{ server: ServerRecord; quick: boolean } | null>(null);
  const [nearby, setNearby] = useState<FoundServer[]>([]);
  // The last failure, and for 'wrong-product' which product answered, for the recovery actions.
  const [problem, setProblem] = useState<{ kind: ConnectProblem; detected?: ServerFamily } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const connect = useCallback(
    async (text: string) => {
      const invalid = addressProblem(text);
      if (invalid) {
        setProblem({ kind: 'invalid' });
        setStatus(connectStatus('invalid', invalid, family));
        return;
      }
      cancel();
      const controller = new AbortController();
      abortRef.current = controller;
      setFound(null);
      setProblem(null);
      setPhase('checking');
      setStatus(CHECKING);
      try {
        const { baseUrl, info } = await probeServer(text, device, { signal: controller.signal, product: family });
        const server: ServerRecord = { id: info.Id, kind: family, name: info.ServerName, baseUrl };
        // Quick Connect is Jellyfin's; Emby has nothing like it, so it is never offered there.
        const quick = family === 'jellyfin' && (await new QuickConnectFlow(httpForServer(server, device), server).isAvailable(controller.signal));
        if (controller.signal.aborted) {
          return;
        }
        setFound({ server, quick });
        setPhase('found');
        setStatus(serverFound(server.name));
      } catch (e) {
        if (isJellyfinError(e) && e.kind === 'cancelled') {
          setPhase('idle');
          setStatus(null);
          return;
        }
        const kind = connectProblem(e);
        const detected = isJellyfinError(e) ? e.detected : undefined;
        setProblem({ kind, detected });
        // Emby's spec gives an unreachable server its own recovery screen; everything else stays on the form.
        setPhase(family === 'emby' && (kind === 'unavailable' || kind === 'timeout') ? 'failed' : 'idle');
        setStatus(connectStatus(kind, undefined, family, detected));
      }
    },
    [cancel, device, family],
  );

  const search = useCallback(async () => {
    cancel();
    const controller = new AbortController();
    abortRef.current = controller;
    setNearby([]);
    setFound(null);
    setPhase('searching');
    setStatus({ tone: 'busy', title: 'Searching this network…', detail: 'This takes up to half a minute.' });
    const network = await platform().readLocalNetwork();
    const hosts = network ? subnetHosts(network) : [];
    if (controller.signal.aborted) {
      return;
    }
    if (hosts.length === 0) {
      setPhase('idle');
      setStatus({ tone: 'error', title: 'Could not search this network', detail: 'Enter the server address instead.' });
      return;
    }
    const servers = await discoverServers(
      hosts,
      (url, signal, timeoutMs) => identifyServer(url, device, { signal, timeoutMs }),
      {
        signal: controller.signal,
        // Only this screen's kind of server is listed; the other kind is added through its own card.
        onFound: server => (server.product === family ? setNearby(list => [...list, server]) : undefined),
      },
    );
    const matching = servers.filter(s => s.product === family);
    if (controller.signal.aborted) {
      setPhase('idle');
      setStatus(null);
      return;
    }
    setPhase('idle');
    setStatus(
      matching.length > 0
        ? { tone: 'success', title: matching.length === 1 ? 'Found 1 server' : `Found ${matching.length} servers`, detail: 'Choose one to connect. Servers are checked before sign-in.' }
        : { tone: 'error', title: 'No servers found on this network', detail: 'A server elsewhere needs its address.' },
    );
  }, [cancel, device, family]);

  const stop = useCallback(() => {
    cancel();
    setPhase('idle');
    setStatus(null);
  }, [cancel]);

  const changeAddress = useCallback((next: TextEdit) => {
    setAddress(next);
    // A new address undoes "Server found": it has not been checked.
    setFound(null);
    setProblem(null);
    setPhase(p => (p === 'found' || p === 'failed' ? 'idle' : p));
    setStatus(s => (s?.tone === 'success' ? null : s));
  }, []);

  /** A server from the network search: its address replaces what was typed, and it is checked straight away. */
  const connectNearby = useCallback(
    (server: FoundServer) => {
      cancel();
      const next = startEdit(server.address);
      setAddress(next);
      connect(next.text);
    },
    [cancel, connect],
  );

  return { address, changeAddress, phase, setPhase, status, setStatus, found, nearby, problem, connect, connectNearby, search, stop };
}
