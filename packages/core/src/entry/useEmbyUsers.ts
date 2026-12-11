import { useEffect, useState } from 'react';
import { fetchPublicUsers, type PublicUser } from '../providers/emby';
import type { DeviceInfo } from '../providers/jellyfin/http';
import type { ServerRecord } from '../providers/types';

/**
 * The users an Emby server shows on its own sign-in screen; null while loading. A server that lists nobody
 * calls `onNoUsers` instead, so the caller can go straight to the sign-in form.
 */
export function useEmbyUsers(server: ServerRecord, device: DeviceInfo, onNoUsers: () => void): PublicUser[] | null {
  const [users, setUsers] = useState<PublicUser[] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetchPublicUsers(server, device, { signal: controller.signal }).then(
      list => {
        if (controller.signal.aborted) {
          return;
        }
        if (list.length === 0) {
          onNoUsers();
        } else {
          setUsers(list);
        }
      },
      () => undefined, // cancelled: the screen closed
    );
    return () => controller.abort();
    // One load per server; the callbacks are stable for the life of the screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [server.id, server.baseUrl]);
  return users;
}
