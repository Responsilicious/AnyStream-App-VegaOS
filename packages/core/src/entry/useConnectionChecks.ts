import { useEffect, useState } from 'react';
import type { ConnectionStore } from '../connections/connectionStore';
import type { ConnectionStatus } from '../connections/model';
import { checkConnection } from '../connections/status';
import type { DeviceInfo } from '../providers/jellyfin/http';
import { routeOf, type Route } from '../servers';

export interface ConnectionCheck {
  status: ConnectionStatus;
  route?: Route;
}

/**
 * Asks every saved server whether it answers, once per screen. `skipActive` leaves the server in use alone
 * (the switcher already knows it works). `remember` saves an address that worked, so the next start tries it
 * first (Manage servers does this).
 */
export function useConnectionChecks(store: ConnectionStore, device: DeviceInfo, opts: { skipActive?: boolean; remember?: boolean } = {}) {
  const [rows, setRows] = useState<Record<string, ConnectionCheck>>({});
  const { skipActive = false, remember = false } = opts;
  useEffect(() => {
    const controller = new AbortController();
    const views = store.list().filter(v => !(skipActive && v.active));
    if (!skipActive) {
      setRows(Object.fromEntries(views.map(v => [v.connection.id, { status: 'checking' as ConnectionStatus }])));
    }
    for (const v of views) {
      const id = v.connection.id;
      checkConnection(store, id, device, controller.signal).then(
        result => {
          if (controller.signal.aborted) {
            return;
          }
          if (remember && result.workingEndpoint) {
            const current = store.get(id);
            if (current) {
              store.updateEndpoints(current.server.id, [result.workingEndpoint, ...current.server.endpoints]);
            }
          }
          setRows(s => ({ ...s, [id]: { status: result.status, route: result.endpoint ? routeOf(result.endpoint) : undefined } }));
        },
        () => undefined,
      );
    }
    return () => controller.abort();
  }, [store, device, skipActive, remember]);
  return rows;
}
