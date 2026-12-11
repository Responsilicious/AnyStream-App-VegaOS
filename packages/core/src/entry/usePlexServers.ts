import { useCallback, useEffect, useState } from 'react';
import type { PlexServerChoice } from '../connections/connectionStore';
import { describePlexError, findReachable, listPlexServers, type PlexHttp } from '../providers/plex';
import { endpointsFor, pickerRows, refreshRows, toggleRow, withReach, type PickerRow } from '../servers';

export type PlexServersLoad = { name: 'loading' } | { name: 'ready' } | { name: 'error'; message: string };

/**
 * The Plex servers an account can use, with whether each answers now. Nothing is ticked until the user ticks
 * it; Refresh keeps the ticks. Shared by the TV and touch pickers.
 */
export function usePlexServers(
  account: PlexHttp,
  saved: string[],
  removed: string[],
  onDiscovered: (servers: PlexServerChoice[]) => void,
) {
  const [rows, setRows] = useState<PickerRow[]>([]);
  const [load, setLoad] = useState<PlexServersLoad>({ name: 'loading' });
  const [round, setRound] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoad({ name: 'loading' });
    (async () => {
      try {
        const servers = await listPlexServers(account, controller.signal);
        if (controller.signal.aborted) {
          return;
        }
        onDiscovered(
          servers.map(server => ({
            machineId: server.machineId,
            name: server.name,
            ownerName: server.ownerName,
            accessToken: server.accessToken,
            endpoints: server.candidates.map(c => c.uri),
          })),
        );
        setRows(prev => (prev.length ? refreshRows(prev, servers, saved, removed) : pickerRows(servers, saved, removed)));
        setLoad({ name: 'ready' });
        await Promise.all(
          servers.map(async server => {
            const reach = await findReachable(account, server, controller.signal);
            if (!controller.signal.aborted) {
              setRows(prev => withReach(prev, server.machineId, reach));
            }
          }),
        );
      } catch (e) {
        if (!controller.signal.aborted) {
          setLoad({ name: 'error', message: describePlexError(e) });
        }
      }
    })();
    return () => controller.abort();
    // `saved` and `removed` are read at load time only; a refresh re-reads them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [account, round]);

  const toggle = useCallback((id: string) => setRows(prev => toggleRow(prev, id)), []);
  const ticked = rows.filter(r => r.selected);
  const choices = (): PlexServerChoice[] =>
    ticked.map(r => ({
      machineId: r.server.machineId,
      name: r.server.name,
      ownerName: r.server.ownerName,
      accessToken: r.server.accessToken,
      endpoints: endpointsFor(r),
    }));

  return { rows, load, toggle, ticked, choices, refresh: () => setRound(n => n + 1) };
}
