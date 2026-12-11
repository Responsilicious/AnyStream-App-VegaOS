import { useEffect, useRef, useState } from 'react';
import type { Library, MediaProvider } from '../providers/types';
import { scanFailure, type ScanState } from '../servers';

/**
 * Scan for new files: every library at once, or one. The server does the scanning and keeps the metadata it
 * already has; this only asks it to start. Only the latest press may update the result.
 */
export function useLibraryScan(provider: MediaProvider) {
  const [libraries, setLibraries] = useState<Library[]>([]);
  const [result, setResult] = useState<{ state: ScanState; target?: string }>();
  const latest = useRef(0);

  useEffect(() => {
    let live = true;
    provider.getLibraries().then(
      found => live && setLibraries(found),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [provider]);

  const scan = (library?: Library) => {
    const press = ++latest.current;
    const target = library?.name;
    setResult({ state: 'sending', target });
    provider.scanLibraries(library?.id).then(
      () => press === latest.current && setResult({ state: 'started', target }),
      e => press === latest.current && setResult({ state: scanFailure(e), target }),
    );
  };

  return { libraries, result, scan };
}
