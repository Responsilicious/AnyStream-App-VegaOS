import { useEffect, useRef, useState } from 'react';
import type { MediaProvider } from '../providers/types';
import type { ConnectionCheck } from './useConnectionChecks';

/**
 * Whether each saved connection's user may start a library scan, asked once per connection after its server
 * answers, so the scan action appears only for those allowed. `providerOf` gives the provider used to scan.
 */
export function useScanRights(rows: Record<string, ConnectionCheck>, providerFor: (connectionId: string) => MediaProvider | undefined) {
  const [canScan, setCanScan] = useState<Record<string, boolean>>({});
  const providers = useRef(new Map<string, MediaProvider>());
  const leaving = useRef(new AbortController());
  useEffect(() => () => leaving.current.abort(), []);
  useEffect(() => {
    for (const [id, r] of Object.entries(rows)) {
      if (r.status !== 'online' || id in canScan || providers.current.has(id)) {
        continue;
      }
      const provider = providerFor(id);
      if (!provider) {
        continue;
      }
      providers.current.set(id, provider);
      // A failed check is forgotten, so the next status change asks again.
      provider.canScanLibraries(leaving.current.signal).then(
        allowed => setCanScan(s => ({ ...s, [id]: allowed })),
        () => providers.current.delete(id),
      );
    }
  }, [rows, canScan, providerFor]);
  return { canScan, providerOf: (id: string) => providers.current.get(id) };
}
